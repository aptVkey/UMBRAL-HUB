import {database} from "@/db/raw";
import {propertyAllowed,type Access} from "./access-server";
import type {OccupancyProperty} from "./occupancy";
import {guestName,type FoundGuest,type Guest,type Reservation,type ReservationInput,type SlimReservation} from "./reservation";
export const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
type Fail={ok:false,status:number,error:string,duplicate?:FoundGuest};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const SCOPE="O teu acesso está limitado a alguns alojamentos.",CHANGED="Esta reserva foi alterada noutra janela. Fecha-a e volta a abrir para veres a versão atual.";
/** Filtro de alojamentos para quem tem acesso limitado. */
const scope=(a:Access,column:string)=>a.propertyIds===null?{sql:"TRUE",params:[] as string[]}:a.propertyIds.length?{sql:`${column} IN (${a.propertyIds.map(()=>"?").join(",")})`,params:a.propertyIds}:{sql:"FALSE",params:[] as string[]};

/** Alojamentos e quartos do mapa, lidos das fichas a cada pedido: um alojamento ou quarto novo aparece sem mais nenhum passo. Só segue o necessário (sem códigos de keysafe, tarifas, etc.). */
export async function listRooms(access:Access):Promise<OccupancyProperty[]>{
 const {results}=await database().prepare("SELECT id,name,payload::jsonb->>'city' AS city,payload::jsonb->'units' AS units,payload::jsonb->'rooms' AS rooms FROM properties WHERE COALESCE(payload::jsonb->>'status','')<>'Inativo' ORDER BY lower(name)").all<{id:string,name:string,city:string|null,units:{id:string,number:string,categoryCode?:string,categoryName?:string}[]|null,rooms:{code:string,capacity:number}[]|null}>();
 return results.filter(p=>propertyAllowed(access,p.id)).map(p=>({id:p.id,name:p.name,city:p.city||"",units:(p.units||[]).map(u=>({id:u.id,number:u.number,category:u.categoryName||"",capacity:(u.categoryCode&&p.rooms?.find(r=>r.code===u.categoryCode)?.capacity)||null}))}));
}
/** Reservas ativas que tocam em [from, to), incluindo as que saem no próprio dia `from`. */
export async function listReservations(access:Access,from:string,to:string){
 const s=scope(access,"rr.property_id");
 const {results}=await database().prepare(`SELECT r.id,r.number,rr.property_id,rr.unit_id,rr.unit_number,rr.arrival,rr.departure,g.first_name,g.last_name FROM reservation_rooms rr JOIN reservations r ON r.id=rr.reservation_id JOIN guests g ON g.id=r.guest_id WHERE rr.active AND rr.arrival<? AND rr.departure>=? AND ${s.sql} ORDER BY rr.arrival,r.number`).bind(to,from,...s.params).all<{id:string,number:number,property_id:string,unit_id:string,unit_number:string,arrival:string,departure:string,first_name:string,last_name:string}>();
 return results.map((r):SlimReservation=>({id:r.id,number:r.number,propertyId:r.property_id,unitId:r.unit_id,unitNumber:r.unit_number,arrival:r.arrival,departure:r.departure,guest:guestName({firstName:r.first_name,lastName:r.last_name})}));
}
type Row={id:string,number:number,status:Reservation["status"],version:number,property_id:string,property_name:string,unit_id:string,unit_number:string,arrival:string,departure:string,adults:number,children:number,channel:string,total_cents:number|null,notes:string,created_by:string,created_name:string|null,created_at:string,updated_at:string,guest_id:string,guest_version:number}&GuestRow;
type GuestRow={first_name:string,last_name:string,email:string,phone:string,country:string};
export async function getReservation(access:Access,id:string):Promise<Reservation|null>{
 const r=await database().prepare("SELECT r.id,r.number,r.status,r.version,r.property_id,p.name AS property_name,rr.unit_id,rr.unit_number,r.arrival,r.departure,r.adults,r.children,r.channel,r.total_cents,r.notes,r.created_by,m.payload::jsonb->>'name' AS created_name,r.created_at,r.updated_at,g.id AS guest_id,g.version AS guest_version,g.first_name,g.last_name,g.email,g.phone,g.country FROM reservations r JOIN reservation_rooms rr ON rr.reservation_id=r.id JOIN guests g ON g.id=r.guest_id JOIN properties p ON p.id=r.property_id LEFT JOIN team_members m ON m.email=r.created_by WHERE r.id=?").bind(id).first<Row>();
 if(!r||!propertyAllowed(access,r.property_id))return null;
 return {id:r.id,version:r.version,number:r.number,status:r.status,propertyId:r.property_id,propertyName:r.property_name,unitId:r.unit_id,unitNumber:r.unit_number,arrival:r.arrival,departure:r.departure,adults:r.adults,children:r.children,channel:r.channel,totalCents:r.total_cents,notes:r.notes,createdBy:r.created_name||r.created_by,createdAt:r.created_at,updatedAt:r.updated_at,guest:{id:r.guest_id,version:r.guest_version,...guestFields(r)}};
}
const guestFields=(r:GuestRow)=>({firstName:r.first_name,lastName:r.last_name,email:r.email,phone:r.phone,country:r.country});

