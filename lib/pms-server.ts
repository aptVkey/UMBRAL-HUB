import {database} from "@/db/raw";
import type {Access} from "./access-server";
import {addDays,isIsoDate,PMS_PAGE_SIZE,RES_STATUSES,type DateField,type GuestRow,type HousekeepingRoom,type PlanningBar,type PmsProperty,type PmsUnit,type Reservation,type ResStatus,type RoomStatus,type SyncRun} from "./pms";

/** Quem tem acesso limitado a alguns alojamentos só vê os desses. */
export const canSee=(a:Access,propertyId:string)=>a.propertyIds===null||a.propertyIds.includes(propertyId);
const scopeSql=(a:Access,col:string,params:unknown[])=>{if(a.propertyIds===null)return "";params.push(JSON.stringify(a.propertyIds));return `${col} IN (SELECT jsonb_array_elements_text(?::jsonb))`};
const like=(q:string)=>"%"+q.replace(/[\\%_]/g,m=>"\\"+m)+"%";

/** Alojamentos visíveis com os seus quartos (vêm da ficha do alojamento: separador Quartos). */
export async function pmsProperties(a:Access):Promise<PmsProperty[]>{
 const {results}=await database().prepare("SELECT id,name,payload FROM properties ORDER BY lower(name)").all<{id:string,name:string,payload:string}>();
 return results.filter(p=>canSee(a,p.id)).flatMap(p=>{
  let d:{status?:string,units?:PmsUnit[]}={};try{d=JSON.parse(p.payload)}catch{}
  if(d.status==="Inativo")return [];
  const units=(d.units||[]).map(u=>({id:u.id,number:u.number,categoryCode:u.categoryCode||"",categoryName:u.categoryName||u.categoryCode||"Sem categoria"}));
  return [{id:p.id,name:p.name,units}];
 });
}

type Row={id:string,property_id:string,property_name:string,source:string,external_id:string|null,number:string,status:ResStatus,guest_id:string|null,guest_name:string,arrival:string,departure:string,adults:number,children:number,board:string,rate_plan:string,rate_code:string,total_cents:number|string,currency:string,agency:string,company:string,channel:string,cro:string,voucher:string,market:string,source_code:string,group_name:string,notes:string,created_by:string,booked_at:string|null,rooms:unknown,created_at:string,updated_at:string};
const SELECT=`SELECT r.*,p.name AS property_name,
 COALESCE((SELECT json_agg(json_build_object('id',x.id,'unitId',x.unit_id,'unitNumber',x.unit_number,'categoryCode',x.category_code,'arrival',x.arrival,'departure',x.departure,'adults',x.adults,'children',x.children,'priceCents',x.price_cents) ORDER BY x.unit_number,x.id) FROM pms_reservation_rooms x WHERE x.reservation_id=r.id),'[]'::json) AS rooms
 FROM pms_reservations r JOIN properties p ON p.id=r.property_id`;
const toReservation=(r:Row):Reservation=>({id:r.id,propertyId:r.property_id,propertyName:r.property_name,source:r.source,externalId:r.external_id,number:r.number,status:r.status,guestId:r.guest_id,guestName:r.guest_name,arrival:r.arrival,departure:r.departure,adults:Number(r.adults),children:Number(r.children),board:r.board,ratePlan:r.rate_plan,rateCode:r.rate_code,totalCents:Number(r.total_cents),currency:r.currency,agency:r.agency,company:r.company,channel:r.channel,cro:r.cro,voucher:r.voucher,market:r.market,sourceCode:r.source_code,groupName:r.group_name,notes:r.notes,createdBy:r.created_by,bookedAt:r.booked_at,
 rooms:((typeof r.rooms==="string"?JSON.parse(r.rooms):r.rooms) as Reservation["rooms"]||[]).map(x=>({...x,priceCents:Number(x.priceCents)})),createdAt:r.created_at,updatedAt:r.updated_at});

