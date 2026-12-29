import {database} from "@/db/raw";
import {propertyAllowed,type Access} from "./access-server";
import {dayView,NEXT_MAX,type Arrival,type DayOverview,type StayRow,type StoredTask,type TaskInput} from "./day";
import {guestName,localDay,type Status} from "./reservation";
import {listRooms} from "./reservation-server";
type Fail={ok:false,status:number,error:string};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const SCOPE="O teu acesso está limitado a alguns alojamentos.",CHANGED="Esta tarefa foi alterada por outra pessoa. A lista já mostra a versão atual.";
/** ?2: alojamentos permitidos em JSON; vazio para todos. */
const allowed=(column:string)=>`(?2='' OR ${column} IN (SELECT jsonb_array_elements_text(NULLIF(?2,'')::jsonb)))`;
const lisbonDay=()=>localDay(new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Lisbon"})));
const LIVE="rr.status NOT IN ('no_show','cancelled')";
type TaskRow={id:string,version:number,kind:TaskInput["kind"],property_id:string,property_name:string,unit_id:string,unit_number:string,title:string,notes:string,assignee:string,day:string,status:TaskInput["status"]};
/** Tudo o que o dashboard mostra de um dia. No dia de hoje entram também as tarefas guardadas de dias anteriores que ficaram por terminar. */
export async function dayOverview(access:Access,day:string):Promise<DayOverview>{
 const db=database(),scope=access.propertyIds?JSON.stringify(access.propertyIds):"",late=day===lisbonDay();
 const [homes,[stays,next,tasks,people]]=await Promise.all([listRooms(access),db.batch([
  db.prepare(`SELECT rr.reservation_id,rr.property_id,p.name AS property_name,rr.unit_id,rr.unit_number,rr.arrival,rr.departure,rr.status FROM reservation_rooms rr JOIN properties p ON p.id=rr.property_id WHERE ${LIVE} AND rr.arrival<=?1::date AND rr.departure>=?1::date AND ${allowed("rr.property_id")}`).bind(day,scope),
  // Uma linha por reserva e dia de chegada. Nas chegadas deste dia, primeiro quem ainda não entrou.
  db.prepare(`SELECT r.id,r.number,g.first_name,g.last_name,x.arrival,x.status,x.rooms FROM (SELECT rr.reservation_id,rr.arrival,CASE WHEN bool_or(rr.status='pending') THEN 'pending' WHEN bool_or(rr.status='confirmed') THEN 'confirmed' ELSE MIN(rr.status) END AS status,jsonb_agg(jsonb_build_object('p',p.name,'u',rr.unit_number) ORDER BY lower(p.name),rr.unit_number) AS rooms FROM reservation_rooms rr JOIN properties p ON p.id=rr.property_id WHERE ${LIVE} AND rr.arrival>=?1::date AND (rr.arrival=?1::date OR rr.status IN ('pending','confirmed')) AND ${allowed("rr.property_id")} GROUP BY 1,2) x JOIN reservations r ON r.id=x.reservation_id JOIN guests g ON g.id=r.guest_id ORDER BY x.arrival,(x.status IN ('pending','confirmed')) DESC,r.number LIMIT ${NEXT_MAX}`).bind(day,scope),
  db.prepare(`SELECT t.id,t.version,t.kind,t.property_id,p.name AS property_name,t.unit_id,t.unit_number,t.title,t.notes,t.assignee,t.day,t.status FROM room_tasks t JOIN properties p ON p.id=t.property_id WHERE ${allowed("t.property_id")} AND (t.day=?1::date${late?" OR (t.day<?1::date AND t.status<>'done')":""})`).bind(day,scope),
  db.prepare(`SELECT t.assignee,MAX(t.updated_at) AS last FROM room_tasks t WHERE t.assignee<>?1 AND ${allowed("t.property_id")} GROUP BY 1 ORDER BY last DESC LIMIT 60`).bind("",scope)])]);
 const view=dayView(day,(stays.results as {reservation_id:string,property_id:string,property_name:string,unit_id:string,unit_number:string,arrival:string,departure:string,status:Status}[]).map((r):StayRow=>({reservationId:r.reservation_id,propertyId:r.property_id,propertyName:r.property_name,unitId:r.unit_id,unitNumber:r.unit_number,arrival:r.arrival,departure:r.departure,status:r.status})),
  (tasks.results as TaskRow[]).map((t):StoredTask=>({id:t.id,version:t.version,kind:t.kind,propertyId:t.property_id,propertyName:t.property_name,unitId:t.unit_id,unitNumber:t.unit_number,title:t.title,notes:t.notes,assignee:t.assignee,day:t.day,status:t.status})));
 return {day,total:homes.reduce((n,p)=>n+p.units.length,0),...view,people:(people.results as {assignee:string}[]).map(p=>p.assignee).sort((a,b)=>a.localeCompare(b,"pt")),
  next:(next.results as {id:string,number:number,first_name:string,last_name:string,arrival:string,status:Status,rooms:{p:string,u:string}[]}[]).map((r):Arrival=>{const places=new Map<string,string[]>();for(const x of r.rooms)places.set(x.p,[...(places.get(x.p)||[]),x.u]);return {id:r.id,number:r.number,guest:guestName({firstName:r.first_name,lastName:r.last_name}),arrival:r.arrival,status:r.status,places:[...places].map(([property,units])=>({property,units}))}})};
}
/** Cria (version 0) ou altera uma limpeza ou manutenção. */
export async function saveTask(access:Access,t:TaskInput):Promise<{ok:true}|Fail>{
 const db=database(),[found,home]=await db.batch([db.prepare("SELECT property_id,unit_id,unit_number,version FROM room_tasks WHERE id=?").bind(t.id),db.prepare("SELECT payload::jsonb->'units' AS units FROM properties WHERE id=?").bind(t.propertyId)]);
 const old=found.results[0] as {property_id:string,unit_id:string,unit_number:string,version:number}|undefined,property=home.results[0] as {units:{id:string,number:string}[]|null}|undefined;
 if(!propertyAllowed(access,t.propertyId)||(old&&!propertyAllowed(access,old.property_id)))return fail(403,SCOPE);
 if(!property)return fail(409,"Este alojamento já não existe.");
 if(t.version===0?old:!old||old.version!==t.version)return fail(409,CHANGED);
 let unitNumber="";
 if(t.unitId){
  const unit=property.units?.find(u=>u.id===t.unitId);
  // Um quarto que saiu da ficha ainda pode ter uma saída por limpar ou uma tarefa antiga.
  const past=unit?null:old?.unit_id===t.unitId?old.unit_number:(await db.prepare("SELECT unit_number FROM reservation_rooms WHERE unit_id=? AND property_id=? LIMIT 1").bind(t.unitId,t.propertyId).first<{unit_number:string}>())?.unit_number;
  if(!unit&&past==null)return fail(409,"Este quarto já não existe na ficha. Escolhe outro.");
  unitNumber=unit?.number??past??"";
 }
 const values=[t.kind,t.propertyId,t.unitId,unitNumber,t.title,t.notes,t.assignee,t.day,t.status,access.email],done=t.status==="done"?"COALESCE(done_at,now())":"NULL";
 try{
  const r=t.version===0
   ?await db.prepare(`INSERT INTO room_tasks(kind,property_id,unit_id,unit_number,title,notes,assignee,day,status,updated_by,created_by,id,done_at,started_at,category) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,${t.status==="done"?"now()":"NULL"},${t.status==="doing"?"now()":"NULL"},'${t.kind==="cleaning"?"checkout":"other"}')`).bind(...values,access.email,t.id).run()
   :await db.prepare(`UPDATE room_tasks SET kind=?,property_id=?,unit_id=?,unit_number=?,title=?,notes=?,assignee=?,day=?,status=?,updated_by=?,done_at=${done},started_at=${t.status==="doing"?"COALESCE(started_at,now())":"started_at"},updated_at=now(),version=version+1 WHERE id=? AND version=?`).bind(...values,t.id,t.version).run();
  return r.meta.changes?{ok:true}:fail(409,CHANGED);
 }catch(e){
  if(e instanceof Error&&/room_tasks_one_cleaning/.test(e.message))return fail(409,"Este quarto já tem uma limpeza nesse dia. A lista já mostra a versão atual.");
  if(e instanceof Error&&/room_tasks_pkey/.test(e.message))return fail(409,CHANGED);
  throw e;
 }
}
export async function deleteTask(access:Access,id:string):Promise<{ok:true}|Fail>{
 const db=database(),old=await db.prepare("SELECT property_id FROM room_tasks WHERE id=?").bind(id).first<{property_id:string}>();
 if(!old)return {ok:true};
 if(!propertyAllowed(access,old.property_id))return fail(403,SCOPE);
 await db.prepare("DELETE FROM room_tasks WHERE id=?").bind(id).run();
 return {ok:true};
}
