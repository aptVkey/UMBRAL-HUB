import {z} from "zod";
import {database} from "@/db/raw";
import {propertyAllowed,type Access} from "./access-server";
import {onlineCheckin} from "./online-checkin-server";
import type {OccupancyProperty} from "./occupancy";
import {guestName,holdsRoom,isDay,localDay,STATUSES,type FoundGuest,type Guest,type ListedReservation,type ListQuery,type Reservation,type ReservationInput,type SlimReservation,type Status,type Stay} from "./reservation";
export const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
type Fail={ok:false,status:number,error:string,duplicate?:FoundGuest};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const SCOPE="O teu acesso está limitado a alguns alojamentos.",CHANGED="Esta reserva foi alterada noutra janela. Fecha-a e volta a abrir para veres a versão atual.";
/** Filtro de alojamentos para quem tem acesso limitado. */
export const scope=(a:Access,column:string)=>a.propertyIds===null?{sql:"TRUE",params:[] as string[]}:a.propertyIds.length?{sql:`${column} IN (${a.propertyIds.map(()=>"?").join(",")})`,params:a.propertyIds}:{sql:"FALSE",params:[] as string[]};

/** Alojamentos e quartos do mapa, lidos das fichas a cada pedido: um alojamento ou quarto novo aparece sem mais nenhum passo. Só segue o necessário (sem códigos de keysafe, tarifas, etc.). */
export async function listRooms(access:Access):Promise<OccupancyProperty[]>{
 const {results}=await database().prepare("SELECT id,name,payload::jsonb->>'city' AS city,payload::jsonb->'units' AS units,payload::jsonb->'rooms' AS rooms FROM properties WHERE COALESCE(payload::jsonb->>'status','')<>'Inativo' ORDER BY lower(name)").all<{id:string,name:string,city:string|null,units:{id:string,number:string,categoryCode?:string,categoryName?:string}[]|null,rooms:{code:string,capacity:number}[]|null}>();
 return results.filter(p=>propertyAllowed(access,p.id)).map(p=>({id:p.id,name:p.name,city:p.city||"",units:(p.units||[]).map(u=>({id:u.id,number:u.number,category:u.categoryName||"",capacity:(u.categoryCode&&p.rooms?.find(r=>r.code===u.categoryCode)?.capacity)||null}))}));
}
/** Quartos reservados que tocam em [from, to), incluindo os que saem no próprio dia `from`. Traz também os cancelados e os que não compareceram. */
export async function listReservations(access:Access,from:string,to:string){
 const s=scope(access,"rr.property_id");
 const {results}=await database().prepare(`SELECT r.id,r.number,rr.property_id,rr.unit_id,rr.unit_number,rr.arrival,rr.departure,rr.status,g.first_name,g.last_name,r.adults,r.children,r.channel,r.total_cents,(SELECT COUNT(*) FROM reservation_rooms o WHERE o.reservation_id=r.id AND o.status NOT IN ('no_show','cancelled'))::int AS rooms FROM reservation_rooms rr JOIN reservations r ON r.id=rr.reservation_id JOIN guests g ON g.id=r.guest_id WHERE rr.arrival<? AND rr.departure>=? AND ${s.sql} ORDER BY rr.arrival,r.number`).bind(to,from,...s.params).all<{id:string,number:number,property_id:string,unit_id:string,unit_number:string,arrival:string,departure:string,status:Status,first_name:string,last_name:string,adults:number,children:number,channel:string,total_cents:number|null,rooms:number}>();
 return results.map((r):SlimReservation=>({id:r.id,number:r.number,propertyId:r.property_id,unitId:r.unit_id,unitNumber:r.unit_number,arrival:r.arrival,departure:r.departure,status:r.status,guest:guestName({firstName:r.first_name,lastName:r.last_name}),adults:r.adults,children:r.children,channel:r.channel,totalCents:r.total_cents,rooms:r.rooms}));
}
export const PLAIN=(sql:string)=>`translate(lower(${sql}),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn')`;
export const words=(query:string)=>query.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().split(/\s+/).filter(Boolean).slice(0,6);
/** Tabela de reservas, uma linha por reserva. Só entram as paragens dos alojamentos a que a pessoa tem acesso. */
export async function searchReservations(access:Access,q:ListQuery):Promise<{list:ListedReservation[],total:number}>{
 const s=scope(access,"rr.property_id"),hit:string[]=[],hitParams:string[]=[],today=localDay(new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Lisbon"}))),find=words(q.query);
 if(q.status){hit.push("rr.status=?");hitParams.push(q.status)}
 if(q.from){hit.push("rr.departure>=?::date");hitParams.push(q.from)}
 if(q.to){hit.push("rr.arrival<=?::date");hitParams.push(q.to)}
 const order=q.sort==="new"?"r.number DESC":"(x.departure>=?::date) DESC,CASE WHEN x.departure>=?::date THEN x.arrival END,x.arrival DESC,r.number DESC";
 const {results}=await database().prepare(`WITH x AS (SELECT rr.reservation_id,MIN(rr.arrival) AS arrival,MAX(rr.departure) AS departure,bool_or(${hit.join(" AND ")||"TRUE"}) AS hit,string_agg(rr.unit_number||' '||p.name,' ') AS hay,jsonb_agg(jsonb_build_object('p',p.name,'u',rr.unit_number,'s',rr.status) ORDER BY rr.arrival,lower(p.name),rr.unit_number) AS rooms FROM reservation_rooms rr JOIN properties p ON p.id=rr.property_id WHERE ${s.sql} GROUP BY rr.reservation_id)
  SELECT r.id,r.number,g.first_name,g.last_name,r.channel,r.voucher,r.invoice,r.adults,r.children,r.total_cents,x.arrival,x.departure,x.rooms,(COUNT(*) OVER())::int AS total FROM x JOIN reservations r ON r.id=x.reservation_id JOIN guests g ON g.id=r.guest_id
  WHERE x.hit${find.map(()=>` AND strpos(${PLAIN("'#'||r.number||' '||g.first_name||' '||g.last_name||' '||g.email||' '||regexp_replace(g.phone,'[^0-9+]','','g')||' '||r.voucher||' '||r.invoice||' '||x.hay")},?)>0`).join("")} ORDER BY ${order} LIMIT ${q.limit} OFFSET ${q.offset}`)
  .bind(...hitParams,...s.params,...find,...(q.sort==="new"?[]:[today,today])).all<{id:string,number:number,first_name:string,last_name:string,channel:string,voucher:string,invoice:string,adults:number,children:number,total_cents:number|null,arrival:string,departure:string,rooms:{p:string,u:string,s:Status}[],total:number}>();
 return {total:results[0]?.total||0,list:results.map(r=>{const places=new Map<string,Set<string>>();for(const x of r.rooms)places.set(x.p,(places.get(x.p)||new Set()).add(x.u));
  return {id:r.id,number:r.number,guest:guestName({firstName:r.first_name,lastName:r.last_name}),channel:r.channel,voucher:r.voucher,invoice:r.invoice,adults:r.adults,children:r.children,totalCents:r.total_cents,arrival:r.arrival,departure:r.departure,statuses:STATUSES.filter(x=>r.rooms.some(y=>y.s===x)),places:[...places].map(([property,u])=>({property,units:[...u]}))}})};
}
export type GuestRow={first_name:string,last_name:string,email:string,phone:string,nationality:string,birth_date:string|null,birth_place:string,document_type:Guest["documentType"],document_number:string,document_country:string,country:string,city:string};
export const GUEST_COLUMNS=["first_name","last_name","email","phone","nationality","birth_date","birth_place","document_type","document_number","document_country","country","city"] as const;
export const guestSelect=GUEST_COLUMNS.map(c=>"g."+c).join(",");
export const guestFields=(r:GuestRow)=>({firstName:r.first_name,lastName:r.last_name,email:r.email,phone:r.phone,nationality:r.nationality,birthDate:r.birth_date||"",birthPlace:r.birth_place,documentType:r.document_type,documentNumber:r.document_number,documentCountry:r.document_country,country:r.country,city:r.city});
export const guestValues=(g:Guest)=>[g.firstName,g.lastName,g.email,g.phone,g.nationality,g.birthDate||null,g.birthPlace,g.documentType,g.documentNumber,g.documentCountry,g.country,g.city];
type Row={id:string,number:number,version:number,adults:number,children:number,channel:string,total_cents:number|null,voucher:string,invoice:string,notes:string,created_by:string,created_name:string|null,created_at:string,updated_at:string,guest_id:string,guest_version:number}&GuestRow;
type RoomRow={property_id:string,property_name:string,unit_id:string,unit_number:string,arrival:string,departure:string,status:Status};
export async function getReservation(access:Access,id:string):Promise<Reservation|null>{
 const db=database(),[head,rooms]=await db.batch([
  db.prepare(`SELECT r.id,r.number,r.version,r.adults,r.children,r.channel,r.total_cents,r.voucher,r.invoice,r.notes,r.created_by,m.payload::jsonb->>'name' AS created_name,r.created_at,r.updated_at,g.id AS guest_id,g.version AS guest_version,${guestSelect} FROM reservations r JOIN guests g ON g.id=r.guest_id LEFT JOIN team_members m ON m.email=r.created_by WHERE r.id=?`).bind(id),
  db.prepare("SELECT rr.property_id,p.name AS property_name,rr.unit_id,rr.unit_number,rr.arrival,rr.departure,rr.status FROM reservation_rooms rr JOIN properties p ON p.id=rr.property_id WHERE rr.reservation_id=? ORDER BY rr.arrival,lower(p.name),rr.departure,rr.unit_number").bind(id)]);
 const r=head.results[0] as Row|undefined;if(!r)return null;
 const all=new Map<string,Stay>();
 for(const x of rooms.results as RoomRow[]){const key=[x.property_id,x.arrival,x.departure,x.status].join("|"),s=all.get(key)||{propertyId:x.property_id,propertyName:x.property_name,arrival:x.arrival,departure:x.departure,status:x.status,units:[]};s.units.push({id:x.unit_id,number:x.unit_number});all.set(key,s)}
 const stays=[...all.values()].filter(s=>propertyAllowed(access,s.propertyId));if(!stays.length)return null;
 // Documento e nascimento só seguem para quem pode editar reservas.
 const masked=access.areas.reservations!=="edit",guest={id:r.guest_id,version:r.guest_version,...guestFields(r)};
 return {id:r.id,version:r.version,number:r.number,stays,hidden:all.size-stays.length,masked,online:await onlineCheckin(r.id,masked),adults:r.adults,children:r.children,channel:r.channel,totalCents:r.total_cents,voucher:r.voucher,invoice:r.invoice,notes:r.notes,createdBy:r.created_name||r.created_by,createdAt:r.created_at,updatedAt:r.updated_at,guest:masked?{...guest,birthDate:"",birthPlace:"",documentType:"",documentNumber:"",documentCountry:""}:guest};
}

/** Quem tem acesso limitado só vê os clientes dos seus alojamentos e os que criou. */
export function guestScope(access:Access){
 if(access.propertyIds===null)return {sql:"TRUE",params:[] as string[]};
 const s=scope(access,"xr.property_id");
 return {sql:`(g.created_by=? OR EXISTS(SELECT 1 FROM reservations x JOIN reservation_rooms xr ON xr.reservation_id=x.id WHERE x.guest_id=g.id AND ${s.sql}))`,params:[access.email,...s.params]};
}
async function findGuests(access:Access,where:string,params:unknown[],limit:number):Promise<FoundGuest[]>{
 const s=guestScope(access),c=scope(access,"cr.property_id");
 const {results}=await database().prepare(`SELECT g.id,g.version,${guestSelect},(SELECT COUNT(DISTINCT c.id) FROM reservations c JOIN reservation_rooms cr ON cr.reservation_id=c.id WHERE c.guest_id=g.id AND cr.status<>'cancelled' AND ${c.sql})::int AS stays FROM guests g WHERE ${where} AND ${s.sql} ORDER BY lower(g.first_name),lower(g.last_name) LIMIT ${limit}`).bind(...c.params,...params,...s.params).all<GuestRow&{id:string,version:number,stays:number}>();
 return results.map(r=>({id:r.id,version:r.version,...guestFields(r),stays:r.stays}));
}
const HAY=PLAIN("g.first_name||' '||g.last_name||' '||g.email||' '||g.phone||' '||g.document_number||' '||regexp_replace(g.phone,'[^0-9+]','','g')");
export async function searchGuests(access:Access,query:string){
 const find=words(query);
 return find.length?findGuests(access,find.map(()=>`strpos(${HAY},?)>0`).join(" AND "),find,8):[];
}
const digits=(phone:string)=>phone.replace(/\D/g,"").slice(-9);
export async function sameGuest(access:Access,g:Guest){
 const by:string[]=[],params:string[]=[];
 if(g.email){by.push("lower(g.email)=?");params.push(g.email)}
 if(digits(g.phone).length===9){by.push("right(regexp_replace(g.phone,'[^0-9]','','g'),9)=?");params.push(digits(g.phone))}
 if(g.documentNumber){by.push("lower(g.document_number)=?");params.push(g.documentNumber.toLowerCase())}
 return by.length?(await findGuests(access,`(${by.join(" OR ")})`,params,1))[0]:undefined;
}

const FREES="('no_show','cancelled')";
/** Quartos já ocupados por outras reservas, para dizer quais são. */
async function conflicts(wanted:{unit_id:string,arrival:string,departure:string}[],except:string){
 if(!wanted.length)return "";
 const {results}=await database().prepare(`SELECT DISTINCT rr.unit_number,p.name FROM jsonb_to_recordset(?::jsonb) AS w(unit_id text,arrival date,departure date) JOIN reservation_rooms rr ON rr.unit_id=w.unit_id AND rr.arrival<w.departure AND rr.departure>w.arrival JOIN properties p ON p.id=rr.property_id WHERE rr.status NOT IN ${FREES} AND rr.reservation_id<>? ORDER BY p.name,rr.unit_number`).bind(JSON.stringify(wanted),except).all<{unit_number:string,name:string}>();
 if(!results.length)return "";
 const list=results.slice(0,6).map(r=>`${r.unit_number} (${r.name})`).join(", ");
 return `${results.length===1?"Este quarto já tem":"Estes quartos já têm"} uma reserva nestas datas: ${list}${results.length>6?` e mais ${results.length-6}`:""}.`;
}
const TAKEN="Um dos quartos acabou de ser reservado nestas datas. Escolhe outro quarto ou outras datas.";
const isOverlap=(e:unknown)=>e instanceof Error&&/reservation_rooms_(one_per_night|no_overlap)/.test(e.message);
const SCOPED="Esta reserva inclui alojamentos a que não tens acesso. Só a pode alterar quem tem acesso a todos.";

type Unit={id:string,number:string};
/** Cria (version 0) ou altera uma reserva com todas as suas paragens, numa só transação. A base de dados garante que nenhum quarto fica com duas reservas na mesma noite. */
export async function saveReservation(access:Access,input:ReservationInput):Promise<{ok:true,reservation:Reservation}|Fail>{
 const db=database(),isNew=input.version===0,g=input.guest,ids=[...new Set(input.stays.map(s=>s.propertyId))];
 if(!ids.every(id=>propertyAllowed(access,id)))return fail(403,SCOPE);
 const [[old],oldRooms,properties,[guest]]=(await db.batch([
  db.prepare("SELECT version,guest_id FROM reservations WHERE id=?").bind(input.id),
  db.prepare("SELECT property_id,unit_id,unit_number FROM reservation_rooms WHERE reservation_id=?").bind(input.id),
  db.prepare(`SELECT id,name,payload::jsonb->>'status' AS status,payload::jsonb->'units' AS units FROM properties WHERE id IN (${ids.map(()=>"?").join(",")})`).bind(...ids),
  db.prepare("SELECT version FROM guests WHERE id=?").bind(g.id)])).map(r=>r.results) as unknown as [{version:number,guest_id:string}[],{property_id:string,unit_id:string,unit_number:string}[],{id:string,name:string,status:string,units:Unit[]|null}[],{version:number}[]];
 if(isNew&&old)return fail(409,"Esta reserva já foi criada. Fecha esta janela e confirma no mapa.");
 if(!isNew){
  if(!old||!oldRooms.some(r=>propertyAllowed(access,r.property_id)))return fail(404,"A reserva já não existe.");
  if(!oldRooms.every(r=>propertyAllowed(access,r.property_id)))return fail(403,SCOPED);
  if(old.version!==input.version)return fail(409,CHANGED);
 }
 const rooms=[];
 for(const s of input.stays){
  const p=properties.find(x=>x.id===s.propertyId),known=new Map((p?.units||[]).map(u=>[u.id,u.number]));
  // Ao editar, aceita os quartos que já estavam na reserva, mesmo que entretanto tenham saído da ficha.
  const kept=new Map(oldRooms.filter(r=>r.property_id===s.propertyId).map(r=>[r.unit_id,r.unit_number]));
  if(!p)return fail(409,"Um dos alojamentos já não existe.");
  for(const unit_id of new Set(s.unitIds)){
   const number=(p.status!=="Inativo"?known.get(unit_id):undefined)??kept.get(unit_id);
   if(number===undefined)return fail(409,p.status==="Inativo"?`${p.name} já não está disponível para reservas.`:`Um dos quartos já não existe na ficha de ${p.name}. Escolhe outro.`);
   rooms.push({property_id:p.id,unit_id,unit_number:number,arrival:s.arrival,departure:s.departure,status:s.status});
  }
 }
 const busy=await conflicts(rooms.filter(r=>holdsRoom(r.status)),input.id);if(busy)return fail(409,busy);
 const email=access.email,statements=[];
 if(g.version===0){
  if(guest)return fail(409,"Este cliente já foi criado. Pesquisa-o pelo nome.");
  if(!input.allowDuplicate){const duplicate=await sameGuest(access,g);if(duplicate)return {...fail(409,"Já existe um cliente com estes dados."),duplicate}}
  statements.push(db.prepare(`INSERT INTO guests(id,created_by,${GUEST_COLUMNS.join(",")}) VALUES(?,?,${GUEST_COLUMNS.map(()=>"?").join(",")})`).bind(g.id,email,...guestValues(g)));
 }else{
  const allowed=guest&&(old?.guest_id===g.id||(await findGuests(access,"g.id=?",[g.id],1)).length);
  if(!allowed)return fail(404,"Este cliente já não existe. Escolhe outro.");
  if(input.saveGuest){
   if(guest.version!==g.version)return fail(409,"Os dados deste cliente foram alterados noutra janela. Volta a escolhê-lo para veres os dados atuais.");
   statements.push(db.prepare(`UPDATE guests SET ${GUEST_COLUMNS.map(c=>c+"=?").join(",")},version=version+1,updated_at=now() WHERE id=? AND version=?`).bind(...guestValues(g),g.id,g.version));
  }
 }
 const values=[g.id,input.adults,input.children,input.channel,input.totalCents,input.voucher,input.invoice,input.notes,email],stamp=new Date().toISOString();
 // Só mexe nos quartos se a linha da reserva tiver mesmo sido escrita por este pedido.
 const mine="EXISTS(SELECT 1 FROM reservations WHERE id=? AND version=? AND updated_at=?)",guardParams=[input.id,input.version+1,stamp];
 if(isNew)statements.push(db.prepare("INSERT INTO reservations(guest_id,adults,children,channel,total_cents,voucher,invoice,notes,updated_by,created_by,updated_at,id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(...values,email,stamp,input.id));
 else statements.push(
  db.prepare("UPDATE reservations SET guest_id=?,adults=?,children=?,channel=?,total_cents=?,voucher=?,invoice=?,notes=?,updated_by=?,updated_at=?,version=version+1 WHERE id=? AND version=?").bind(...values,stamp,input.id,input.version),
  db.prepare(`DELETE FROM reservation_rooms WHERE reservation_id=? AND ${mine}`).bind(input.id,...guardParams));
 statements.push(db.prepare(`INSERT INTO reservation_rooms(id,reservation_id,property_id,unit_id,unit_number,arrival,departure,status) SELECT gen_random_uuid()::text,?,w.property_id,w.unit_id,w.unit_number,w.arrival,w.departure,w.status FROM jsonb_to_recordset(?::jsonb) AS w(property_id text,unit_id text,unit_number text,arrival date,departure date,status text) WHERE ${mine}`).bind(input.id,JSON.stringify(rooms),...guardParams));
 try{const done=await db.batch(statements);if(!done[done.length-1].meta.changes)return fail(409,CHANGED)}
 catch(e){if(isOverlap(e))return fail(409,TAKEN);throw e}
 const reservation=await getReservation(access,input.id);
 return reservation?{ok:true,reservation}:fail(404,"A reserva já não existe.");
}
export const statusSchema=z.object({version:z.number().int().min(1),status:z.enum(STATUSES),
 /** Uma paragem; sem ela, muda todas as que ainda estão por confirmar ou confirmadas. */
 stay:z.object({propertyId:z.string().max(80),arrival:z.string().refine(isDay),departure:z.string().refine(isDay),status:z.enum(STATUSES)}).nullable()});
/** Muda o estado de uma paragem ou da reserva inteira. Nada é apagado, por isso também dá para voltar atrás se os quartos continuarem livres. */
export async function setStatus(access:Access,id:string,{version,status,stay}:z.infer<typeof statusSchema>):Promise<{ok:true,reservation:Reservation}|Fail>{
 const current=await getReservation(access,id);
 if(!current)return fail(404,"A reserva já não existe.");
 if(stay?!propertyAllowed(access,stay.propertyId):current.hidden>0)return fail(403,stay?SCOPE:SCOPED);
 if(current.version!==version)return fail(409,CHANGED);
 const touched=current.stays.filter(s=>stay?s.propertyId===stay.propertyId&&s.arrival===stay.arrival&&s.departure===stay.departure&&s.status===stay.status:s.status==="pending"||s.status==="confirmed");
 if(!touched.length)return fail(409,"Não há nada para alterar nesta reserva.");
 if(holdsRoom(status)){const busy=await conflicts(touched.filter(s=>!holdsRoom(s.status)).flatMap(s=>s.units.map(u=>({unit_id:u.id,arrival:s.arrival,departure:s.departure}))),id);if(busy)return fail(409,busy)}
 const db=database(),stamp=new Date().toISOString(),which=stay?{sql:"property_id=? AND arrival=? AND departure=? AND status=?",params:[stay.propertyId,stay.arrival,stay.departure,stay.status]}:{sql:"status IN ('pending','confirmed')",params:[]};
 try{const done=await db.batch([
   db.prepare("UPDATE reservations SET version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=?").bind(access.email,stamp,id,version),
   db.prepare(`UPDATE reservation_rooms SET status=? WHERE reservation_id=? AND ${which.sql} AND EXISTS(SELECT 1 FROM reservations WHERE id=? AND version=? AND updated_at=?)`).bind(status,id,...which.params,id,version+1,stamp)]);
  if(!done[1].meta.changes)return fail(409,CHANGED)}
 catch(e){if(isOverlap(e))return fail(409,TAKEN);throw e}
 const reservation=await getReservation(access,id);
 return reservation?{ok:true,reservation}:fail(404,"A reserva já não existe.");
}
