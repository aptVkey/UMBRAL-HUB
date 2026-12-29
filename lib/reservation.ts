import {z} from "zod";
import type {OnlineCheckin} from "./messaging";
/** Datas sempre em AAAA-MM-DD, sem horas: o dia de saída não conta como noite. */
const isoDay=z.string().regex(/^\d{4}-\d{2}-\d{2}$/,"Indica a data.").refine(v=>{const d=new Date(v+"T00:00:00Z");return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v},"Data inválida.");
export const isDay=(v:unknown):v is string=>isoDay.safeParse(v).success;
export const addDays=(iso:string,n:number)=>{const d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export const nightsBetween=(a:string,b:string)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000);
/** Dia de hoje no fuso de quem está a usar o Hub. */
export const localDay=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
export const shortDay=(iso:string)=>`${Number(iso.slice(8))} ${"jan fev mar abr mai jun jul ago set out nov dez".split(" ")[Number(iso.slice(5,7))-1]}`;
export const longDay=(iso:string)=>new Date(iso+"T00:00:00Z").toLocaleDateString("pt-PT",{weekday:"short",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
export const MAX_NIGHTS=730;
export const CHANNELS=["Direto","Telefone","Email","Website","Booking.com","Expedia","Airbnb","Agência / operador","Empresa","Outro"] as const;

/** Estado de cada paragem. "Não compareceu" e "Cancelada" libertam os quartos. */
export const STATUSES=["pending","confirmed","checked_in","checked_out","no_show","cancelled"] as const;
export type Status=typeof STATUSES[number];
export const STATUS_LABEL:Record<Status,string>={pending:"Por confirmar",confirmed:"Confirmada",checked_in:"Check-in feito",checked_out:"Check-out feito",no_show:"Não compareceu",cancelled:"Cancelada"};
export const holdsRoom=(s:Status)=>s!=="no_show"&&s!=="cancelled";

export const DOCUMENTS={id:"Cartão de cidadão / identidade",passport:"Passaporte",other:"Outro documento"} as const;
const country=z.string().regex(/^([A-Z]{2})?$/,"País inválido.");
export const guestSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),
 firstName:z.string().trim().min(1,"Preenche o nome do cliente.").max(120),lastName:z.string().trim().max(120),
 email:z.string().trim().toLowerCase().max(180).refine(v=>v===""||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),"Introduz um email válido."),
 phone:z.string().trim().max(40).refine(v=>v===""||/^[+\d][\d\s().-]{5,}$/.test(v),"Introduz um telefone válido."),
 nationality:country,
 birthDate:z.string().refine(v=>v===""||(isDay(v)&&v>="1900-01-01"&&v<=localDay()),"Data de nascimento inválida."),
 birthPlace:z.string().trim().max(80),
 documentType:z.enum(["","id","passport","other"]),documentNumber:z.string().trim().max(40),documentCountry:country,
 /** País e localidade de residência. */
 country,city:z.string().trim().max(80),
});
export type Guest=z.infer<typeof guestSchema>;
export type FoundGuest=Guest&{stays:number};
export const guestName=(g:Pick<Guest,"firstName"|"lastName">)=>`${g.firstName} ${g.lastName}`.trim();
/** O que falta para o Boletim de Alojamento (SIBA), obrigatório para hóspedes estrangeiros. Local de nascimento e de residência são facultativos. */
export function sibaMissing(g:Guest):string[]{
 if(g.nationality==="PT")return [];
 return ([["apelido",g.lastName],["nacionalidade",g.nationality],["data de nascimento",g.birthDate],["tipo de documento",g.documentType],["número do documento",g.documentNumber],["país emissor do documento",g.documentCountry],["país de residência",g.country]] as const).filter(([,v])=>!v).map(([k])=>k);
}

