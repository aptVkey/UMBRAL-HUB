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
/** Quartos para acomodar `people`: o mínimo de lugares vazios e, em empate, o mínimo de quartos. Se não houver lugar para todos, devolve todos os livres. Quartos sem lotação na ficha ficam de fora. */
export function suggestRooms(free:OccupancyUnit[],people:number):string[]{
 if(people<1)return [];
 const byCapacity=new Map<number,OccupancyUnit[]>();
 for(const u of free)if(u.capacity)byCapacity.set(u.capacity,[...(byCapacity.get(u.capacity)||[]),u]);
 const layers=[...byCapacity].sort((a,b)=>b[0]-a[0]),seats=layers.reduce((n,[c,l])=>n+c*l.length,0);
 if(seats<=people)return layers.flatMap(([,l])=>l.map(u=>u.id));
 // best[s]: menos quartos que somam exatamente s lugares; picks[i][s]: quantos são da lotação i.
 const top=Math.min(seats,people+layers[0][0]-1),picks:number[][]=[];
 let best=Array<number>(top+1).fill(Infinity);best[0]=0;
 for(const [c,l] of layers){const next=[...best],pick=Array<number>(top+1).fill(0);
  for(let s=c;s<=top;s++)for(let k=1;k<=l.length&&k*c<=s;k++)if(best[s-k*c]+k<next[s]){next[s]=best[s-k*c]+k;pick[s]=k}
  best=next;picks.push(pick)}
 let s=people;while(best[s]===Infinity)s++;
 const out:string[]=[];
 for(let i=layers.length-1;i>=0;i--){const [c,l]=layers[i],k=picks[i][s];s-=k*c;if(!k)continue;
  // Com a mesma lotação, deixa os superiores e suites para o fim e prefere a tipologia com mais quartos livres, para o grupo ficar em quartos iguais.
  const count=(u:OccupancyUnit)=>l.filter(x=>x.category===u.category).length,extra=(u:OccupancyUnit)=>Number(/superior|su[ií]te|deluxe|premium/i.test(u.category));
  out.push(...[...l].sort((a,b)=>extra(a)-extra(b)||count(b)-count(a)||a.category.localeCompare(b.category,"pt")||a.number.localeCompare(b.number,"pt",{numeric:true})).slice(0,k).map(u=>u.id))}
 return out;
}
