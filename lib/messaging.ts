import {z} from "zod";
import {filterSchema as crmFilterSchema} from "./crm";
import {isDay,STATUSES,STATUS_LABEL,type Status} from "./reservation";
import {siteText,type SiteText} from "./site";

/** Mensagens aos hóspedes (Email marketing): tipos e regras partilhados pelo ecrã e pelo servidor. */
export const CHANNELS_MSG=["email","whatsapp"] as const;
export type Channel=typeof CHANNELS_MSG[number];
export const CHANNEL_LABEL:Record<Channel,string>={email:"Email",whatsapp:"WhatsApp"};
export const MSG_LANGS=["pt","en","es","fr"] as const;
export type MsgLang=typeof MSG_LANGS[number];

/* ---------- Gatilhos ---------- */
export const TRIGGERS=["created","status","time","checkin_online","cleaning_done","room_ready"] as const;
export type TriggerType=typeof TRIGGERS[number];
export const TRIGGER_INFO:Record<TriggerType,{label:string,help:string}>={
 created:{label:"Reserva criada",help:"Assim que a reserva entra no Hub. Se estiver por confirmar, espera pela confirmação."},
 status:{label:"Estado da reserva muda",help:"Quando a reserva passa para o estado que escolheres."},
 time:{label:"Antes ou depois do check-in ou check-out",help:"Uns dias ou umas horas antes ou depois da chegada ou da saída."},
 checkin_online:{label:"Check-in online feito",help:"Quando o hóspede acaba de preencher o check-in online."},
 cleaning_done:{label:"Limpeza concluída",help:"Quando o housekeeping conclui a limpeza do quarto onde o hóspede está ou vai entrar nesse dia."},
 room_ready:{label:"Quarto limpo no dia do check-in",help:"No dia da chegada, quando todos os quartos da reserva nesse alojamento ficam limpos."},
};
const hour=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/,"Indica a hora.");
export const triggerSchema=z.object({
 type:z.enum(TRIGGERS),
 status:z.enum(STATUSES).default("confirmed"),
 anchor:z.enum(["arrival","departure"]).default("arrival"),
 when:z.enum(["before","same","after"]).default("before"),
 amount:z.number().int().min(0).max(90,"No máximo 90.").default(1),
 unit:z.enum(["days","hours"]).default("days"),
 /** Hora de envio, quando conta em dias. */
 at:hour.default("10:00"),
});
export type Trigger=z.infer<typeof triggerSchema>;
export const CONDITIONS=["always","checkin_missing","checkin_done","no_email"] as const;
export type Condition=typeof CONDITIONS[number];
export const CONDITION_LABEL:Record<Condition,string>={always:"Sempre",checkin_missing:"Só se o check-in online estiver por fazer",checkin_done:"Só se o check-in online já estiver feito",no_email:"Só se o hóspede não tiver email"};
export const stepSchema=z.object({
 id:z.string().min(1).max(80),templateId:z.string().min(1,"Escolhe o modelo.").max(80),active:z.boolean().default(true),
 /** Espera a partir do gatilho (primeira mensagem) ou da mensagem anterior. */
 delay:z.number().int().min(0).max(90,"No máximo 90.").default(0),delayUnit:z.enum(["hours","days"]).default("hours"),
 condition:z.enum(CONDITIONS).default("always"),
});
export type Step=z.infer<typeof stepSchema>;
export const branchSchema=z.object({id:z.string().min(1).max(80),trigger:triggerSchema,steps:z.array(stepSchema).max(10,"No máximo 10 mensagens por gatilho.")});
export type Branch=z.infer<typeof branchSchema>;
export const flowSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),name:z.string().trim().min(1,"Dá um nome ao fluxo.").max(80),description:z.string().trim().max(300),
 propertyIds:z.array(z.string().max(80)).max(500),branches:z.array(branchSchema).max(30,"No máximo 30 gatilhos por fluxo."),
}).superRefine((v,ctx)=>{const ids=v.branches.flatMap(b=>[b.id,...b.steps.map(s=>s.id)]);if(new Set(ids).size!==ids.length)ctx.addIssue({code:"custom",message:"Existem elementos repetidos no fluxo."})});
export type FlowInput=z.infer<typeof flowSchema>;
export type Flow=FlowInput&{active:boolean,activatedAt:string|null,sent:Record<string,number>};
export const newTrigger=(type:TriggerType):Trigger=>triggerSchema.parse({type});
const n=(v:number,one:string,many:string)=>`${v} ${v===1?one:many}`;
export function triggerText(t:Trigger){
 if(t.type==="status")return `Reserva passa a «${STATUS_LABEL[t.status as Status]}»`;
 if(t.type==="created")return "Ao criar a reserva";
 if(t.type!=="time")return TRIGGER_INFO[t.type].label;
 const what=t.anchor==="arrival"?"check-in":"check-out";
 if(t.unit==="hours")return t.amount?`${n(t.amount,"hora","horas")} ${t.when==="after"?"depois":"antes"} do ${what}`:`À hora do ${what}`;
 return t.when==="same"||!t.amount?`No dia do ${what}, às ${t.at}`:`${n(t.amount,"dia","dias")} ${t.when==="after"?"depois":"antes"} do ${what}, às ${t.at}`;
}
export const delayText=(s:Pick<Step,"delay"|"delayUnit">,first:boolean)=>!s.delay?(first?"Logo no momento do gatilho":"Ao mesmo tempo que a anterior"):`${s.delayUnit==="days"?n(s.delay,"dia","dias"):n(s.delay,"hora","horas")} depois ${first?"do gatilho":"da anterior"}`;
/** Ordem na jornada do hóspede: reserva, antes da chegada, chegada, estadia, saída. */
export function journeyOrder(t:Trigger){
 if(t.type==="created")return -1e6;if(t.type==="status")return -9e5;if(t.type==="checkin_online")return -8e5;
 if(t.type==="room_ready")return -0.5;if(t.type==="cleaning_done")return 1;
 /** Horas em relação às 15h do check-in ou às 11h do check-out, para as colunas saírem pela ordem em que as mensagens seguem. */
 const hours=t.unit==="hours"?t.amount:t.when==="same"?0:t.amount*24,clock=t.unit==="days"?Number(t.at.slice(0,2))+Number(t.at.slice(3))/60-(t.anchor==="arrival"?15:11):0;
 return (t.anchor==="departure"?5000:0)+(t.when==="after"?hours:-hours)+clock;
}

