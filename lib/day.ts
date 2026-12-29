import {z} from "zod";
import {isDay,type Status} from "./reservation";
export const KINDS=["cleaning","maintenance"] as const;
export type Kind=typeof KINDS[number];
export const KIND_LABEL:Record<Kind,string>={cleaning:"Limpeza",maintenance:"Manutenção"};
export const TASK_STATUSES=["todo","doing","waiting","done"] as const;
export type TaskStatus=typeof TASK_STATUSES[number];
export const TASK_STATUS_LABEL:Record<Kind,Record<TaskStatus,string>>={cleaning:{todo:"Por limpar",doing:"Em limpeza",waiting:"Em pausa",done:"Limpo"},maintenance:{todo:"Por fazer",doing:"Em curso",waiting:"À espera",done:"Resolvida"}};
export const taskSchema=z.object({
 id:z.string().uuid(),/** 0 cria. */version:z.number().int().min(0),kind:z.enum(KINDS),propertyId:z.string().min(1,"Escolhe o alojamento.").max(80),
 /** Vazio é zona comum, só nas manutenções. */
 unitId:z.string().max(80),title:z.string().trim().max(160),notes:z.string().trim().max(2000),assignee:z.string().trim().max(80),
 day:z.string().refine(isDay,"Indica o dia."),status:z.enum(TASK_STATUSES),
}).superRefine((v,ctx)=>{
 if(v.kind==="cleaning"&&!v.unitId)ctx.addIssue({code:"custom",path:["unitId"],message:"Escolhe o quarto."});
 if(v.kind==="maintenance"&&!v.title)ctx.addIssue({code:"custom",path:["title"],message:"Diz o que é preciso fazer."});
});
export type TaskInput=z.infer<typeof taskSchema>;
export type Task=TaskInput&{propertyName:string,unitNumber:string,/** Vem de uma saída deste dia; não se apaga. */auto:boolean,/** O hóspede ainda não fez check-out. */waiting:boolean,/** Entra outro hóspede neste dia. */next:boolean,/** É de um dia anterior e continua por terminar. */late:boolean};
export type StayRow={reservationId:string,propertyId:string,propertyName:string,unitId:string,unitNumber:string,arrival:string,departure:string,status:Status};
type Moves={reservations:number,rooms:number,/** Reservas que ainda não entraram ou saíram. */pending:number};
export type Counts={open:number,doing:number,done:number,late:number};
export type Arrival={id:string,number:number,guest:string,arrival:string,status:Status,places:{property:string,units:string[]}[]};
/** Máximo de próximas chegadas que o dashboard lê. */
export const NEXT_MAX=301;
export type DayOverview={day:string,occupied:number,total:number,arrivals:Moves,departures:Moves,cleaning:Counts,maintenance:Counts,next:Arrival[],tasks:Task[],/** Nomes já usados, para sugerir. */people:string[]};
export type StoredTask=TaskInput&{propertyName:string,unitNumber:string};

const moves=(rows:StayRow[],waiting:(s:Status)=>boolean):Moves=>({reservations:new Set(rows.map(r=>r.reservationId)).size,rooms:rows.length,pending:new Set(rows.filter(r=>waiting(r.status)).map(r=>r.reservationId)).size});
export const count=(tasks:Task[],kind:Kind):Counts=>{const l=tasks.filter(t=>t.kind===kind);return {open:l.filter(t=>t.status!=="done").length,doing:l.filter(t=>t.status==="doing").length,done:l.filter(t=>t.status==="done").length,late:l.filter(t=>t.late&&t.status!=="done").length}};
/** Primeiro o que é mais urgente: em atraso, quartos onde entra alguém hoje e já livres; o que está terminado vai para o fim. */
export const byUrgency=(a:Task,b:Task)=>Number(a.status==="done")-Number(b.status==="done")||Number(b.late)-Number(a.late)||Number(b.next)-Number(a.next)||Number(a.waiting)-Number(b.waiting)||a.propertyName.localeCompare(b.propertyName,"pt")||a.unitNumber.localeCompare(b.unitNumber,"pt",{numeric:true});
/** Junta as limpezas que vêm das saídas às tarefas guardadas. `stays` são os quartos que ocupam o dia, incluindo os que saem nele. */
export function dayView(day:string,stays:StayRow[],stored:StoredTask[]){
 const out=stays.filter(s=>s.departure===day),arriving=stays.filter(s=>s.arrival===day),enters=new Set(arriving.map(s=>s.unitId)),leaving=new Map(out.map(s=>[s.unitId,s]));
 const tasks=stored.map((t):Task=>{const s=t.kind==="cleaning"&&t.day===day?leaving.get(t.unitId):undefined;if(s)leaving.delete(t.unitId);return {...t,auto:!!s,waiting:!!s&&s.status!=="checked_out",next:t.kind==="cleaning"&&enters.has(t.unitId),late:t.day<day}});
 for(const s of leaving.values())tasks.push({id:`${s.unitId}|${day}`,version:0,kind:"cleaning",propertyId:s.propertyId,propertyName:s.propertyName,unitId:s.unitId,unitNumber:s.unitNumber,title:"",notes:"",assignee:"",day,status:"todo",auto:true,waiting:s.status!=="checked_out",next:enters.has(s.unitId),late:false});
 return {occupied:new Set(stays.filter(s=>s.arrival<=day&&day<s.departure).map(s=>s.unitId)).size,arrivals:moves(arriving,s=>s==="pending"||s==="confirmed"),departures:moves(out,s=>s!=="checked_out"),cleaning:count(tasks,"cleaning"),maintenance:count(tasks,"maintenance"),tasks:tasks.sort(byUrgency)};
}
