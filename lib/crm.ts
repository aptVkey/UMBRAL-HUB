import {z} from "zod";
import {CHANNELS,guestSchema,isDay,type Guest,type Status} from "./reservation";
/** CRM: tipos, regras e textos partilhados entre o servidor e os ecrãs. */

/* ---------- Segmentos ---------- */
export const SEGMENTS=["active","loyal","new","winback","inactive","none"] as const;
export type Segment=typeof SEGMENTS[number];
export const SEGMENT_LABEL:Record<Segment,string>={active:"Reserva ativa",loyal:"Leal",new:"Novo",winback:"A reconquistar",inactive:"Inativo",none:"Sem estadias"};
/** Cor de cada segmento no gráfico e nas etiquetas. A cor pertence ao segmento, não à posição. */
export const SEGMENT_COLOR:Record<Segment,string>={active:"#00979f",loyal:"#2a3175",new:"#e8b04a",winback:"#e04652",inactive:"#7b6bc9",none:"#b0b3c2"};
export const SEGMENT_ACTION:Record<Segment,string>={
 active:"Prepara a chegada: completa o perfil e confirma preferências.",
 loyal:"Trata-os pelo nome: oferta exclusiva para reservarem direto.",
 new:"Pede a avaliação e convida para a segunda estadia.",
 winback:"Está na altura de voltares a falar com eles.",
 inactive:"Uma última campanha antes de os deixares de contactar.",
 none:"Contactos que ainda não ficaram connosco.",
};
const months=(max:number)=>z.number().int("Usa um número inteiro.").min(1,"Pelo menos 1 mês.").max(max,`No máximo ${max} meses.`);
export const rulesSchema=z.object({
 loyalStays:z.number().int("Usa um número inteiro.").min(2,"Um cliente leal tem pelo menos 2 estadias.").max(50),
 loyalMonths:months(120),newMonths:months(120),inactiveMonths:months(240),
 vipPercent:z.number().int("Usa um número inteiro.").min(1).max(50),
}).superRefine((v,ctx)=>{
 if(v.inactiveMonths<v.loyalMonths||v.inactiveMonths<v.newMonths)ctx.addIssue({code:"custom",path:["inactiveMonths"],message:"Um cliente só pode ficar inativo depois de deixar de ser leal ou novo."});
});
export type Rules=z.infer<typeof rulesSchema>;
export const DEFAULT_RULES:Rules={loyalStays:2,loyalMonths:18,newMonths:6,inactiveMonths:24,vipPercent:10};
/** Com menos clientes do que isto, os "10% com mais valor" não querem dizer nada. */
export const VIP_MIN=10;
const m=(n:number)=>n===1?"1 mês":n%12===0?(n===12?"1 ano":`${n/12} anos`):`${n} meses`;
/** A regra de cada segmento em palavras. São avaliadas por esta ordem: a primeira que se cumpre decide. */
export const segmentRule=(r:Rules):Record<Segment,string>=>({
 active:"Está hospedado ou tem uma reserva por vir.",
 loyal:`${r.loyalStays} ou mais estadias, a última há menos de ${m(r.loyalMonths)}.`,
 new:`${r.loyalStays===2?"Uma estadia":`Menos de ${r.loyalStays} estadias`}, há menos de ${m(r.newMonths)}.`,
 winback:`Já ficou connosco, mas não volta há algum tempo (menos de ${m(r.inactiveMonths)}).`,
 inactive:`A última estadia foi há ${m(r.inactiveMonths)} ou mais.`,
 none:"Nunca ficou connosco: é só um contacto ou cancelou.",
});

/* ---------- Qualidade dos dados ---------- */
export const FIELDS=["email","phone","lastName","nationality","birthDate","document","country"] as const;
export type ProfileField=typeof FIELDS[number];
export const FIELD_LABEL:Record<ProfileField,string>={email:"Email pessoal",phone:"Telefone",lastName:"Apelido",nationality:"Nacionalidade",birthDate:"Data de nascimento",document:"Documento",country:"País de residência"};
export const FIELD_WHY:Record<ProfileField,string>={
 email:"Para campanhas e fluxos. Os endereços temporários do Booking, Airbnb e Expedia não contam.",phone:"Para WhatsApp e contacto no dia da chegada.",lastName:"Para tratar o hóspede pelo nome e para o SIBA.",
 nationality:"Para o SIBA e para falar na língua certa.",birthDate:"Para o SIBA e para os aniversários.",document:"Tipo e número, para o SIBA e a faturação.",country:"Para saberes de onde vêm os teus clientes."};