/* ---------- Modelos ---------- */
export const BUTTONS=["none","checkin","guide","review","maps","url"] as const;
export type ButtonKind=typeof BUTTONS[number];
export const BUTTON_LABEL:Record<ButtonKind,string>={none:"Sem botão",checkin:"Fazer check-in online",guide:"Livro de informações do alojamento",review:"Deixar uma avaliação",maps:"Ver no mapa",url:"Outro endereço"};
export const contentSchema=z.object({
 subject:siteText(160),title:siteText(160),body:siteText(5000),buttonLabel:siteText(60),
 button:z.enum(BUTTONS).default("none"),buttonUrl:z.string().trim().max(500).refine(v=>v===""||/^https:\/\/\S+$/.test(v),"O endereço tem de começar por https://").default(""),
 /** Quadro com alojamento, datas e quartos. */
 summary:z.boolean().default(false),
 /** Quadro com os códigos de acesso. */
 codes:z.boolean().default(false),
});
export type Content=z.infer<typeof contentSchema>;
export const templateSchema=z.object({id:z.string().uuid(),version:z.number().int().min(0),name:z.string().trim().min(1,"Dá um nome ao modelo.").max(100),channel:z.enum(CHANNELS_MSG),content:contentSchema}).superRefine((v,ctx)=>{
 const bad=(path:string,message:string)=>ctx.addIssue({code:"custom",path:[path],message});
 if(!v.content.body.pt.trim())bad("body","Escreve o texto da mensagem em português.");
 if(v.channel==="email"&&!v.content.subject.pt.trim())bad("subject","Escreve o assunto do email em português.");
 if(v.content.button==="url"&&!v.content.buttonUrl)bad("buttonUrl","Indica o endereço do botão.");
 const known=new Set<string>(VARIABLES.map(x=>x.key));
 for(const t of [v.content.subject,v.content.title,v.content.body])for(const l of MSG_LANGS)for(const m of t[l].matchAll(/\{([a-z_]+)\}/g))if(!known.has(m[1])){bad("body",`O campo {${m[1]}} não existe. Escolhe um da lista.`);return}
});
export type TemplateInput=z.infer<typeof templateSchema>;
export type Template=TemplateInput&{updatedAt:string,/** Em quantas mensagens de fluxos é usado. */used:number};
/** Campos que se escrevem no texto como {nome}. `booking` só existem em mensagens de uma reserva. */
export const VARIABLES=[
 {key:"nome",label:"Primeiro nome",booking:false},{key:"apelido",label:"Apelido",booking:false},
 {key:"alojamento",label:"Alojamento",booking:true},{key:"localidade",label:"Localidade",booking:true},{key:"morada",label:"Morada",booking:true},
 {key:"checkin",label:"Dia de entrada",booking:true},{key:"hora_checkin",label:"Hora de check-in",booking:true},{key:"checkout",label:"Dia de saída",booking:true},{key:"hora_checkout",label:"Hora de check-out",booking:true},
 {key:"noites",label:"Noites",booking:true},{key:"pessoas",label:"Pessoas",booking:true},{key:"quartos",label:"Quartos",booking:true},{key:"reserva",label:"N.º da reserva",booking:true},
 {key:"telefone",label:"Telefone do alojamento",booking:true},{key:"email",label:"Email do alojamento",booking:true},
 {key:"codigos",label:"Códigos de acesso",booking:true},{key:"link_checkin",label:"Link do check-in online",booking:true},{key:"link_guia",label:"Link do livro de informações",booking:true},{key:"link_avaliacao",label:"Link para avaliar",booking:true},{key:"link_mapa",label:"Link do mapa",booking:true},
] as const;
export type VarKey=typeof VARIABLES[number]["key"];
const usesVar=(c:Content,k:string)=>MSG_LANGS.some(l=>[c.subject,c.title,c.body].some(t=>t[l].includes(`{${k}}`)));
export const showsCodes=(c:Content)=>c.codes||usesVar(c,"codigos");
export const needsCheckinLink=(c:Content)=>c.button==="checkin"||usesVar(c,"link_checkin");
/** Um modelo que fala da reserva não serve para enviar a uma lista. */
export const needsBooking=(c:Content)=>c.summary||showsCodes(c)||!["none","url"].includes(c.button)||VARIABLES.some(v=>v.booking&&usesVar(c,v.key));
const blank=():SiteText=>({pt:"",en:"",es:"",fr:""});
export const emptyContent=():Content=>({subject:blank(),title:blank(),body:blank(),buttonLabel:blank(),button:"none",buttonUrl:"",summary:false,codes:false});

