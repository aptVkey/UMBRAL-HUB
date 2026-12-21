"use client";
import {useState} from 'react';
import {Check,LoaderCircle,Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {F} from '@/components/reservation-dialog';
import {KIND_LABEL,KINDS,TASK_STATUS_LABEL,TASK_STATUSES,taskSchema,type Task,type TaskInput,type TaskStatus} from '@/lib/day';
import type {OccupancyProperty} from '@/lib/occupancy';
import {longDay} from '@/lib/reservation';

/** Os campos que se gravam. Uma limpeza que veio de uma saída só ganha identificador quando é guardada. */
export const toInput=(t:TaskInput):TaskInput=>({id:t.version?t.id:crypto.randomUUID(),version:t.version,kind:t.kind,propertyId:t.propertyId,unitId:t.unitId,title:t.title,notes:t.notes,assignee:t.assignee,day:t.day,status:t.status});
export async function sendTask(method:'POST'|'DELETE',body?:TaskInput,id=''){const r=await fetch('/api/reservations/tasks'+(id?`?id=${id}`:''),{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),d=await r.json().catch(()=>({})) as {error?:string};if(!r.ok)throw Error(d.error||'')}
export const taskError=(e:unknown,fallback:string)=>e instanceof Error&&e.message&&!(e instanceof TypeError)?e.message:fallback;
export function TaskDialog({start,properties,people,onClose,onSaved}:{start:TaskInput&Partial<Task>,properties:OccupancyProperty[],people:string[],onClose:()=>void,onSaved:()=>void}){
 const [t,setT]=useState(()=>toInput(start)),[tried,setTried]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
 const set=(p:Partial<TaskInput>)=>{setT(v=>({...v,...p}));setError('')},parsed=taskSchema.safeParse(t),issue=(k:string)=>tried&&!parsed.success?parsed.error.issues.find(i=>i.path[0]===k)?.message:undefined;
 const home=properties.find(p=>p.id===t.propertyId),units=home?.units||[],cleaning=t.kind==='cleaning',fixed=!!start.auto;
 async function save(){setTried(true);if(!parsed.success)return;setBusy(true);try{await sendTask('POST',parsed.data);toast.success(t.version||fixed?'Tarefa guardada.':cleaning?'Limpeza criada.':'Manutenção criada.');onSaved()}catch(e){setError(taskError(e,'Não foi possível guardar a tarefa.'));setBusy(false)}}
 async function remove(){if(!confirm){setConfirm(true);return}setBusy(true);try{await sendTask('DELETE',undefined,t.id);toast.success('Tarefa apagada.');onSaved()}catch(e){setError(taskError(e,'Não foi possível apagar a tarefa.'));setBusy(false)}}
 return <Dialog open onOpenChange={o=>{if(!o&&!busy)onClose()}}><DialogContent className="rsv-dialog rsv-view" onInteractOutside={e=>e.preventDefault()}>
  <DialogHeader><DialogTitle>{fixed?`Limpeza do quarto ${start.unitNumber}`:t.version?`Editar ${KIND_LABEL[t.kind].toLowerCase()}`:'Nova tarefa'}</DialogTitle><DialogDescription>{fixed?`${start.propertyName}, ${longDay(t.day)}`:'Uma limpeza ou manutenção para a equipa acompanhar.'}</DialogDescription></DialogHeader>
  <div className="rsv-body"><fieldset className="day-form" disabled={busy}>
   {!fixed&&<><div className="occ-switch" role="group" aria-label="Tipo de tarefa">{[...KINDS].reverse().map(k=><button key={k} type="button" aria-pressed={t.kind===k} onClick={()=>set({kind:k})}>{KIND_LABEL[k]}</button>)}</div>
    <div className="rsv-two"><F label="Alojamento" required error={issue('propertyId')}>{p=><NativeSelect {...p} value={t.propertyId} onChange={e=>set({propertyId:e.target.value,unitId:''})}><NativeSelectOption value="">Escolher</NativeSelectOption>{properties.map(x=><NativeSelectOption key={x.id} value={x.id}>{x.name}</NativeSelectOption>)}{t.propertyId&&!home&&<NativeSelectOption value={t.propertyId}>{start.propertyName||'Fora das fichas'}</NativeSelectOption>}</NativeSelect>}</F>
     <F label="Quarto" required={cleaning} error={issue('unitId')}>{p=><NativeSelect {...p} value={t.unitId} disabled={!t.propertyId} onChange={e=>set({unitId:e.target.value})}><NativeSelectOption value="">{cleaning?'Escolher':'Zona comum'}</NativeSelectOption>{units.map(u=><NativeSelectOption key={u.id} value={u.id}>{u.number}</NativeSelectOption>)}{t.unitId&&!units.some(u=>u.id===t.unitId)&&<NativeSelectOption value={t.unitId}>{start.unitNumber||'?'}</NativeSelectOption>}</NativeSelect>}</F></div></>}
   {!cleaning&&<F label="O que é preciso fazer" required error={issue('title')}>{p=><Input {...p} value={t.title} maxLength={160} placeholder="Por exemplo: ar condicionado não arrefece" onChange={e=>set({title:e.target.value})}/>}</F>}
   <div className="rsv-two">{!fixed&&<F label="Dia" required error={issue('day')}>{p=><Input {...p} type="date" value={t.day} onChange={e=>set({day:e.target.value})}/>}</F>}
    <F label="Estado">{p=><NativeSelect {...p} value={t.status} onChange={e=>set({status:e.target.value as TaskStatus})}>{TASK_STATUSES.filter(s=>t.kind!=='cleaning'||s!=='waiting').map(s=><NativeSelectOption key={s} value={s}>{TASK_STATUS_LABEL[t.kind][s]}</NativeSelectOption>)}</NativeSelect>}</F>
    {fixed&&<Person value={t.assignee} people={people} onChange={assignee=>set({assignee})}/>}</div>
   {!fixed&&<Person value={t.assignee} people={people} onChange={assignee=>set({assignee})}/>}
   <F label="Notas">{p=><Textarea {...p} value={t.notes} maxLength={2000} onChange={e=>set({notes:e.target.value})}/>}</F></fieldset></div>
  <footer className="rsv-foot">{!!t.version&&!fixed&&<Button type="button" variant="ghost" className="rsv-cancel" disabled={busy} onClick={remove}><Trash2/> {confirm?'Apagar mesmo?':'Apagar'}</Button>}<p className={error?'rsv-error':undefined} role={error?'alert':undefined}>{error}</p><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Fechar</Button><Button type="button" className="primary-btn" disabled={busy} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Check/>} Guardar</Button></footer>
 </DialogContent></Dialog>;
}
/** Texto livre, com os nomes já usados como sugestão. */
function Person({value,people,onChange}:{value:string,people:string[],onChange:(v:string)=>void}){
 return <F label="Responsável">{p=><><Input {...p} value={value} maxLength={80} list="day-people" placeholder="Por atribuir" onChange={e=>onChange(e.target.value)}/><datalist id="day-people">{people.map(n=><option key={n} value={n}/>)}</datalist></>}</F>;
}