/** Quem tem acesso limitado só vê os clientes dos seus alojamentos e os que criou. */
function guestScope(access:Access){
 if(access.propertyIds===null)return {sql:"TRUE",params:[] as string[]};
 const s=scope(access,"x.property_id");
 return {sql:`(g.created_by=? OR EXISTS(SELECT 1 FROM reservations x WHERE x.guest_id=g.id AND ${s.sql}))`,params:[access.email,...s.params]};
}
async function findGuests(access:Access,where:string,params:unknown[],limit:number):Promise<FoundGuest[]>{
 const s=guestScope(access),c=scope(access,"c.property_id");
 const {results}=await database().prepare(`SELECT g.id,g.version,g.first_name,g.last_name,g.email,g.phone,g.country,(SELECT COUNT(*) FROM reservations c WHERE c.guest_id=g.id AND c.status<>'cancelled' AND ${c.sql})::int AS stays FROM guests g WHERE ${where} AND ${s.sql} ORDER BY lower(g.first_name),lower(g.last_name) LIMIT ${limit}`).bind(...c.params,...params,...s.params).all<GuestRow&{id:string,version:number,stays:number}>();
 return results.map(r=>({id:r.id,version:r.version,...guestFields(r),stays:r.stays}));
}
const HAY="translate(lower(g.first_name||' '||g.last_name||' '||g.email||' '||g.phone||' '||regexp_replace(g.phone,'[^0-9+]','','g')),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn')";
export async function searchGuests(access:Access,query:string){
 const words=query.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().split(/\s+/).filter(Boolean).slice(0,6);
 return words.length?findGuests(access,words.map(()=>`strpos(${HAY},?)>0`).join(" AND "),words,8):[];
}
const digits=(phone:string)=>phone.replace(/\D/g,"").slice(-9);
async function sameGuest(access:Access,g:Guest){
 const by:string[]=[],params:string[]=[];
 if(g.email){by.push("lower(g.email)=?");params.push(g.email)}
 if(digits(g.phone).length===9){by.push("right(regexp_replace(g.phone,'[^0-9]','','g'),9)=?");params.push(digits(g.phone))}
 return by.length?(await findGuests(access,`(${by.join(" OR ")})`,params,1))[0]:undefined;
}