/* ---------- Oportunidades ---------- */
export const SIGNALS=["vip","above","birthday","ota","arriving","duplicate"] as const;
export type Signal=typeof SIGNALS[number];
export const SIGNAL_INFO:Record<Signal,{label:string,help:string}>={
 vip:{label:"VIP",help:"Os clientes com maior valor total."},
 above:{label:"Valor acima da média",help:"Gastam por reserva mais do que a média."},
 birthday:{label:"Aniversário nos próximos 30 dias",help:"Uma mensagem ou uma oferta no dia certo."},
 ota:{label:"Trazer para reserva direta",help:"Só reservaram por plataformas e já temos o contacto pessoal."},
 arriving:{label:"Chegam em 7 dias com perfil incompleto",help:"Falta nacionalidade, nascimento ou documento."},
 duplicate:{label:"Possíveis duplicados",help:"Mesmo email, telefone ou documento noutra ficha."},
};
export const DIRECT_CHANNELS=["Direto","Telefone","Email","Website"] as const;
export const OTA_CHANNELS=["Booking.com","Expedia","Airbnb"] as const;

/* ---------- Filtros ---------- */
export const filterSchema=z.object({
 segments:z.array(z.enum(SEGMENTS)).max(6).default([]),propertyIds:z.array(z.string().max(80)).max(500).default([]),
 countries:z.array(z.string().regex(/^[A-Z]{2}$/)).max(60).default([]),tags:z.array(z.string().max(40)).max(30).default([]),
 channels:z.array(z.enum(CHANNELS)).max(20).default([]),
 signal:z.enum(["",...SIGNALS]).default(""),missing:z.enum(["",...FIELDS]).default(""),
 minStays:z.number().int().min(0).max(1000).default(0),minLtvCents:z.number().int().min(0).max(1e10).default(0),
 /** Última estadia há pelo menos / há menos de N meses (0: sem limite). */
 awayMonths:z.number().int().min(0).max(240).default(0),withinMonths:z.number().int().min(0).max(240).default(0),
 /** Só quem tem email pessoal e não pediu para sair das campanhas. */
 reachable:z.boolean().default(false),
});
export type Filter=z.infer<typeof filterSchema>;
export const EMPTY_FILTER:Filter=filterSchema.parse({});
export const SORTS=["recent","name","n","ltv","aov","frequency","last","profile"] as const;
export type Sort=typeof SORTS[number];
export const querySchema=z.object({query:z.string().max(120).default(""),filter:filterSchema,sort:z.enum(SORTS).default("recent"),desc:z.boolean().default(true),offset:z.number().int().min(0).max(1e6).default(0),limit:z.number().int().min(1).max(100).default(25)});
export type ClientQuery=z.infer<typeof querySchema>;
export const isFiltered=(f:Filter)=>JSON.stringify(f)!==JSON.stringify(EMPTY_FILTER);
/** Um filtro em palavras, para os segmentos guardados. */
export function describeFilter(f:Filter,name:{property:(id:string)=>string,country:(c:string)=>string}):string[]{
 const list=(l:string[])=>l.length>3?`${l.slice(0,2).join(", ")} e mais ${l.length-2}`:l.join(", "),out:string[]=[];
 if(f.segments.length)out.push(list(f.segments.map(s=>SEGMENT_LABEL[s])));
 if(f.signal)out.push(SIGNAL_INFO[f.signal].label);
 if(f.minStays)out.push(`${f.minStays} ou mais reservas`);
 if(f.minLtvCents)out.push(`Valor total desde ${(f.minLtvCents/100).toLocaleString("pt-PT")} €`);
 if(f.withinMonths)out.push(`Última estadia há menos de ${m(f.withinMonths)}`);
 if(f.awayMonths)out.push(`Sem voltar há ${m(f.awayMonths)} ou mais`);
 if(f.propertyIds.length)out.push(`Ficou em ${list(f.propertyIds.map(name.property))}`);
 if(f.countries.length)out.push(list(f.countries.map(name.country)));
 if(f.channels.length)out.push(`Reservou por ${list(f.channels)}`);
 if(f.tags.length)out.push(`Etiqueta ${list(f.tags)}`);
 if(f.missing)out.push(`Falta: ${FIELD_LABEL[f.missing].toLowerCase()}`);
 if(f.reachable)out.push("Pode receber campanhas");
 return out;
}