export type ReservationQuery={q:string,property:string,status:string,channel:string,dateField:DateField,from:string,to:string,page:number};
export function invalidReservationQuery(f:ReservationQuery){
 if(f.status&&f.status!=="active"&&!(RES_STATUSES as readonly string[]).includes(f.status))return "Estado inválido.";
 if(!["arrival","departure","booked"].includes(f.dateField))return "Campo de data inválido.";
 if((f.from&&!isIsoDate(f.from))||(f.to&&!isIsoDate(f.to)))return "Data inválida.";
 if(f.from&&f.to&&f.to<f.from)return "A data final deve ser igual ou posterior à inicial.";
 return null;
}
/** Uma página da lista de reservas, filtrada e ordenada na base de dados, com o total e os números do dia. */
export async function listReservations(a:Access,f:ReservationQuery,today:string){
 const db=database(),where:string[]=[],params:unknown[]=[];
 const scope=scopeSql(a,"r.property_id",params);if(scope)where.push(scope);
 const scopeWhere=[...where],scopeParams=[...params];
 if(f.property){where.push("r.property_id=?");params.push(f.property)}
 if(f.status==="active")where.push("r.status NOT IN ('cancelled','no_show')");else if(f.status){where.push("r.status=?");params.push(f.status)}
 if(f.channel){where.push("r.channel=?");params.push(f.channel)}
 const col=f.dateField==="booked"?"left(COALESCE(r.booked_at,r.created_at),10)":`r.${f.dateField}`;
 if(f.from){where.push(`${col}>=?`);params.push(f.from)}
 if(f.to){where.push(`${col}<=?`);params.push(f.to)}
 const q=f.q.trim().slice(0,120);if(q){const l=like(q);where.push("(r.number ILIKE ? OR r.guest_name ILIKE ? OR r.voucher ILIKE ? OR r.agency ILIKE ? OR r.company ILIKE ?)");params.push(l,l,l,l,l)}
 const w=where.length?" WHERE "+where.join(" AND "):"",sw=scopeWhere.length?" AND "+scopeWhere.join(" AND "):"";
 const page=Math.max(1,Math.floor(f.page)||1),live="r.status NOT IN ('cancelled','no_show')";
 const [items,total,day,channels]=await db.batch([
  db.prepare(`${SELECT}${w} ORDER BY COALESCE(r.booked_at,r.created_at) DESC, r.number DESC, r.id LIMIT ${PMS_PAGE_SIZE} OFFSET ${(page-1)*PMS_PAGE_SIZE}`).bind(...params),
  db.prepare(`SELECT COUNT(*) AS n FROM pms_reservations r JOIN properties p ON p.id=r.property_id${w}`).bind(...params),
  db.prepare(`SELECT COUNT(*) FILTER (WHERE r.arrival=?) AS arrivals,COUNT(*) FILTER (WHERE r.departure=?) AS departures,COUNT(*) FILTER (WHERE r.arrival<=? AND r.departure>?) AS in_house,COUNT(*) AS total FROM pms_reservations r WHERE ${live}${sw}`).bind(today,today,today,today,...scopeParams),
  db.prepare(`SELECT DISTINCT r.channel FROM pms_reservations r WHERE r.channel<>''${sw} ORDER BY 1 LIMIT 100`).bind(...scopeParams),
 ]);
 const d=(day.results[0]||{}) as Record<string,number>;
 return {reservations:(items.results as Row[]).map(toReservation),total:Number((total.results[0] as {n:number}|undefined)?.n||0),page,pageSize:PMS_PAGE_SIZE,
  today:{arrivals:Number(d.arrivals||0),departures:Number(d.departures||0),inHouse:Number(d.in_house||0),total:Number(d.total||0)},
  channels:(channels.results as {channel:string}[]).map(c=>c.channel)};
}

/** Barras do planning: quartos de reserva que tocam no intervalo [from, from+days). */
export async function planning(propertyId:string,from:string,days:number){
 const db=database(),to=addDays(from,days);
 const [bars,status]=await db.batch([
  db.prepare(`SELECT x.id AS room_id,r.id AS reservation_id,r.number,r.status,r.guest_name,x.unit_id,x.unit_number,x.category_code,x.arrival,x.departure,r.channel,x.adults+x.children AS pax
   FROM pms_reservation_rooms x JOIN pms_reservations r ON r.id=x.reservation_id
   WHERE x.property_id=? AND x.arrival<? AND x.departure>? AND r.status NOT IN ('cancelled','no_show') ORDER BY x.arrival LIMIT 5000`).bind(propertyId,to,from),
  db.prepare("SELECT unit_id,status FROM pms_room_status WHERE property_id=?").bind(propertyId),
 ]);
 return {
  bars:(bars.results as Record<string,unknown>[]).map(b=>({roomId:String(b.room_id),reservationId:String(b.reservation_id),number:String(b.number),status:b.status as ResStatus,guestName:String(b.guest_name),unitId:String(b.unit_id),unitNumber:String(b.unit_number),categoryCode:String(b.category_code),arrival:String(b.arrival),departure:String(b.departure),channel:String(b.channel),pax:Number(b.pax)})) as PlanningBar[],
  roomStatus:Object.fromEntries((status.results as {unit_id:string,status:RoomStatus}[]).map(s=>[s.unit_id,s.status])) as Record<string,RoomStatus>,
 };
}

/** Receção: chegadas, saídas e hóspedes em casa numa data (todos os alojamentos visíveis ou só um). */
export async function frontDesk(a:Access,property:string,date:string){
 const db=database(),params:unknown[]=[],where:string[]=["r.status NOT IN ('cancelled','no_show')"];
 const scope=scopeSql(a,"r.property_id",params);if(scope)where.push(scope);
 if(property){where.push("r.property_id=?");params.push(property)}
 const w=" WHERE "+where.join(" AND ");
 const [arr,dep,inh]=await db.batch([
  db.prepare(`${SELECT}${w} AND r.arrival=? ORDER BY p.name,r.guest_name LIMIT 500`).bind(...params,date),
  db.prepare(`${SELECT}${w} AND r.departure=? ORDER BY p.name,r.guest_name LIMIT 500`).bind(...params,date),
  db.prepare(`${SELECT}${w} AND r.arrival<? AND r.departure>? ORDER BY p.name,r.guest_name LIMIT 1000`).bind(...params,date,date),
 ]);
 const map=(x:{results:unknown[]})=>(x.results as Row[]).map(toReservation);
 return {arrivals:map(arr),departures:map(dep),inHouse:map(inh)};
}