export const staySchema=z.object({
 propertyId:z.string().min(1,"Escolhe o alojamento.").max(80),arrival:isoDay,departure:isoDay,status:z.enum(STATUSES),
 unitIds:z.array(z.string().min(1).max(80)).min(1,"Escolhe pelo menos um quarto.").max(400),
}).superRefine((v,ctx)=>{
 const n=nightsBetween(v.arrival,v.departure);
 if(n<1)ctx.addIssue({code:"custom",path:["departure"],message:"A saída tem de ser depois da entrada."});
 else if(n>MAX_NIGHTS)ctx.addIssue({code:"custom",path:["departure"],message:`No máximo ${MAX_NIGHTS} noites.`});
});
export type StayInput=z.infer<typeof staySchema>;
/** As duas estadias têm pelo menos uma noite em comum. */
export const overlaps=(a:{arrival:string,departure:string},b:{arrival:string,departure:string})=>a.arrival<b.departure&&b.arrival<a.departure;
export const reservationSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),
 /** Paragens: o mesmo grupo pode ficar em vários alojamentos, nas mesmas datas ou em datas seguidas. */
 stays:z.array(staySchema).min(1).max(40),
 adults:z.number().int().min(1,"Indica pelo menos 1 adulto.").max(2000),children:z.number().int().min(0).max(2000),
 channel:z.string().max(40).refine(v=>v===""||(CHANNELS as readonly string[]).includes(v),"Origem inválida."),
 totalCents:z.number().int("Indica o valor em euros.").min(0).max(100_000_000).nullable(),
 /** Número da reserva no canal (ex.: Booking) e número da fatura ou faturas. */
 voucher:z.string().trim().max(80),invoice:z.string().trim().max(200),
 notes:z.string().trim().max(5000),
 guest:guestSchema,
 /** O cliente já existia e os dados dele foram alterados neste formulário. */
 saveGuest:z.boolean().default(false),
 /** Quem reserva já viu o aviso de que existe um cliente com o mesmo email ou telefone. */
 allowDuplicate:z.boolean().default(false),
}).superRefine((v,ctx)=>{
 const seen=new Map<string,StayInput[]>();
 v.stays.forEach((s,i)=>{if(holdsRoom(s.status))for(const u of s.unitIds){const before=seen.get(u)||[];if(before.some(b=>overlaps(b,s)))ctx.addIssue({code:"custom",path:["stays",i,"unitIds"],message:"O mesmo quarto está escolhido duas vezes nas mesmas datas."});seen.set(u,[...before,s])}});
});
export type ReservationInput=z.infer<typeof reservationSchema>;
/** O que o mapa precisa de cada quarto reservado. Uma reserva de 20 quartos tem 20 destes; pessoas, valor e `rooms` são da reserva toda. */
export type SlimReservation={id:string,number:number,propertyId:string,unitId:string,unitNumber:string,arrival:string,departure:string,status:Status,guest:string,adults:number,children:number,channel:string,totalCents:number|null,rooms:number};
export const peopleLabel=(adults:number,children:number)=>`${adults} ${adults===1?"adulto":"adultos"}`+(children?` e ${children} ${children===1?"criança":"crianças"}`:"");
/** Filtros da tabela de reservas. Com `from` e sem `to`, é tudo a partir desse dia. */
export const listSchema=z.object({query:z.string().max(120),status:z.enum(["",...STATUSES]),from:z.union([z.literal(""),isoDay]),to:z.union([z.literal(""),isoDay]),sort:z.enum(["next","new"]),offset:z.number().int().min(0).max(1_000_000),limit:z.number().int().min(1).max(200)});
export type ListQuery=z.infer<typeof listSchema>;
/** Uma linha da tabela de reservas. */
export type ListedReservation={id:string,number:number,guest:string,channel:string,voucher:string,invoice:string,adults:number,children:number,totalCents:number|null,arrival:string,departure:string,statuses:Status[],places:{property:string,units:string[]}[]};
export type Stay={propertyId:string,propertyName:string,arrival:string,departure:string,status:Status,units:{id:string,number:string}[]};
export type Reservation=Pick<ReservationInput,"id"|"version"|"adults"|"children"|"channel"|"totalCents"|"voucher"|"invoice"|"notes"|"guest">&{number:number,stays:Stay[],/** Paragens em alojamentos que esta pessoa não pode ver. */hidden:number,/** Sem os dados de identificação do cliente (acesso de consulta). */masked:boolean,/** Check-in online preenchido pelo hóspede. */online:OnlineCheckin|null,createdBy:string,createdAt:string,updatedAt:string};
/** A noite em que os quartos levam menos pessoas do que o grupo. Nas noites sem nenhum quarto não há nada a avisar. */
export function shortNight(stays:{arrival:string,departure:string,seats:number}[],people:number){
 let worst:{day:string,seats:number}|null=null;
 for(const day of new Set(stays.map(s=>s.arrival))){const seats=stays.filter(s=>s.arrival<=day&&day<s.departure).reduce((n,s)=>n+s.seats,0);if(seats<people&&(!worst||seats<worst.seats))worst={day,seats}}
 for(const day of new Set(stays.map(s=>s.departure))){const on=stays.filter(s=>s.arrival<=day&&day<s.departure),seats=on.reduce((n,s)=>n+s.seats,0);if(on.length&&seats<people&&(!worst||seats<worst.seats))worst={day,seats}}
 return worst;
}

const CODES="AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
export const COMMON_COUNTRIES=["PT","ES","FR","GB","DE","IE","NL","BE","IT","US","BR"];
const names=new Intl.DisplayNames(["pt-PT"],{type:"region"});
export const countryName=(c:string)=>c?names.of(c)||c:"";
export const countries=()=>CODES.map(code=>({code,name:countryName(code)})).sort((a,b)=>a.name.localeCompare(b.name,"pt"));