/* ---------- Listas ---------- */
export const LIST_WHEN=["any","upcoming","inhouse","past"] as const;
export const LIST_WHEN_LABEL:Record<typeof LIST_WHEN[number],string>={any:"Todos os clientes",upcoming:"Com chegada marcada",inhouse:"Hospedados agora",past:"Já ficaram connosco"};
const email=z.string().trim().toLowerCase().max(180).regex(/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/);
export const listFilterSchema=z.object({
 /** Desligado: a lista só tem os contactos acrescentados à mão. */
 guests:z.boolean().default(true),
 when:z.enum(LIST_WHEN).default("any"),propertyIds:z.array(z.string().max(80)).max(500).default([]),langs:z.array(z.enum(MSG_LANGS)).max(4).default([]),
 channels:z.array(z.string().max(40)).max(20).default([]),minStays:z.number().int().min(1).max(100).default(1),
 /** Saída nos últimos N meses (0: sem limite). */
 months:z.number().int().min(0).max(120).default(0),
 /** Segmento do CRM que a lista segue. É avaliado de novo em cada envio. */
 crm:crmFilterSchema.nullable().default(null),
});
export type ListFilter=z.infer<typeof listFilterSchema>;
export const listSchemaMsg=z.object({id:z.string().uuid(),version:z.number().int().min(0),name:z.string().trim().min(1,"Dá um nome à lista.").max(100),filter:listFilterSchema,contacts:z.array(z.object({name:z.string().trim().max(120),email})).max(5000,"No máximo 5000 contactos.")});
export type ListInput=z.infer<typeof listSchemaMsg>;
export type SavedList=ListInput&{count:number,updatedAt:string};
export type Person={name:string,email:string,lang:MsgLang};
/** Um contacto por linha: "email", "Nome, email" ou "Nome <email>". */
export function parseContacts(text:string){
 const contacts:{name:string,email:string}[]=[],bad:string[]=[],seen=new Set<string>();
 for(const raw of text.split(/\n/)){const line=raw.trim();if(!line)continue;
  const m=line.match(/[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+/),ok=m&&email.safeParse(m[0]);if(!m||!ok||!ok.success){bad.push(line);continue}
  if(seen.has(ok.data))continue;seen.add(ok.data);contacts.push({email:ok.data,name:line.replace(m[0],"").replace(/[<>;,"\t]+/g," ").replace(/\s+/g," ").trim().slice(0,120)})}
 return {contacts,bad};
}

/* ---------- Histórico ---------- */
export const SEND_STATUSES=["pending","sending","sent","manual","skipped","error"] as const;
export type SendStatus=typeof SEND_STATUSES[number];
export const SEND_LABEL:Record<SendStatus,string>={pending:"Na fila",sending:"A enviar",sent:"Enviada",manual:"Por enviar",skipped:"Não enviada",error:"Com erro"};
export type Sent={id:string,channel:Channel,status:SendStatus,name:string,recipient:string,subject:string,body:string,template:string,flow:string,list:string,property:string,reservationId:string|null,reservation:number|null,error:string,sentBy:string,at:string};
export type Upcoming={key:string,at:string,channel:Channel,template:string,flow:string,guest:string,reservation:number,property:string,problem:string};
export const historySchema=z.object({status:z.enum(["",...SEND_STATUSES]),channel:z.enum(["",...CHANNELS_MSG]),query:z.string().max(120),offset:z.number().int().min(0).max(1_000_000)});

/* ---------- Check-in online ---------- */
const country=z.string().regex(/^[A-Z]{2}$/,"Escolhe o país.");
export const checkinPerson=z.object({
 firstName:z.string().trim().min(1).max(120),lastName:z.string().trim().min(1).max(120),nationality:country,
 birthDate:z.string().refine(v=>v===""||(isDay(v)&&v>="1900-01-01"&&v<=new Date().toISOString().slice(0,10))),
 documentType:z.enum(["","id","passport","other"]),documentNumber:z.string().trim().max(40),documentCountry:z.union([z.literal(""),country]),country:z.union([z.literal(""),country]),
}).superRefine((v,ctx)=>{
 // O SIBA pede estes dados a todos os hóspedes estrangeiros.
 if(v.nationality!=="PT")for(const k of ["birthDate","documentType","documentNumber","documentCountry","country"] as const)if(!v[k])ctx.addIssue({code:"custom",path:[k],message:"required"});
});
export type CheckinPerson=z.infer<typeof checkinPerson>;
export const checkinSchema=z.object({token:z.string().regex(/^[a-f0-9]{48}$/),arrivalTime:z.union([z.literal(""),hour]),notes:z.string().trim().max(1000),guests:z.array(checkinPerson).min(1).max(60)});
export type OnlineCheckin={completedAt:string,arrivalTime:string,notes:string,guests:CheckinPerson[]};

/* ---------- Língua e telefone ---------- */
const LANG_OF:Record<string,MsgLang>={};
for(const [l,codes] of Object.entries({pt:"PT BR AO MZ CV GW ST TL",es:"ES MX AR CL CO PE VE UY PY BO EC CR PA GT HN NI SV DO CU PR",fr:"FR BE LU MC SN CI MA DZ TN"}))for(const c of codes.split(" "))LANG_OF[c]=l as MsgLang;
/** Língua das mensagens pela nacionalidade ou país. Sem nenhum dos dois, pelo indicativo do telefone; em último caso, inglês. */
export function guestLang(g:{nationality:string,country:string,phone:string}):MsgLang{
 const c=g.nationality||g.country;if(c)return LANG_OF[c]||"en";
 const p=waPhone(g.phone);return p.startsWith("351")||p.startsWith("55")?"pt":p.startsWith("34")?"es":p.startsWith("33")?"fr":"en";
}
/** Número no formato do WhatsApp (só algarismos, com indicativo). Nove algarismos começados por 9 são portugueses. */
export function waPhone(phone:string){
 const raw=phone.trim(),d=raw.replace(/\D/g,"");
 if(raw.startsWith("+"))return d;if(d.startsWith("00"))return d.slice(2);
 return /^9\d{8}$/.test(d)?"351"+d:d.length>=11?d:"";
}
/** Endereços temporários das plataformas de reservas: servem para a reserva, mas não podem receber campanhas. */
export const isRelay=(mail:string)=>/@(.+\.)?(guest\.booking\.com|expediapartnercentral\.com|guest\.airbnb\.com|reply\.airbnb\.com|guest\.trip\.com)$/i.test(mail);