/** Governanta: cada quarto do alojamento com o estado de limpeza e a ocupação do dia. */
export async function housekeeping(p:PmsProperty,date:string):Promise<HousekeepingRoom[]>{
 const db=database();
 const [st,occ]=await db.batch([
  db.prepare("SELECT unit_id,status,note,updated_by,updated_at FROM pms_room_status WHERE property_id=?").bind(p.id),
  db.prepare(`SELECT x.unit_id,x.arrival,x.departure,r.guest_name FROM pms_reservation_rooms x JOIN pms_reservations r ON r.id=x.reservation_id
   WHERE x.property_id=? AND x.arrival<=? AND x.departure>=? AND r.status NOT IN ('cancelled','no_show','checked_out')`).bind(p.id,date,date),
 ]);
 const status=new Map((st.results as {unit_id:string,status:RoomStatus,note:string,updated_by:string,updated_at:string}[]).map(s=>[s.unit_id,s]));
 const stays=occ.results as {unit_id:string,arrival:string,departure:string,guest_name:string}[];
 return p.units.map(u=>{const s=status.get(u.id),mine=stays.filter(x=>x.unit_id===u.id),now=mine.find(x=>x.arrival<=date&&x.departure>date);
  return {...u,status:s?.status??null,note:s?.note||"",updatedBy:s?.updated_by||"",updatedAt:s?.updated_at||null,occupied:!!now,arriving:mine.some(x=>x.arrival===date),departing:mine.some(x=>x.departure===date),guestName:now?.guest_name||mine[0]?.guest_name||""}});
}

/** Hóspedes (sem documentos de identificação: esses só aparecem na ficha, numa fase seguinte). */
export async function listGuests(a:Access,q:string,page:number){
 const db=database(),params:unknown[]=[],where:string[]=[];
 if(a.propertyIds!==null){params.push(JSON.stringify(a.propertyIds));where.push("EXISTS (SELECT 1 FROM pms_reservations r WHERE r.guest_id=g.id AND r.property_id IN (SELECT jsonb_array_elements_text(?::jsonb)))")}
 const s=q.trim().slice(0,120);if(s){const l=like(s);where.push("(g.first_name ILIKE ? OR g.last_name ILIKE ? OR (g.first_name||' '||g.last_name) ILIKE ? OR g.email ILIKE ? OR g.phone ILIKE ?)");params.push(l,l,l,l,l)}
 const w=where.length?" WHERE "+where.join(" AND "):"",pg=Math.max(1,Math.floor(page)||1);
 const [items,total]=await db.batch([
  db.prepare(`SELECT g.id,trim(g.first_name||' '||g.last_name) AS name,g.email,g.phone,g.nationality,g.country,g.source,
   (SELECT COUNT(*) FROM pms_reservations r WHERE r.guest_id=g.id AND r.status NOT IN ('cancelled','no_show')) AS stays,
   (SELECT MAX(r.arrival) FROM pms_reservations r WHERE r.guest_id=g.id AND r.status NOT IN ('cancelled','no_show')) AS last_stay
   FROM pms_guests g${w} ORDER BY lower(g.last_name),lower(g.first_name),g.id LIMIT ${PMS_PAGE_SIZE} OFFSET ${(pg-1)*PMS_PAGE_SIZE}`).bind(...params),
  db.prepare(`SELECT COUNT(*) AS n FROM pms_guests g${w}`).bind(...params),
 ]);
 return {guests:(items.results as Record<string,unknown>[]).map(g=>({id:String(g.id),name:String(g.name||""),email:String(g.email||""),phone:String(g.phone||""),nationality:String(g.nationality||""),country:String(g.country||""),source:String(g.source||""),stays:Number(g.stays||0),lastStay:(g.last_stay as string|null)||null})) as GuestRow[],
  total:Number((total.results[0] as {n:number}|undefined)?.n||0),page:pg,pageSize:PMS_PAGE_SIZE};
}

/** Ligação ao Host: se está configurada no servidor e as últimas sincronizações. */
export async function syncOverview(){
 const {results}=await database().prepare("SELECT * FROM pms_sync_log ORDER BY started_at DESC LIMIT 20").all<Record<string,string|null>>();
 const runs:SyncRun[]=results.map(r=>{let counts={};try{counts=JSON.parse(r.counts||"{}")}catch{}return {id:String(r.id),provider:String(r.provider),kind:String(r.kind||""),status:String(r.status),counts,error:String(r.error||""),startedAt:String(r.started_at),finishedAt:r.finished_at}});
 return {host:{configured:!!process.env.HOST_API_URL&&!!process.env.HOST_API_KEY},runs};
}

/** A migração ainda não foi aplicada na base de dados. */
export const missingTables=(e:unknown)=>e instanceof Error&&/pms_\w+/.test(e.message)&&/does not exist|não existe/i.test(e.message);