/* ---------- Clientes ---------- */
export type Metrics={
 /** Reservas não canceladas; `stays` são as que já começaram. */
 n:number,stays:number,/** Reservas com valor indicado: só essas entram nas contas. */priced:number,ltvCents:number,aovCents:number|null,frequency:number,
 nights:number,direct:number,/** Reservas com origem indicada. */known:number,first:string|null,last:string|null,next:string|null};
export type ClientRow=Metrics&{id:string,firstName:string,lastName:string,email:string,phone:string,nationality:string,country:string,segment:Segment,vip:boolean,above:boolean,duplicate:boolean,optout:boolean,relay:boolean,birthday:string|null,missing:ProfileField[],tags:string[],places:{id:string,name:string,n:number}[],createdAt:string};
export const profileScore=(missing:ProfileField[])=>Math.round((FIELDS.length-missing.length)/FIELDS.length*100);
export type Overview={
 clients:number,withStays:number,recent:number,ltvCents:number|null,aovCents:number|null,frequency:number|null,repeat:number|null,returning:number,direct:number|null,known:number,bookings:number,unpriced:number,
 segments:Record<Segment,{n:number,ltvCents:number}>,missing:Record<ProfileField,number>,profile:number|null,signals:Record<Signal,number>,
 countries:string[],tags:{tag:string,n:number}[],properties:{id:string,name:string}[],rules:Rules,openTasks:number,lateTasks:number,openLeads:number,canEdit:boolean,/** Pode mudar regras e segmentos: abrangem todos os alojamentos. */canManage:boolean,canCampaign:boolean};

export const NOTE_KINDS=["note","preference","call","email","whatsapp","meeting","complaint"] as const;
export type NoteKind=typeof NOTE_KINDS[number];
export const NOTE_LABEL:Record<NoteKind,string>={note:"Nota",preference:"Preferência",call:"Chamada",email:"Email",whatsapp:"WhatsApp",meeting:"Reunião",complaint:"Reclamação"};
export type Note={id:string,kind:NoteKind,body:string,by:string,at:string};
export type StayLine={reservationId:string,number:number,channel:string,adults:number,children:number,totalCents:number|null,createdAt:string,rooms:{property:string,propertyId:string,unit:string,arrival:string,departure:string,status:Status}[]};
export type MessageLine={id:string,channel:"email"|"whatsapp",subject:string,template:string,status:string,at:string};
export type Task={id:string,title:string,notes:string,due:string|null,assignee:string,assigneeName:string,guestId:string|null,leadId:string|null,about:string,doneAt:string|null,doneBy:string,version:number};
export type ClientDetail={client:ClientRow,guest:Guest,masked:boolean,vipRank:number|null,stays:StayLine[],places:{id:string,name:string,n:number,nights:number,cents:number}[],channels:{channel:string,n:number}[],notes:Note[],messages:MessageLine[],tasks:Task[],duplicates:{id:string,name:string,email:string,phone:string,n:number}[],canEdit:boolean,canMerge:boolean,canReservations:boolean};

