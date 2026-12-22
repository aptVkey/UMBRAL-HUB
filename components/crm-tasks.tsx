"use client";
import {useState} from 'react';
import {CalendarDays,Check,ClipboardList,LoaderCircle,Plus,Trash2,UserRound} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {newId} from '@/lib/property';
import {addDays,localDay} from '@/lib/reservation';
import type {Task,TeamName} from '@/lib/crm';
import {API,call,Confirm,Failed,Field,fullDay,json,Loading,msg,Pills,Sheet,useLoad} from '@/components/crm-ui';
import {ClientSheet} from '@/components/crm-client';

type Data={tasks:Task[],team:TeamName[],me:string,canEdit:boolean};
const dueText=(d:string)=>{const t=localDay();return d===t?'Hoje':d===addDays(t,1)?'Amanhã':d===addDays(t,-1)?'Ontem':fullDay(d)};
export function TaskRow({t,canEdit,onDone,onOpen,onAbout}:{t:Task,canEdit:boolean,onDone:(v:boolean)=>void,onOpen:()=>void,onAbout?:()=>void}){
 const late=!t.doneAt&&!!t.due&&t.due<localDay();
 return <li className={'crm-task'+(t.doneAt?' done':'')}><button type="button" className="crm-tick" role="checkbox" aria-checked={!!t.doneAt} aria-label={`Concluir: ${t.title}`} disabled={!canEdit} onClick={()=>onDone(!t.doneAt)}>{t.doneAt&&<Check size={15}/>}</button>
  <button type="button" className="crm-task-main" onClick={onOpen}><strong>{t.title}</strong>{t.notes&&<small>{t.notes}</small>}</button>
  {onAbout&&t.about&&<button type="button" className="crm-task-about" onClick={onAbout}><UserRound size={14}/>{t.about}</button>}
  {t.assigneeName&&<span>{t.assigneeName}</span>}{t.due&&<span className={late?'late':undefined}><CalendarDays size={14}/>{late?'Atrasada: ':''}{dueText(t.due)}</span>}</li>;
}
export function TaskDialog({task,link,team:given,onClose,onSaved}:{task:Task|null,link?:{guestId?:string,leadId?:string,about:string},team?:TeamName[],onClose:()=>void,onSaved:()=>void}){
 const {data}=useLoad<Data>(API+'tasks'),team=given||data?.team||[],canEdit=data?.canEdit??true,[v,setV]=useState(()=>({title:task?.title||'',notes:task?.notes||'',due:task?.due||(task?'':addDays(localDay(),1)),assignee:task?.assignee||''})),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ask,setAsk]=useState(false),[id]=useState(()=>task?.id||newId());
 const set=(p:Partial<typeof v>)=>setV(x=>({...x,...p}));
 async function run(fn:()=>Promise<unknown>,ok:string){setBusy(true);setError('');try{await fn();toast.success(ok);onSaved()}catch(e){setError(msg(e))}finally{setBusy(false)}}
 return <><Sheet title={task?'Tarefa':'Nova tarefa'} sub={(link?.about||task?.about)?`Sobre ${link?.about||task?.about}`:'Sem cliente nem lead associado'} onClose={onClose} footer={<>{task&&canEdit&&<Button variant="ghost" className="ops-del" disabled={busy} onClick={()=>setAsk(true)}><Trash2/> Apagar</Button>}{error&&<span className="field-error" role="alert">{error}</span>}<Button variant="outline" disabled={busy} onClick={onClose}>{canEdit?'Cancelar':'Fechar'}</Button>{canEdit&&<Button className="primary-btn" disabled={busy||!v.title.trim()} onClick={()=>run(()=>call(API+'tasks',json('POST',{id,version:task?.version||0,...v,guestId:task?task.guestId:link?.guestId||null,leadId:task?task.leadId:link?.leadId||null})),task?'Tarefa guardada.':'Tarefa criada.')}>{busy&&<LoaderCircle className="spin"/>}Guardar</Button>}</>}>
  <fieldset className="em-grid" disabled={!canEdit||busy}><Field label="O que é para fazer" wide><Input autoFocus value={v.title} maxLength={200} placeholder="Ex.: Ligar a confirmar o transfer" onChange={e=>set({title:e.target.value})}/></Field>
   <div className="em-field"><span>Para quando</span><Input type="date" value={v.due} aria-label="Para quando" onChange={e=>set({due:e.target.value})}/><div className="em-inline">{([['Hoje',0],['Amanhã',1],['Daqui a 1 semana',7]] as const).map(([l,n])=><Button key={l} type="button" size="sm" variant="outline" onClick={()=>set({due:addDays(localDay(),n)})}>{l}</Button>)}</div></div>
   <Field label="Responsável" help="Só aparecem as pessoas com acesso ao CRM."><select className="native-select" value={v.assignee} onChange={e=>set({assignee:e.target.value})}><option value="">Por atribuir</option>{v.assignee&&!team.some(t=>t.email===v.assignee)&&<option value={v.assignee}>{task?.assigneeName||v.assignee}</option>}{team.map(t=><option key={t.email} value={t.email}>{t.name}</option>)}</select></Field>
   <Field label="Notas" wide><Textarea rows={6} value={v.notes} maxLength={2000} onChange={e=>set({notes:e.target.value})}/></Field></fieldset></Sheet>
  {ask&&task&&<Confirm title="Apagar esta tarefa?" text={task.title} action="Apagar" danger onClose={()=>setAsk(false)} onOk={()=>run(()=>call(API+'tasks?id='+encodeURIComponent(task.id),{method:'DELETE'}),'Tarefa apagada.')}/>}</>;
}
export default function Tasks(){
 const {data,error,load}=useLoad<Data>(API+'tasks'),[who,setWho]=useState<'all'|'me'>('all'),[edit,setEdit]=useState<Task|'new'|null>(null),[client,setClient]=useState(''),[busy,setBusy]=useState('');
 if(error&&!data)return <Failed error={error} retry={load}/>;if(!data)return <Loading/>;
 const today=localDay(),list=data.tasks.filter(t=>who==='all'||t.assignee===data.me),open=list.filter(t=>!t.doneAt);
 const groups:[string,Task[]][]=[['Atrasadas',open.filter(t=>t.due&&t.due<today)],['Hoje',open.filter(t=>t.due===today)],['A seguir',open.filter(t=>t.due&&t.due>today)],['Sem data',open.filter(t=>!t.due)],['Concluídas nos últimos 60 dias',list.filter(t=>t.doneAt)]];
 async function done(t:Task,v:boolean){setBusy(t.id);try{await call(API+'tasks',json('PATCH',{id:t.id,done:v}));await load()}catch(e){toast.error(msg(e))}finally{setBusy('')}}
 return <div className="crm"><div className="em-bar"><Pills label="Tarefas de quem" value={who} options={[['all','De toda a equipa'],['me','As minhas']]} onChange={setWho}/>{data.canEdit&&<div className="em-bar-end"><Button className="primary-btn" onClick={()=>setEdit('new')}><Plus/> Nova tarefa</Button></div>}</div>
  {!list.length?<div className="panel em-empty"><ClipboardList/><h2>Sem tarefas</h2><p>Cria aqui uma tarefa, ou na ficha de um cliente ou lead para ficar ligada a ele: um telefonema, um orçamento, um pedido especial.</p></div>
  :<section className="panel crm-tasklist">{groups.filter(([,l])=>l.length).map(([name,l])=><div key={name}><h3>{name} <b>{l.length}</b></h3><ul>{l.map(t=><TaskRow key={t.id} t={t} canEdit={data.canEdit&&!busy} onDone={v=>done(t,v)} onOpen={()=>setEdit(t)} onAbout={t.guestId?()=>setClient(t.guestId!):()=>setEdit(t)}/>)}</ul></div>)}</section>}
  {edit&&<TaskDialog task={edit==='new'?null:edit} team={data.team} onClose={()=>setEdit(null)} onSaved={()=>{setEdit(null);load()}}/>}
  {client&&<ClientSheet key={client} id={client} tags={[]} onOpen={setClient} onClose={()=>setClient('')} onChanged={load}/>}</div>;
}
