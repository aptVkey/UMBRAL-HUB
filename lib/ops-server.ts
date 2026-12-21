import {database} from "@/db/raw";
import {propertyAllowed,type Access} from "./access-server";
import {bucket,fileType} from "./corporate-server";
import {TASK_STATUS_LABEL,type Kind,type TaskStatus} from "./day";
import {cleaningOrder,maintenanceOrder,PRIORITY_LABEL,type Housekeeping,type LogEntry,type Maintenance,type OpsInput,type OpsTask,type Priority,type RoomState,type TaskDetail,type TaskPhoto,type CheckItem} from "./ops";
import {PHOTO_THUMB,photoVariantKey} from "./property";
import {localDay,type Status} from "./reservation";
import {listRooms} from "./reservation-server";

type Fail={ok:false,status:number,error:string};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const SCOPE="O teu acesso está limitado a alguns alojamentos.",CHANGED="Esta tarefa foi alterada por outra pessoa. Já tens a versão atual.",GONE="Esta tarefa já não existe.";
/** ?2: alojamentos permitidos em JSON; vazio para todos. */
const allowed=(column:string)=>`(?2='' OR ${column} IN (SELECT jsonb_array_elements_text(NULLIF(?2,'')::jsonb)))`;
const scopeOf=(a:Access)=>a.propertyIds?JSON.stringify(a.propertyIds):"";
export const lisbonDay=()=>localDay(new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Lisbon"})));
const LIVE="rr.status NOT IN ('no_show','cancelled')";
/** Colunas de uma tarefa, com o nome do alojamento, o número de fotografias e de comentários e a primeira fotografia. */
const TASK=`t.id,t.version,t.kind,t.property_id,p.name AS property_name,t.unit_id,t.unit_number,t.title,t.notes,t.assignee,t.day,t.status,t.category,t.priority,t.checklist,t.resolution,t.started_at,t.done_at,t.created_at,t.created_by,t.updated_by,t.updated_at,
 (SELECT COUNT(*) FROM room_task_photos ph WHERE ph.task_id=t.id)::int AS photos,(SELECT COUNT(*) FROM room_task_log l WHERE l.task_id=t.id AND l.kind='comment')::int AS comments,
 (SELECT ph.id FROM room_task_photos ph WHERE ph.task_id=t.id ORDER BY ph.uploaded_at LIMIT 1) AS cover`;
type Row={id:string,version:number,kind:Kind,property_id:string,property_name:string,unit_id:string,unit_number:string,title:string,notes:string,assignee:string,day:string,status:TaskStatus,category:string,priority:Priority,checklist:CheckItem[]|null,resolution:string,started_at:string|null,done_at:string|null,created_at:string|null,created_by:string,updated_by:string,updated_at:string|null,photos:number,comments:number,cover:string|null};
const fromRow=(r:Row,categoryOf:(unitId:string)=>string,today:string):OpsTask=>({id:r.id,version:r.version,kind:r.kind,propertyId:r.property_id,propertyName:r.property_name,unitId:r.unit_id,unitNumber:r.unit_number,unitCategory:categoryOf(r.unit_id),title:r.title,notes:r.notes,assignee:r.assignee,day:r.day,status:r.status,
 category:r.category||(r.kind==="cleaning"?"checkout":"other"),priority:r.priority||"normal",checklist:r.checklist||[],resolution:r.resolution,auto:false,waiting:false,arriving:null,late:r.status!=="done"&&r.day<today,
 startedAt:r.started_at,doneAt:r.done_at,createdAt:r.created_at,createdBy:r.created_by,updatedBy:r.updated_by,updatedAt:r.updated_at,photos:r.photos,comments:r.comments,cover:r.cover});

async function homes(access:Access){
 const list=await listRooms(access),cat=new Map(list.flatMap(p=>p.units.map(u=>[u.id,u.category] as const)));
 return {properties:list.map(p=>({id:p.id,name:p.name,units:p.units.map(u=>({id:u.id,number:u.number,category:u.category}))})),categoryOf:(id:string)=>cat.get(id)||""};
}
const peopleSql=(db:D1Database,scope:string)=>db.prepare(`SELECT t.assignee,MAX(t.updated_at) AS last FROM room_tasks t WHERE t.assignee<>?1 AND ${allowed("t.property_id")} GROUP BY 1 ORDER BY last DESC LIMIT 80`).bind("",scope);
const names=(rows:unknown[])=>(rows as {assignee:string}[]).map(p=>p.assignee).sort((a,b)=>a.localeCompare(b,"pt"));

/** Tudo o que o housekeeping precisa num dia: as limpezas (as das saídas aparecem sozinhas) e o estado de cada quarto. */
export async function housekeeping(access:Access,day:string):Promise<Housekeeping>{
 const db=database(),scope=scopeOf(access),today=lisbonDay(),carry=day===today;
 const [{properties,categoryOf},[stays,tasks,people]]=await Promise.all([homes(access),db.batch([
  db.prepare(`SELECT rr.reservation_id,rr.property_id,p.name AS property_name,rr.unit_id,rr.unit_number,rr.arrival,rr.departure,rr.status,r.adults,r.children FROM reservation_rooms rr JOIN reservations r ON r.id=rr.reservation_id JOIN properties p ON p.id=rr.property_id WHERE ${LIVE} AND rr.arrival<=?1::date AND rr.departure>=?1::date AND ${allowed("rr.property_id")}`).bind(day,scope),
  db.prepare(`SELECT ${TASK} FROM room_tasks t JOIN properties p ON p.id=t.property_id WHERE t.kind='cleaning' AND ${allowed("t.property_id")} AND (t.day=?1::date${carry?" OR (t.day<?1::date AND t.status<>'done')":""})`).bind(day,scope),
  peopleSql(db,scope)])]);
 type Stay={reservation_id:string,property_id:string,property_name:string,unit_id:string,unit_number:string,arrival:string,departure:string,status:Status,adults:number,children:number};
 const all=stays.results as Stay[],leaving=new Map(all.filter(s=>s.departure===day).map(s=>[s.unit_id,s])),entering=new Map(all.filter(s=>s.arrival===day).map(s=>[s.unit_id,s])),staying=new Map(all.filter(s=>s.arrival<=day&&day<s.departure).map(s=>[s.unit_id,s]));
 const arrivingOf=(unit:string)=>{const s=entering.get(unit);return s?{adults:s.adults,children:s.children,status:s.status}:null};
 const out=new Set<string>(),list=(tasks.results as Row[]).map(r=>{const t=fromRow(r,categoryOf,today),s=t.day===day?leaving.get(t.unitId):undefined;if(s)out.add(t.unitId);return {...t,auto:!!s,waiting:!!s&&s.status!=="checked_out",arriving:t.day===day||t.late?arrivingOf(t.unitId):null,late:t.day<day&&t.status!=="done"}});
 for(const s of leaving.values())if(!out.has(s.unit_id))list.push({id:`${s.unit_id}|${day}`,version:0,kind:"cleaning",propertyId:s.property_id,propertyName:s.property_name,unitId:s.unit_id,unitNumber:s.unit_number,unitCategory:categoryOf(s.unit_id),title:"",notes:"",assignee:"",day,status:"todo",category:"checkout",priority:"normal",checklist:[],resolution:"",
  auto:true,waiting:s.status!=="checked_out",arriving:arrivingOf(s.unit_id),late:false,startedAt:null,doneAt:null,createdAt:null,createdBy:"",updatedBy:"",updatedAt:null,photos:0,comments:0,cover:null});
 const byUnit=new Map<string,OpsTask>();for(const t of [...list].sort(cleaningOrder))if(!byUnit.has(t.unitId))byUnit.set(t.unitId,t);
 const rooms:RoomState[]=properties.flatMap(p=>p.units.map(u=>{const s=staying.get(u.id),d=leaving.get(u.id),t=byUnit.get(u.id);
  return {propertyId:p.id,propertyName:p.name,unitId:u.id,unitNumber:u.number,unitCategory:u.category,state:s&&d?"turnover":s&&s.arrival===day?"arrival":s?"occupied":d?"departure":"vacant",people:s?s.adults+s.children:0,until:s?.departure||null,cleaning:t?.status||null,cleaningId:t?.id||null} as RoomState}));
 return {day,today,you:access.name,people:names(people.results),properties,tasks:list.sort(cleaningOrder),rooms};
}
/** Manutenções: em aberto (todas, de qualquer dia) ou resolvidas nos últimos 90 dias. */
export async function maintenance(access:Access,which:"open"|"done"):Promise<Maintenance>{
 const db=database(),scope=scopeOf(access),today=lisbonDay();
 const [{properties,categoryOf},[tasks,people]]=await Promise.all([homes(access),db.batch([
  db.prepare(`SELECT ${TASK} FROM room_tasks t JOIN properties p ON p.id=t.property_id WHERE t.kind='maintenance' AND ${allowed("t.property_id")} AND ${which==="open"?"t.status<>'done' AND ?1=?1":"t.status='done' AND t.done_at>=?1::date-90"} ORDER BY t.done_at DESC NULLS LAST LIMIT 500`).bind(today,scope),
  peopleSql(db,scope)])]);
 return {today,you:access.name,people:names(people.results),properties,tasks:(tasks.results as Row[]).map(r=>fromRow(r,categoryOf,today)).sort(maintenanceOrder)};
}
/** Uma tarefa com as fotografias e o histórico. */
export async function taskDetail(access:Access,id:string):Promise<TaskDetail|null>{
 const db=database(),today=lisbonDay(),[task,photos,log]=await db.batch([
  db.prepare(`SELECT ${TASK} FROM room_tasks t JOIN properties p ON p.id=t.property_id WHERE t.id=?`).bind(id),
  db.prepare("SELECT id,stage,name,uploaded_by,uploaded_at FROM room_task_photos WHERE task_id=? ORDER BY uploaded_at,id").bind(id),
  db.prepare("SELECT id,kind,body,by_name,by_email,at FROM room_task_log WHERE task_id=? ORDER BY at,id").bind(id)]);
 const row=task.results[0] as Row|undefined;
 if(!row||!propertyAllowed(access,row.property_id))return null;
 const {categoryOf}=await homes(access);
 return {task:fromRow(row,categoryOf,today),
  photos:(photos.results as {id:string,stage:TaskPhoto["stage"],name:string,uploaded_by:string,uploaded_at:string}[]).map(p=>({id:p.id,stage:p.stage,name:p.name,uploadedBy:p.uploaded_by,uploadedAt:p.uploaded_at})),
  log:(log.results as {id:string,kind:LogEntry["kind"],body:string,by_name:string,by_email:string,at:string}[]).map(l=>({id:l.id,kind:l.kind,body:l.body,byName:l.by_name,byEmail:l.by_email,at:l.at}))};
}
const logRow=(db:D1Database,access:Access,taskId:string,kind:LogEntry["kind"],body:string)=>db.prepare("INSERT INTO room_task_log(id,task_id,kind,body,by_email,by_name) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),taskId,kind,body,access.email,access.name||access.email);

/** Cria (version 0) ou altera uma limpeza ou manutenção, e regista no histórico o que mudou. */
export async function saveOps(access:Access,t:OpsInput):Promise<{ok:true,id:string,version:number}|Fail>{
 const db=database(),[found,home]=await db.batch([db.prepare("SELECT property_id,unit_id,unit_number,version,status,assignee,priority FROM room_tasks WHERE id=?").bind(t.id),db.prepare("SELECT payload::jsonb->'units' AS units FROM properties WHERE id=?").bind(t.propertyId)]);
 const old=found.results[0] as {property_id:string,unit_id:string,unit_number:string,version:number,status:TaskStatus,assignee:string,priority:Priority}|undefined,property=home.results[0] as {units:{id:string,number:string}[]|null}|undefined;
 if(!propertyAllowed(access,t.propertyId)||(old&&!propertyAllowed(access,old.property_id)))return fail(403,SCOPE);
 if(!property)return fail(409,"Este alojamento já não existe.");
 if(t.version===0?old:!old||old.version!==t.version)return fail(409,old||t.version===0?CHANGED:GONE);
 let unitNumber="";
 if(t.unitId){
  const unit=property.units?.find(u=>u.id===t.unitId);
  // Um quarto que saiu da ficha ainda pode ter uma saída por limpar ou uma tarefa antiga.
  const past=unit?null:old?.unit_id===t.unitId?old.unit_number:(await db.prepare("SELECT unit_number FROM reservation_rooms WHERE unit_id=? AND property_id=? LIMIT 1").bind(t.unitId,t.propertyId).first<{unit_number:string}>())?.unit_number;
  if(!unit&&past==null)return fail(409,"Este quarto já não existe na ficha. Escolhe outro.");
  unitNumber=unit?.number??past??"";
 }
 const category=t.category||(t.kind==="cleaning"?"checkout":"other"),priority=t.kind==="cleaning"?"normal":t.priority;
 const values=[t.kind,t.propertyId,t.unitId,unitNumber,t.title,t.notes,t.assignee,t.day,t.status,category,priority,JSON.stringify(t.checklist),t.resolution,access.email];
 const done=t.status==="done"?"COALESCE(done_at,now())":"NULL",started=t.status==="doing"||t.status==="done"?"COALESCE(started_at,now())":"started_at";
 const label=(s:TaskStatus)=>TASK_STATUS_LABEL[t.kind][s];
 const log=old?[
  ...(old.status!==t.status?[logRow(db,access,t.id,"status",`${label(old.status)} → ${label(t.status)}`)]:[]),
  ...(old.assignee!==t.assignee?[logRow(db,access,t.id,"assignee",t.assignee?`Atribuída a ${t.assignee}`:"Sem responsável")]:[]),
  ...(t.kind==="maintenance"&&old.priority!==priority?[logRow(db,access,t.id,"priority",`Prioridade ${PRIORITY_LABEL[priority].toLowerCase()}`)]:[])]
  :[logRow(db,access,t.id,"created",t.kind==="cleaning"?"Limpeza registada":"Avaria registada")];
 try{
  const [r]=await db.batch([t.version===0
   ?db.prepare(`INSERT INTO room_tasks(kind,property_id,unit_id,unit_number,title,notes,assignee,day,status,category,priority,checklist,resolution,updated_by,created_by,id,done_at,started_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?::jsonb,?,?,?,?,${t.status==="done"?"now()":"NULL"},${t.status==="doing"||t.status==="done"?"now()":"NULL"})`).bind(...values,access.email,t.id)
   :db.prepare(`UPDATE room_tasks SET kind=?,property_id=?,unit_id=?,unit_number=?,title=?,notes=?,assignee=?,day=?,status=?,category=?,priority=?,checklist=?::jsonb,resolution=?,updated_by=?,done_at=${done},started_at=${started},updated_at=now(),version=version+1 WHERE id=? AND version=?`).bind(...values,t.id,t.version),...log]);
  return r.meta.changes?{ok:true,id:t.id,version:t.version+1}:fail(409,CHANGED);
 }catch(e){
  if(e instanceof Error&&/room_tasks_one_cleaning/.test(e.message))return fail(409,"Este quarto já tem uma limpeza nesse dia. Já tens a versão atual.");
  if(e instanceof Error&&/room_tasks_pkey/.test(e.message))return fail(409,CHANGED);
  throw e;
 }
}
async function owner(access:Access,id:string){const row=await database().prepare("SELECT property_id FROM room_tasks WHERE id=?").bind(id).first<{property_id:string}>();return !row?fail(404,GONE):!propertyAllowed(access,row.property_id)?fail(403,SCOPE):{ok:true as const,propertyId:row.property_id}}
export async function deleteOps(access:Access,id:string):Promise<{ok:true}|Fail>{
 const db=database(),o=await owner(access,id);if(!o.ok)return o.status===404?{ok:true}:o;
 const {results}=await db.prepare("SELECT key FROM room_task_photos WHERE task_id=?").bind(id).all<{key:string}>();
 await db.prepare("DELETE FROM room_tasks WHERE id=?").bind(id).run();
 await Promise.all(results.map(r=>removeFiles(r.key)));
 return {ok:true};
}
export async function addComment(access:Access,id:string,body:string):Promise<{ok:true}|Fail>{
 const o=await owner(access,id);if(!o.ok)return o;
 await logRow(database(),access,id,"comment",body).run();
 return {ok:true};
}
async function removeFiles(key:string){await Promise.all([key,photoVariantKey(key,PHOTO_THUMB)].map(async k=>{try{await bucket().delete(k)}catch(e){console.error("Remove task photo",e)}}))}
/** Guarda uma fotografia (já reduzida no telemóvel) e a miniatura. */
export async function addPhoto(access:Access,taskId:string,stage:TaskPhoto["stage"],file:File,thumb:File|null):Promise<{ok:true,photo:TaskPhoto}|Fail>{
 const o=await owner(access,taskId);if(!o.ok)return o;
 if(!file.size)return fail(400,"A fotografia está vazia.");
 if(file.size>8*1024*1024)return fail(400,"A fotografia é demasiado grande.");
 const mime=await fileType(file);if(!mime?.startsWith("image/"))return fail(400,"Envia uma fotografia em JPG, PNG ou WEBP.");
 const id=crypto.randomUUID(),key=`room-tasks/${o.propertyId}/${taskId}/${id}`,name=file.name.replace(/[\/\\\x00-\x1F\x7F]/g,"_").slice(0,120)||"foto.jpg",db=database();
 try{
  await bucket().put(key,file.stream(),{httpMetadata:{contentType:mime}});
  if(thumb&&thumb.size<=1024*1024&&await fileType(thumb)==="image/jpeg")await bucket().put(photoVariantKey(key,PHOTO_THUMB),thumb.stream(),{httpMetadata:{contentType:"image/jpeg"}}).catch(e=>console.error("Upload task photo thumb",e));
  await db.batch([db.prepare("INSERT INTO room_task_photos(id,task_id,property_id,key,name,size,type,stage,uploaded_by) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,taskId,o.propertyId,key,name,file.size,mime,stage,access.name||access.email),
   logRow(db,access,taskId,"photo",stage==="before"?"Fotografia do antes":stage==="after"?"Fotografia do depois":"Fotografia")]);
  return {ok:true,photo:{id,stage,name,uploadedBy:access.name||access.email,uploadedAt:new Date().toISOString()}};
 }catch(e){await removeFiles(key);throw e}
}
export async function deletePhoto(access:Access,id:string):Promise<{ok:true}|Fail>{
 const db=database(),row=await db.prepare("SELECT key,property_id FROM room_task_photos WHERE id=?").bind(id).first<{key:string,property_id:string}>();
 if(!row)return {ok:true};
 if(!propertyAllowed(access,row.property_id))return fail(403,SCOPE);
 await db.prepare("DELETE FROM room_task_photos WHERE id=?").bind(id).run();
 await removeFiles(row.key);
 return {ok:true};
}
/** Devolve a fotografia (ou a miniatura) só a quem tem acesso ao alojamento. */
export async function photoFile(access:Access,id:string,small:boolean){
 const row=await database().prepare("SELECT key,type,property_id FROM room_task_photos WHERE id=?").bind(id).first<{key:string,type:string,property_id:string}>();
 if(!row)return fail(404,"A fotografia já não existe.");
 if(!propertyAllowed(access,row.property_id))return fail(403,SCOPE);
 const thumb=small?await bucket().get(photoVariantKey(row.key,PHOTO_THUMB)):null,object=thumb??await bucket().get(row.key);
 if(!object)return fail(503,"A fotografia está indisponível. Tenta novamente.");
 return {ok:true as const,body:object.body,size:object.size,type:thumb?"image/jpeg":row.type};
}
