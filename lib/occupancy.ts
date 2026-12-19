export type OccupancyUnit={id:string,number:string,category:string};
export type OccupancyProperty={id:string,name:string,city:string,units:OccupancyUnit[]};
export type Month={y:number,m:number};
export const monthOf=(d:Date):Month=>({y:d.getFullYear(),m:d.getMonth()});
export const shiftMonth=({y,m}:Month,by:number):Month=>monthOf(new Date(y,m+by,1));
export const monthLabel=({y,m}:Month)=>{const n=new Date(y,m,1).toLocaleDateString("pt-PT",{month:"long"});return `${n[0].toUpperCase()}${n.slice(1)} ${y}`};
export type Day={day:number,letter:string,weekend:boolean,today:boolean};
export function monthDays({y,m}:Month,now=new Date()):Day[]{
 return Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{const w=new Date(y,m,i+1).getDay();return {day:i+1,letter:"DSTQQSS"[w],weekend:w===0||w===6,today:now.getFullYear()===y&&now.getMonth()===m&&now.getDate()===i+1}});
}
const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
/** Pelo nome ou localidade mostra o alojamento inteiro; pelo quarto ou tipologia, só os quartos encontrados. */
export function searchRooms(list:OccupancyProperty[],query:string){
 const q=fold(query.trim());if(!q)return list;
 return list.flatMap(p=>{if(fold(p.name+" "+p.city).includes(q))return [p];const units=p.units.filter(u=>fold(u.number+" "+u.category).includes(q));return units.length?[{...p,units}]:[]});
}
