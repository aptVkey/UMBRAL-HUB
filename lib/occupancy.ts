import {holdsRoom,localDay,type SlimReservation} from "./reservation";
export type OccupancyUnit={id:string,number:string,category:string,/** Pessoas que a tipologia leva, quando a ficha o diz. */capacity:number|null};
export type OccupancyProperty={id:string,name:string,city:string,units:OccupancyUnit[]};
export type Month={y:number,m:number};
export const monthOf=(d:Date):Month=>({y:d.getFullYear(),m:d.getMonth()});
export const shiftMonth=({y,m}:Month,by:number):Month=>monthOf(new Date(y,m+by,1));
export const monthLabel=({y,m}:Month)=>{const n=new Date(y,m,1).toLocaleDateString("pt-PT",{month:"long"});return `${n[0].toUpperCase()}${n.slice(1)} ${y}`};
export type Day={iso:string,day:number,letter:string,weekend:boolean,today:boolean};
export function monthDays({y,m}:Month,now=new Date()):Day[]{
 return Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{const w=new Date(y,m,i+1).getDay();return {iso:localDay(new Date(y,m,i+1)),day:i+1,letter:"DSTQQSS"[w],weekend:w===0||w===6,today:now.getFullYear()===y&&now.getMonth()===m&&now.getDate()===i+1}});
}
const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
/** Pelo nome ou localidade mostra o alojamento inteiro; pelo quarto ou tipologia, só os quartos encontrados. */
export function searchRooms(list:OccupancyProperty[],query:string){
 const q=fold(query.trim());if(!q)return list;
 return list.flatMap(p=>{if(fold(p.name+" "+p.city).includes(q))return [p];const units=p.units.filter(u=>fold(u.number+" "+u.category).includes(q));return units.length?[{...p,units}]:[]});
}
/** Reservas de cada quarto, por alojamento. Só as que ocupam mesmo o quarto. */
export type Booked=Map<string,Map<string,SlimReservation[]>>;
export function byRoom(list:SlimReservation[]):Booked{
 const out:Booked=new Map();
 for(const r of list){if(!holdsRoom(r.status))continue;const p=out.get(r.propertyId)||new Map<string,SlimReservation[]>();p.set(r.unitId,[...(p.get(r.unitId)||[]),r]);out.set(r.propertyId,p)}
 return out;
}
/** O que acontece num quarto num dia: quem lá dorme nessa noite e quem sai nessa manhã. */
export const dayOf=(list:SlimReservation[]|undefined,iso:string)=>({stay:list?.find(r=>r.arrival<=iso&&iso<r.departure),out:list?.find(r=>r.departure===iso)});