type Unit={id:string,number:string};
/** Cria (version 0) ou altera uma reserva. A base de dados garante que o quarto não fica com duas reservas na mesma noite. */
export async function saveReservation(access:Access,input:ReservationInput):Promise<{ok:true,reservation:Reservation}|Fail>{
 const db=database(),isNew=input.version===0,g=input.guest;
 if(!propertyAllowed(access,input.propertyId))return fail(403,SCOPE);
 const [[old],[property],[guest]]=(await db.batch([
  db.prepare("SELECT r.version,r.status,r.property_id,r.guest_id,rr.unit_id,rr.unit_number FROM reservations r JOIN reservation_rooms rr ON rr.reservation_id=r.id WHERE r.id=?").bind(input.id),
  db.prepare("SELECT payload::jsonb->>'status' AS status,payload::jsonb->'units' AS units FROM properties WHERE id=?").bind(input.propertyId),
  db.prepare("SELECT version FROM guests WHERE id=?").bind(g.id)])).map(r=>r.results) as [{version:number,status:string,property_id:string,guest_id:string,unit_id:string,unit_number:string}[],{status:string,units:Unit[]|null}[],{version:number}[]];
 if(isNew&&old)return fail(409,"Esta reserva já foi criada. Fecha esta janela e confirma no mapa.");
 if(!isNew){
  if(!old||!propertyAllowed(access,old.property_id))return fail(404,"A reserva já não existe.");
  if(old.status==="cancelled")return fail(409,"Esta reserva está cancelada e já não pode ser alterada.");
  if(old.version!==input.version)return fail(409,CHANGED);
 }
 // Ao editar sem mudar de quarto, aceita um quarto que entretanto tenha saído da ficha.
 const kept=old?.unit_id===input.unitId&&old.property_id===input.propertyId,unit=property?.units?.find(u=>u.id===input.unitId)||(kept?{id:old.unit_id,number:old.unit_number}:undefined);
 if(!property||(property.status==="Inativo"&&!kept))return fail(409,"Este alojamento já não está disponível para reservas.");
 if(!unit)return fail(409,"Este quarto já não existe na ficha do alojamento. Escolhe outro.");
 const email=access.email,statements=[];
 if(g.version===0){
  if(guest)return fail(409,"Este cliente já foi criado. Pesquisa-o pelo nome.");
  if(!input.allowDuplicate){const duplicate=await sameGuest(access,g);if(duplicate)return {...fail(409,`Já existe um cliente com este ${duplicate.email&&duplicate.email===g.email?"email":"telefone"}.`),duplicate}}
  statements.push(db.prepare("INSERT INTO guests(id,first_name,last_name,email,phone,country,created_by) VALUES(?,?,?,?,?,?,?)").bind(g.id,g.firstName,g.lastName,g.email,g.phone,g.country,email));
 }else{
  const allowed=guest&&(old?.guest_id===g.id||(await findGuests(access,"g.id=?",[g.id],1)).length);
  if(!allowed)return fail(404,"Este cliente já não existe. Escolhe outro.");
  if(input.saveGuest){
   if(guest.version!==g.version)return fail(409,"Os dados deste cliente foram alterados noutra janela. Volta a escolhê-lo para veres os dados atuais.");
   statements.push(db.prepare("UPDATE guests SET first_name=?,last_name=?,email=?,phone=?,country=?,version=version+1,updated_at=now() WHERE id=? AND version=?").bind(g.firstName,g.lastName,g.email,g.phone,g.country,g.id,g.version));
  }
 }
 const stay=[input.propertyId,g.id,input.arrival,input.departure,input.adults,input.children,input.channel,input.totalCents,input.notes,email],stamp=new Date().toISOString();
 if(isNew)statements.push(
  db.prepare("INSERT INTO reservations(property_id,guest_id,arrival,departure,adults,children,channel,total_cents,notes,updated_by,created_by,id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(...stay,email,input.id),
  db.prepare("INSERT INTO reservation_rooms(id,reservation_id,property_id,unit_id,unit_number,arrival,departure) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),input.id,input.propertyId,unit.id,unit.number,input.arrival,input.departure));
 else statements.push(
  db.prepare("UPDATE reservations SET property_id=?,guest_id=?,arrival=?,departure=?,adults=?,children=?,channel=?,total_cents=?,notes=?,updated_by=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND status<>'cancelled'").bind(...stay,stamp,input.id,input.version),
  // Só mexe no quarto se a linha de cima tiver mesmo sido alterada por este pedido.
  db.prepare("UPDATE reservation_rooms SET property_id=?,unit_id=?,unit_number=?,arrival=?,departure=? WHERE reservation_id=? AND EXISTS(SELECT 1 FROM reservations WHERE id=? AND version=? AND updated_at=?)").bind(input.propertyId,unit.id,unit.number,input.arrival,input.departure,input.id,input.id,input.version+1,stamp));
 try{const done=await db.batch(statements);if(!done[done.length-1].meta.changes)return fail(409,CHANGED)}
 catch(e){if(e instanceof Error&&e.message.includes("reservation_rooms_no_overlap"))return fail(409,`O quarto ${unit.number} já tem uma reserva nestas datas. Escolhe outro quarto ou outras datas.`);throw e}
 const reservation=await getReservation(access,input.id);
 return reservation?{ok:true,reservation}:fail(404,"A reserva já não existe.");
}
/** Cancela sem apagar: a reserva fica guardada e o quarto volta a estar livre. */
export async function cancelReservation(access:Access,id:string,version:number):Promise<{ok:true}|Fail>{
 const current=await getReservation(access,id);
 if(!current)return fail(404,"A reserva já não existe.");
 if(current.status==="cancelled")return {ok:true};
 const db=database(),[done]=await db.batch([
  db.prepare("UPDATE reservations SET status='cancelled',version=version+1,updated_by=?,updated_at=now() WHERE id=? AND version=? AND status<>'cancelled'").bind(access.email,id,version),
  db.prepare("UPDATE reservation_rooms SET active=FALSE WHERE reservation_id=? AND EXISTS(SELECT 1 FROM reservations WHERE id=? AND status='cancelled')").bind(id,id)]);
 return done.meta.changes?{ok:true}:fail(409,CHANGED);
}
