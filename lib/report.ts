import {addDays,isDay,nightsBetween,type Status} from "./reservation";
/** Dados e reporting das reservas.
 * A receita de cada reserva divide-se em partes iguais pelos quartos e noites que ocupa, e conta no dia de cada noite. Assim, uma estadia entre dois meses ou um grupo em vários alojamentos fica repartido certo.
 * As canceladas e as que não compareceram só entram na contagem por estado. */
export const MAX_REPORT_DAYS=3660;
export type Totals={revenueCents:number,/** Parte da receita que ainda está "Por confirmar". */pendingCents:number,nights:number,/** Noites de reservas com valor indicado, a base do ADR. */pricedNights:number,/** Quartos × noites do período. */available:number,reservations:number,/** Reservas sem valor indicado. */unpriced:number,people:number,/** Clientes que já tinham outra reserva. */returning:number,/** Noites, em média, da estadia completa. */stay:number,/** Valor médio da reserva completa. */valueCents:number};
export type Point={/** Primeiro dia do intervalo. */day:string,revenueCents:number,nights:number,available:number,/** null quando não há comparação. */previousCents:number|null};
export type ReportRow={reservations:number,people:number,nights:number,revenueCents:number,pricedNights:number};
export type Report={from:string,to:string,previous:{from:string,to:string}|null,by:"day"|"month",totals:Totals,/** null se não houver comparação ou se o ano anterior não tiver reservas. */before:Totals|null,series:Point[],
 statuses:{status:Status,reservations:number}[],channels:(ReportRow&{channel:string})[],countries:(ReportRow&{country:string})[],properties:(ReportRow&{id:string,name:string,available:number})[]};

export const PERIODS=[{id:"today",label:"Hoje"},{id:"week",label:"7 dias"},{id:"month",label:"Este mês"},{id:"year",label:"Este ano"},{id:"all",label:"Desde sempre"}] as const;
export type Period=typeof PERIODS[number]["id"];
const monthEnd=(y:number,m:number)=>new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
/** Primeiro e último dia (incluídos). "Desde sempre" fica vazio: só o servidor sabe quando foi a primeira reserva. */
export function periodRange(id:Period,today:string){
 const y=Number(today.slice(0,4)),m=Number(today.slice(5,7));
 return id==="today"?{from:today,to:today}:id==="week"?{from:addDays(today,-6),to:today}:id==="month"?{from:today.slice(0,8)+"01",to:monthEnd(y,m)}:id==="year"?{from:`${y}-01-01`,to:`${y}-12-31`}:{from:"",to:""};
}
/** O mesmo dia do ano anterior; 29 de fevereiro passa a 28. */
export function yearBefore(day:string){const d=`${Number(day.slice(0,4))-1}${day.slice(4)}`,ok:boolean=isDay(d);return ok?d:d.slice(0,8)+"28"}
/** Até dois meses vê-se por dia; acima disso, por mês. */
export const bucketOf=(from:string,to:string)=>nightsBetween(from,to)<62?"day" as const:"month" as const;
export const ratio=(a:number,b:number)=>b?a/b:0;
export const adr=(t:{revenueCents:number,pricedNights:number})=>ratio(t.revenueCents,t.pricedNights);
