import {z} from "zod";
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

export const guestSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),
 firstName:z.string().trim().min(1,"Preenche o nome do cliente.").max(120),lastName:z.string().trim().max(120),
 email:z.string().trim().toLowerCase().max(180).refine(v=>v===""||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),"Introduz um email válido."),
 phone:z.string().trim().max(40).refine(v=>v===""||/^[+\d][\d\s().-]{5,}$/.test(v),"Introduz um telefone válido."),
 country:z.string().regex(/^([A-Z]{2})?$/,"País inválido."),
});
export type Guest=z.infer<typeof guestSchema>;
export type FoundGuest=Guest&{stays:number};
export const guestName=(g:Pick<Guest,"firstName"|"lastName">)=>`${g.firstName} ${g.lastName}`.trim();
export const reservationSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),
 propertyId:z.string().min(1,"Escolhe o alojamento.").max(80),unitId:z.string().min(1,"Escolhe o quarto.").max(80),
 arrival:isoDay,departure:isoDay,
 adults:z.number().int().min(1,"Indica pelo menos 1 adulto.").max(50),children:z.number().int().min(0).max(50),
 channel:z.string().max(40).refine(v=>v===""||(CHANNELS as readonly string[]).includes(v),"Origem inválida."),
 totalCents:z.number().int("Indica o valor em euros.").min(0).max(100_000_000).nullable(),
 notes:z.string().trim().max(5000),
 guest:guestSchema,
 /** O cliente já existia e os dados dele foram alterados neste formulário. */
 saveGuest:z.boolean().default(false),
 /** Quem reserva já viu o aviso de que existe um cliente com o mesmo email ou telefone. */
 allowDuplicate:z.boolean().default(false),
}).superRefine((v,ctx)=>{
 const n=nightsBetween(v.arrival,v.departure);
 if(n<1)ctx.addIssue({code:"custom",path:["departure"],message:"A saída tem de ser depois da entrada."});
 else if(n>MAX_NIGHTS)ctx.addIssue({code:"custom",path:["departure"],message:`Uma reserva pode ter no máximo ${MAX_NIGHTS} noites.`});
});
export type ReservationInput=z.infer<typeof reservationSchema>;
/** O que o mapa precisa de cada reserva. */
export type SlimReservation={id:string,number:number,propertyId:string,unitId:string,unitNumber:string,arrival:string,departure:string,guest:string};
export type Reservation=Omit<ReservationInput,"saveGuest"|"allowDuplicate">&{number:number,status:"confirmed"|"cancelled",unitNumber:string,propertyName:string,createdBy:string,createdAt:string,updatedAt:string};

const CODES="AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
export const COMMON_COUNTRIES=["PT","ES","FR","GB","DE","IE","NL","BE","IT","US","BR"];
const names=new Intl.DisplayNames(["pt-PT"],{type:"region"});
export const countryName=(c:string)=>c?names.of(c)||c:"";
export const countries=()=>CODES.map(code=>({code,name:countryName(code)})).sort((a,b)=>a.name.localeCompare(b.name,"pt"));
