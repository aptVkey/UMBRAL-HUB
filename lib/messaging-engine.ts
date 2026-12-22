import {addDays,nightsBetween,type Status} from "./reservation";
import type {Condition,Flow,Step,Trigger} from "./messaging";

/**
 * Decide que mensagens são devidas e quando. Não lê nem escreve nada: recebe os dados e devolve a lista,
 * para o envio e a pré-visualização dos «próximos envios» usarem exatamente as mesmas regras.
 */
export type StayRoom={unitId:string,unitNumber:string,arrival:string,departure:string,status:Status};
export type Booking={id:string,createdAt:string,status:Status,/** Desde quando está neste estado. */since:string,confirmedAt:string|null,checkinAt:string|null,hasEmail:boolean,
 places:{propertyId:string,/** Horas de check-in e check-out (HH:MM). */inAt:string,outAt:string,rooms:StayRoom[]}[]};
export type Cleaning={id:string,unitId:string,day:string,doneAt:string|null};
export type Due={key:string,flowId:string,branchId:string,stepId:string,templateId:string,reservationId:string,propertyId:string,at:number};

const HOUR=3600_000,DAY=24*HOUR;
/** Instante em que são `time` em Lisboa no dia `day`, com a hora de verão certa. */
export function lisbonTime(day:string,time:string){
 const guess=Date.parse(`${day}T${time}:00Z`);
 const shown=(t:number)=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(t).map(x=>[x.type,x.value]));return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)};
 return guess-(shown(guess)-guess);
}
export const lisbonDate=(t:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(t);
/** O estado da reserva inteira, a partir do estado de cada quarto. */
export function overall(list:Status[]):Status{
 const live=list.filter(s=>s!=="cancelled"&&s!=="no_show");
 if(!live.length)return list.includes("no_show")?"no_show":"cancelled";
 if(live.includes("checked_in"))return "checked_in";
 if(live.every(s=>s==="checked_out"))return "checked_out";
 return live.includes("confirmed")||live.includes("checked_out")?"confirmed":"pending";
}
export const conditionMet=(c:Condition,b:Pick<Booking,"checkinAt"|"hasEmail">)=>c==="checkin_missing"?!b.checkinAt:c==="checkin_done"?!!b.checkinAt:c==="no_email"?!b.hasEmail:true;
type Place=Booking["places"][number]&{arrival:string,departure:string};
/** Quartos que contam em cada alojamento da reserva, com a primeira entrada e a última saída. */
function livePlaces(b:Booking):Place[]{
 return b.places.flatMap(p=>{const rooms=p.rooms.filter(r=>r.status!=="cancelled"&&r.status!=="no_show");if(!rooms.length)return [];
  return [{...p,rooms,arrival:rooms.reduce((m,r)=>r.arrival<m?r.arrival:m,rooms[0].arrival),departure:rooms.reduce((m,r)=>r.departure>m?r.departure:m,rooms[0].departure)}]}).sort((a,b)=>a.arrival.localeCompare(b.arrival));
}
/** Momento de um gatilho «antes/depois», ou null quando não faz sentido nesta estadia. */
function timeOf(t:Trigger,p:Place):number|null{
 const base=t.anchor==="arrival"?p.arrival:p.departure,sign=t.when==="after"?1:-1;
 const at=t.unit==="hours"?lisbonTime(base,t.anchor==="arrival"?p.inAt:p.outAt)+sign*t.amount*HOUR:lisbonTime(addDays(base,t.when==="same"?0:sign*t.amount),t.at);
 const day=lisbonDate(at);
 // Perguntar como está a correr no próprio dia da saída, ou anunciar o check-out no dia da chegada, só confundia.
 if(t.anchor==="arrival"&&t.when==="after"&&t.unit==="days"&&t.amount>0&&day>=p.departure)return null;
 if(t.anchor==="departure"&&t.when==="before"&&t.unit==="days"&&t.amount>0&&(day<=p.arrival||nightsBetween(p.arrival,p.departure)<2))return null;
 return at;
}
type Hit={at:number,occurrence:string,propertyId:string,/** Depois deste dia a mensagem já não interessa. */until:string,late:boolean};
function hits(t:Trigger,b:Booking,places:Place[],cleanings:Map<string,Cleaning[]>):Hit[]{
 if(t.type==="status"){
  if(b.status!==t.status)return [];
  const first=places[0]||b.places[0];if(!first)return [];
  return [{at:Date.parse(b.since),occurrence:`${t.status}:${b.since}`,propertyId:first.propertyId,until:"9999-12-31",late:false}];
 }
 // Uma reserva cancelada, por confirmar ou em que ninguém apareceu não recebe mais nada.
 if(!places.length||b.status==="pending")return [];
 const end=places.reduce((m,p)=>p.departure>m?p.departure:m,places[0].departure);
 if(t.type==="created")return b.confirmedAt?[{at:Date.parse(b.confirmedAt),occurrence:"",propertyId:places[0].propertyId,until:end,late:false}]:[];
 if(t.type==="checkin_online")return b.checkinAt?[{at:Date.parse(b.checkinAt),occurrence:"",propertyId:places[0].propertyId,until:end,late:false}]:[];
 return places.flatMap((p):Hit[]=>{
  if(t.type==="time"){const at=timeOf(t,p);if(at===null)return [];
   return [{at,occurrence:`${p.propertyId}:${t.anchor==="arrival"?p.arrival:p.departure}`,propertyId:p.propertyId,until:t.anchor==="arrival"&&t.when!=="after"?addDays(p.departure,-1):"9999-12-31",late:t.anchor==="arrival"&&t.when!=="after"}]}
  if(t.type==="cleaning_done")return p.rooms.flatMap(r=>(cleanings.get(r.unitId)||[]).filter(c=>c.doneAt&&r.arrival<=c.day&&c.day<r.departure).map(c=>({at:Date.parse(c.doneAt!),occurrence:c.id,propertyId:p.propertyId,until:p.departure,late:false})));
  // Quarto pronto: todos os quartos que entram nesse dia, sem nenhuma limpeza por acabar.
  const rooms=p.rooms.filter(r=>r.arrival===p.arrival);let last=0;
  for(const r of rooms){const list=(cleanings.get(r.unitId)||[]).filter(c=>c.day<=p.arrival);if(list.some(c=>!c.doneAt))return [];const done=list.filter(c=>c.day===p.arrival).map(c=>Date.parse(c.doneAt!));if(!done.length)return [];last=Math.max(last,...done)}
  return [{at:last,occurrence:`${p.propertyId}:${p.arrival}`,propertyId:p.propertyId,until:p.departure,late:false}];
 });
}
const wait=(s:Step)=>s.delay*(s.delayUnit==="days"?DAY:HOUR);
/**
 * Mensagens devidas em ]from, to]. Nada anterior à ativação do fluxo.
 * `codes`: modelos com códigos de acesso. Numa reserva feita em cima da hora, essas mensagens seguem logo; as outras que já passaram ficam de fora.
 */
export function dueMessages(o:{flows:Flow[],bookings:Booking[],cleanings:Cleaning[],codes:Set<string>,from:number,to:number}):Due[]{
 const byUnit=new Map<string,Cleaning[]>();for(const c of o.cleanings)byUnit.set(c.unitId,[...(byUnit.get(c.unitId)||[]),c]);
 const out:Due[]=[];
 for(const f of o.flows){
  if(!f.active||!f.activatedAt)continue;
  const from=Math.max(o.from,Date.parse(f.activatedAt)-1),only=new Set(f.propertyIds);
  for(const b of o.bookings){
   const scoped=only.size?{...b,places:b.places.filter(p=>only.has(p.propertyId))}:b;if(!scoped.places.length)continue;
   const places=livePlaces(scoped),created=Date.parse(b.confirmedAt||b.createdAt);
   for(const br of f.branches)for(const h of hits(br.trigger,scoped,places,byUnit)){
    let at=h.at;
    for(const s of br.steps){
     at+=wait(s);if(!s.active)continue;
     let when=at;
     if(h.late&&at<created){if(!o.codes.has(s.templateId))continue;when=created}
     if(when<=from||when>o.to||lisbonDate(when)>h.until||!conditionMet(s.condition,b))continue;
     out.push({key:`f|${f.id}|${s.id}|${b.id}|${h.occurrence}`,flowId:f.id,branchId:br.id,stepId:s.id,templateId:s.templateId,reservationId:b.id,propertyId:h.propertyId,at:when});
    }
   }
  }
 }
 return out.sort((a,b)=>a.at-b.at);
}
