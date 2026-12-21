import {z} from "zod";
import {isDay,type Status} from "./reservation";
import {KINDS,TASK_STATUSES,type Kind,type TaskStatus} from "./day";

/** Tipos de limpeza e de avaria. O primeiro de cada lista é o que se usa por omissão. */
export const CLEANING_TYPES=["checkout","stayover","deep","touchup"] as const;
export const CLEANING_LABEL:Record<typeof CLEANING_TYPES[number],string>={checkout:"Limpeza de saída",stayover:"Limpeza de estadia",deep:"Limpeza profunda",touchup:"Retoque antes da entrada"};
export const FAULT_TYPES=["other","plumbing","electrical","hvac","appliances","furniture","locks","painting","internet"] as const;
export const FAULT_LABEL:Record<typeof FAULT_TYPES[number],string>={other:"Outro",plumbing:"Canalização / água",electrical:"Eletricidade / iluminação",hvac:"Ar condicionado / aquecimento",appliances:"Eletrodomésticos",furniture:"Mobiliário",locks:"Portas e fechaduras",painting:"Paredes e pintura",internet:"Internet / TV"};
export const categoryLabel=(kind:Kind,c:string)=>kind==="cleaning"?CLEANING_LABEL[c as keyof typeof CLEANING_LABEL]||CLEANING_LABEL.checkout:FAULT_LABEL[c as keyof typeof FAULT_LABEL]||FAULT_LABEL.other;
export const PRIORITIES=["low","normal","high","urgent"] as const;
export type Priority=typeof PRIORITIES[number];
export const PRIORITY_LABEL:Record<Priority,string>={low:"Baixa",normal:"Normal",high:"Alta",urgent:"Urgente"};
/** As limpezas não ficam "à espera": ou estão por fazer, a decorrer ou feitas. */
export const statusesFor=(kind:Kind):readonly TaskStatus[]=>kind==="cleaning"?TASK_STATUSES.filter(s=>s!=="waiting"):TASK_STATUSES;
/** Pontos a verificar numa limpeza. A equipa pode acrescentar outros a cada quarto. */
export const DEFAULT_CHECKLIST=["Fazer as camas com roupa lavada","Casa de banho e loiças","Toalhas","Amenities e papel","Pó e superfícies","Aspirar e lavar o chão","Esvaziar o lixo","Cozinha / minibar","Janelas, cortinas e luzes"];
export const checkItem=z.object({label:z.string().trim().min(1).max(120),done:z.boolean()});
export type CheckItem=z.infer<typeof checkItem>;

export const opsTaskSchema=z.object({
 id:z.string().uuid(),/** 0 cria. */version:z.number().int().min(0),kind:z.enum(KINDS),propertyId:z.string().min(1,"Escolhe o alojamento.").max(80),
 /** Vazio é zona comum, só nas manutenções. */
 unitId:z.string().max(80),title:z.string().trim().max(160),notes:z.string().trim().max(4000),assignee:z.string().trim().max(80),
 day:z.string().refine(isDay,"Indica o dia."),status:z.enum(TASK_STATUSES),
 category:z.string().max(20),priority:z.enum(PRIORITIES),checklist:z.array(checkItem).max(40),resolution:z.string().trim().max(4000),
}).superRefine((v,ctx)=>{
 if(v.kind==="cleaning"&&!v.unitId)ctx.addIssue({code:"custom",path:["unitId"],message:"Escolhe o quarto."});
 if(v.kind==="cleaning"&&v.status==="waiting")ctx.addIssue({code:"custom",path:["status"],message:"Uma limpeza não fica à espera."});
 if(v.kind==="maintenance"&&!v.title)ctx.addIssue({code:"custom",path:["title"],message:"Diz o que é preciso fazer."});
 if(v.kind==="cleaning"&&v.category&&!(CLEANING_TYPES as readonly string[]).includes(v.category))ctx.addIssue({code:"custom",path:["category"],message:"Tipo de limpeza desconhecido."});
 if(v.kind==="maintenance"&&v.category&&!(FAULT_TYPES as readonly string[]).includes(v.category))ctx.addIssue({code:"custom",path:["category"],message:"Tipo de avaria desconhecido."});
});
export type OpsInput=z.infer<typeof opsTaskSchema>;
export const commentSchema=z.object({body:z.string().trim().min(1,"Escreve o comentário.").max(2000)});