const id=z.string().min(1).max(80),day=z.string().refine(v=>v===""||isDay(v),"Data inválida.");
export const guestSaveSchema=z.object({guest:guestSchema,allowDuplicate:z.boolean().default(false)});
export const tagSchema=z.object({guestId:id,tag:z.string().trim().min(1,"Escreve a etiqueta.").max(40),remove:z.boolean().default(false)});
export const noteSchema=z.object({id:z.string().uuid(),guestId:id.nullable().default(null),leadId:id.nullable().default(null),kind:z.enum(NOTE_KINDS),body:z.string().trim().min(1,"Escreve a nota.").max(5000)}).refine(v=>!!v.guestId!==!!v.leadId,"Dados inválidos.");
export const taskSchema=z.object({id:z.string().uuid(),version:z.number().int().min(0),title:z.string().trim().min(1,"Escreve o que é para fazer.").max(200),notes:z.string().trim().max(2000).default(""),due:day.default(""),assignee:z.string().trim().toLowerCase().max(180).default(""),guestId:id.nullable().default(null),leadId:id.nullable().default(null)});
export type TaskInput=z.infer<typeof taskSchema>;
export const mergeSchema=z.object({keepId:id,dropId:id}).refine(v=>v.keepId!==v.dropId,"Escolhe duas fichas diferentes.");
export const segmentSchema=z.object({id:z.string().uuid(),version:z.number().int().min(0),name:z.string().trim().min(1,"Dá um nome ao segmento.").max(80),filter:filterSchema});
export type SegmentInput=z.infer<typeof segmentSchema>;
export type SavedSegment=SegmentInput&{count:number};

/* ---------- Leads ---------- */
export const STAGES=["new","contacted","proposal","won","lost"] as const;
export type Stage=typeof STAGES[number];
export const STAGE_LABEL:Record<Stage,string>={new:"Novo pedido",contacted:"Em contacto",proposal:"Proposta enviada",won:"Ganho",lost:"Perdido"};
export const LEAD_SOURCES=["Site","Telefone","Email","WhatsApp","Redes sociais","Recomendação","Evento","Outro"] as const;
export const leadSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),name:z.string().trim().min(1,"Preenche o nome.").max(160),company:z.string().trim().max(160).default(""),
 email:guestSchema.shape.email,phone:guestSchema.shape.phone,stage:z.enum(STAGES),source:z.enum(["",...LEAD_SOURCES]).default(""),propertyId:z.string().max(80).default(""),
 arrival:day.default(""),departure:day.default(""),people:z.number().int("Usa um número inteiro.").min(1).max(5000).nullable().default(null),
 valueCents:z.number().int("Indica o valor em euros.").min(0).max(1e10).nullable().default(null),notes:z.string().trim().max(5000).default(""),owner:z.string().trim().toLowerCase().max(180).default(""),
 siteMessageId:z.string().max(80).nullable().default(null),
}).refine(v=>!v.arrival||!v.departure||v.departure>v.arrival,{path:["departure"],message:"A saída tem de ser depois da entrada."});
export type LeadInput=z.infer<typeof leadSchema>;
export type Lead=LeadInput&{property:string,ownerName:string,guestId:string|null,guestName:string,stageAt:string,createdAt:string,openTasks:number};
export type SiteLead={id:string,name:string,email:string,phone:string,subject:string,message:string,region:string,at:string};
export type TeamName={email:string,name:string};

/* ---------- Audiência ---------- */
export type Bucket={key:string,n:number,cents?:number};
export type Audience={
 clients:number,bookings:number,countries:{country:string,people:number,bookings:number,cents:number}[],ages:Bucket[],party:Bucket[],channels:Bucket[],length:Bucket[],lead:Bucket[],months:Bucket[],frequency:Bucket[],
 /** Mês a mês: reservas de quem vem pela primeira vez e de quem volta. */
 trend:{month:string,first:number,again:number}[],
 properties:{id:string,name:string,clients:number,returning:number,bookings:number,cents:number,priced:number}[],
 /** Clientes que chegaram por uma plataforma e voltaram; quantos passaram a reservar direto. */
 otaReturned:number,otaToDirect:number,avgAge:number|null,avgLead:number|null,avgStay:number|null};
export const AGE_LABEL:Record<string,string>={"0":"Até 24","25":"25 a 34","35":"35 a 44","45":"45 a 54","55":"55 a 64","65":"65 ou mais"};
export const PARTY_LABEL:Record<string,string>={solo:"Sozinho",couple:"Casal ou dupla",family:"Família com crianças",friends:"3 a 6 adultos",group:"Grupo (7 ou mais)"};
export const LENGTH_LABEL:Record<string,string>={"1":"1 noite","2":"2 a 3 noites","4":"4 a 6 noites","7":"7 a 13 noites","14":"14 ou mais"};
export const LEAD_LABEL:Record<string,string>={"0":"Até 2 dias","3":"3 a 7 dias","8":"8 a 30 dias","31":"1 a 3 meses","91":"Mais de 3 meses"};