export type OpsTask=OpsInput&{
 propertyName:string,unitNumber:string,unitCategory:string,
 /** Limpeza que vem de uma saída deste dia e ainda não foi guardada (version 0). */auto:boolean,
 /** O hóspede ainda não fez check-out. */waiting:boolean,
 /** Entra alguém neste quarto neste dia: pessoas da reserva que entra. */arriving:{adults:number,children:number,status:Status}|null,
 /** É de um dia anterior e continua por terminar. */late:boolean,
 startedAt:string|null,doneAt:string|null,createdAt:string|null,createdBy:string,updatedBy:string,updatedAt:string|null,
 photos:number,comments:number,/** Primeira fotografia, para a miniatura da lista. */cover:string|null,
};
/** Estado de cada quarto num dia, para o quadro do housekeeping. */
export type RoomState={propertyId:string,propertyName:string,unitId:string,unitNumber:string,unitCategory:string,
 /** occupied: fica alguém esta noite; departure: sai hoje e fica livre; turnover: sai um e entra outro; arrival: estava livre e entra alguém; vacant: livre. */
 state:"occupied"|"departure"|"turnover"|"arrival"|"vacant",
 /** Pessoas que dormem no quarto esta noite (da reserva). */people:number,
 /** Até quando fica a estadia em curso. */until:string|null,cleaning:TaskStatus|null,cleaningId:string|null};
export type Housekeeping={day:string,today:string,you:string,people:string[],properties:{id:string,name:string,units:{id:string,number:string,category:string}[]}[],tasks:OpsTask[],rooms:RoomState[]};
export type Maintenance={today:string,you:string,people:string[],properties:Housekeeping["properties"],tasks:OpsTask[]};
export type TaskPhoto={id:string,stage:"before"|"after"|"other",name:string,uploadedBy:string,uploadedAt:string};
export type LogEntry={id:string,kind:"comment"|"created"|"status"|"assignee"|"priority"|"photo",body:string,byName:string,byEmail:string,at:string};
export type TaskDetail={task:OpsTask,photos:TaskPhoto[],log:LogEntry[]};
export const PHOTO_STAGE_LABEL:Record<TaskPhoto["stage"],string>={before:"Antes",after:"Depois",other:"Geral"};

/** Ordem do housekeeping: atrasadas, entradas de hoje (por cima de tudo as que já podem ser limpas), depois por alojamento e quarto. */
export const cleaningOrder=(a:OpsTask,b:OpsTask)=>Number(a.status==="done")-Number(b.status==="done")||Number(b.status==="doing")-Number(a.status==="doing")||Number(b.late)-Number(a.late)||Number(!!b.arriving&&!b.waiting)-Number(!!a.arriving&&!a.waiting)||Number(!!b.arriving)-Number(!!a.arriving)||Number(a.waiting)-Number(b.waiting)||a.propertyName.localeCompare(b.propertyName,"pt")||a.unitNumber.localeCompare(b.unitNumber,"pt",{numeric:true});
const RANK:Record<Priority,number>={urgent:0,high:1,normal:2,low:3};
/** Ordem da manutenção: em aberto primeiro, por prioridade e pela mais antiga. */
export const maintenanceOrder=(a:OpsTask,b:OpsTask)=>Number(a.status==="done")-Number(b.status==="done")||(a.status==="done"?(b.doneAt||"").localeCompare(a.doneAt||""):RANK[a.priority]-RANK[b.priority]||a.day.localeCompare(b.day)||(a.createdAt||"").localeCompare(b.createdAt||""));
/** "há 3 dias", "hoje"... a partir de um dia AAAA-MM-DD. */
export function ago(day:string,today:string){const n=Math.round((Date.parse(today)-Date.parse(day))/864e5);return n<=0?(n===0?"hoje":`daqui a ${-n} ${n===-1?"dia":"dias"}`):n===1?"ontem":`há ${n} dias`}
export const toInput=(t:OpsTask):OpsInput=>({id:t.id,version:t.version,kind:t.kind,propertyId:t.propertyId,unitId:t.unitId,title:t.title,notes:t.notes,assignee:t.assignee,day:t.day,status:t.status,category:t.category,priority:t.priority,checklist:t.checklist,resolution:t.resolution});
