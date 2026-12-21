"use client";
import {useMemo,useState} from 'react';
import {BedDouble,RotateCcw,Camera,CheckCheck,ChevronLeft,ChevronRight,LoaderCircle,MessageSquare,Play,Plus,Search,TriangleAlert,User,Users} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {TASK_STATUS_LABEL} from '@/lib/day';
import {categoryLabel,toInput,type Housekeeping as Data,type OpsTask,type RoomState} from '@/lib/ops';
import {addDays,longDay} from '@/lib/reservation';
import {blank,call,people,saveTask,StatusChip,TaskSheet,useRefresh,type Ctx} from '@/components/ops-ui';

const shortDay=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('pt-PT',{day:'numeric',month:'short'}).replace('.','');
const plain=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const STATE:Record<RoomState['state'],string>={occupied:'Ocupado',departure:'Saída hoje',turnover:'Sai e entra',arrival:'Entrada hoje',vacant:'Livre'};
type Filter='open'|'todo'|'doing'|'done'|'arriving'|'all';

export default function Housekeeping(){
 const [day,setDay]=useState(''),[data,setData]=useState<Data|null>(null),[canEdit,setCanEdit]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState('');
 const [tab,setTab]=useState<'tasks'|'rooms'>('tasks'),[filter,setFilter]=useState<Filter>('open'),[home,setHome]=useState(''),[mine,setMine]=useState(false),[query,setQuery]=useState('');
 const [open,setOpen]=useState<OpsTask|null>(null),[refresh,setRefresh]=useState(0);
 const load=()=>{call<{data:Data,canEdit:boolean}>(`/api/operations/housekeeping${day?`?day=${day}`:''}`).then(d=>{setData(d.data);setCanEdit(d.canEdit);setError('');if(!day)setDay(d.data.day)}).catch(e=>setError((e as Error).message))};
 useRefresh(load,[day,refresh]);
 const ctx:Ctx|null=data&&{properties:data.properties,people:data.people,you:data.you,today:data.day,canEdit};
 const scoped=useMemo(()=>{if(!data)return [];const q=plain(query.trim());return data.tasks.filter(t=>(!home||t.propertyId===home)&&(!mine||t.assignee===data.you)&&(!q||plain(`${t.unitNumber} ${t.propertyName} ${t.assignee} ${t.notes}`).includes(q)))},[data,home,mine,query]);
 const n={open:scoped.filter(t=>t.status!=='done').length,todo:scoped.filter(t=>t.status==='todo').length,doing:scoped.filter(t=>t.status==='doing').length,done:scoped.filter(t=>t.status==='done').length,arriving:scoped.filter(t=>t.arriving&&t.status!=='done').length,all:scoped.length};
 const shown=scoped.filter(t=>filter==='all'||(filter==='open'?t.status!=='done':filter==='arriving'?!!t.arriving&&t.status!=='done':t.status===filter));
 const groups=useMemo(()=>{const m=new Map<string,OpsTask[]>();for(const t of shown)m.set(t.propertyName,[...(m.get(t.propertyName)||[]),t]);return [...m]},[shown]);
 const rooms=useMemo(()=>{if(!data)return [];const q=plain(query.trim()),m=new Map<string,RoomState[]>();for(const r of data.rooms)if((!home||r.propertyId===home)&&(!q||plain(`${r.unitNumber} ${r.propertyName}`).includes(q)))m.set(r.propertyName,[...(m.get(r.propertyName)||[]),r]);return [...m]},[data,home,query]);
 /** Ação rápida do cartão: começar ou terminar sem abrir a ficha. */
 async function quick(t:OpsTask){if(!data||busy)return;const status=t.status==='todo'?'doing':'done';setBusy(t.id);
  try{await saveTask({...toInput(t),status,assignee:t.assignee||data.you});toast.success(status==='done'?`Quarto ${t.unitNumber} limpo.`:`Limpeza do ${t.unitNumber} começada.`);load()}catch(e){toast.error((e as Error).message);load()}finally{setBusy('')}}
 function roomTap(r:RoomState){if(!ctx)return;const t=data!.tasks.find(x=>x.id===r.cleaningId);if(t)return setOpen(t);if(!canEdit)return;
  setOpen(blank('cleaning',ctx,{propertyId:r.propertyId,propertyName:r.propertyName,unitId:r.unitId,unitNumber:r.unitNumber,unitCategory:r.unitCategory,day:data!.day,category:r.state==='occupied'?'stayover':'touchup'}))}
 const today=data?.today===data?.day,past=data&&data.day<data.today;
 return <div className="ops">
  <div className="page-heading ops-heading"><div><div className="eyebrow">OPERAÇÃO</div><h1>Housekeeping</h1><p>Os quartos para limpar em cada dia. As saídas aparecem sozinhas; o resto acrescenta-se aqui.</p></div>
   {canEdit&&ctx&&<Button className="primary-btn ops-new" onClick={()=>setOpen(blank('cleaning',ctx,{day:data!.day}))}><Plus/> Nova limpeza</Button>}</div>
  <div className="ops-bar">
   <div className="ops-day"><button type="button" className="ops-nav" aria-label="Dia anterior" onClick={()=>day&&setDay(addDays(day,-1))}><ChevronLeft size={18}/></button><label><span className="sr-only">Dia</span><Input type="date" value={day} onChange={e=>e.target.value&&setDay(e.target.value)}/></label><button type="button" className="ops-nav" aria-label="Dia seguinte" onClick={()=>day&&setDay(addDays(day,1))}><ChevronRight size={18}/></button>{data&&!today&&<button type="button" className="ops-today" onClick={()=>setDay(data.today)}><RotateCcw size={15}/> Hoje</button>}</div>
   <div className="ops-switch" role="group" aria-label="Ver"><button type="button" aria-pressed={tab==='tasks'} onClick={()=>setTab('tasks')}>Limpezas{data?` ${n.open}`:''}</button><button type="button" aria-pressed={tab==='rooms'} onClick={()=>setTab('rooms')}>Quartos</button></div>
  </div>
  <div className="ops-filters"><div className="bar-search"><Search size={14}/><Input aria-label="Procurar quarto" value={query} placeholder="Procurar quarto" onChange={e=>setQuery(e.target.value)}/></div>
   {data&&data.properties.length>1&&<NativeSelect aria-label="Alojamento" value={home} onChange={e=>setHome(e.target.value)}><NativeSelectOption value="">Todos os alojamentos</NativeSelectOption>{data.properties.map(p=><NativeSelectOption key={p.id} value={p.id}>{p.name}</NativeSelectOption>)}</NativeSelect>}
   {tab==='tasks'&&<button type="button" className="ops-toggle" aria-pressed={mine} onClick={()=>setMine(m=>!m)}><User size={15}/> As minhas</button>}</div>
  {error&&<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>}
  {!data?!error&&<div className="loading-list" role="status" aria-label="A carregar"><Skeleton className="h-20"/><Skeleton className="h-64"/></div>
  :tab==='tasks'?<>
   <div className="ops-kpis" role="group" aria-label="Filtrar">{([['open','Por terminar'],['todo','Por limpar'],['doing','Em limpeza'],['arriving','Entradas hoje'],['done','Limpos']] as [Filter,string][]).map(([k,label])=><button type="button" key={k} aria-pressed={filter===k} className={'k-'+k} onClick={()=>setFilter(filter===k&&k!=='open'?'open':k)}><strong>{n[k]}</strong>{label}</button>)}</div>
   {past&&<p className="ops-note">Estás a ver um dia que já passou ({longDay(data.day)}).</p>}
   {!shown.length?<div className="ops-empty"><BedDouble size={26}/><strong>{data.tasks.length?'Nada nesta lista':'Sem limpezas neste dia'}</strong><p>{data.tasks.length?'Muda o filtro para veres os outros quartos.':'As limpezas das saídas aparecem aqui sozinhas. Para pedir outra, toca em Nova limpeza ou num quarto, no separador Quartos.'}</p></div>
   :groups.map(([name,list])=><section key={name} className="ops-group"><h2>{name}<small>{list.length}</small></h2><ul className="ops-cards">{list.map(t=><li key={t.id} className={'ops-card c-'+t.status}>
    <button type="button" className="ops-card-main" onClick={()=>setOpen(t)}><span className="ops-room">{t.unitNumber}</span><span className="ops-what"><strong>{categoryLabel('cleaning',t.category)}</strong><small>{t.unitCategory||'Quarto'}{t.assignee?` · ${t.assignee}`:' · Por atribuir'}</small>
     <span className="ops-tags"><StatusChip t={t}/>{t.late&&<em className="ops-chip late"><TriangleAlert size={12}/> Desde {shortDay(t.day)}</em>}{t.waiting&&t.status!=='done'&&<em className="ops-chip wait"><User size={12}/> Hóspede ainda no quarto</em>}{t.arriving&&t.status!=='done'&&<em className="ops-chip in"><Users size={12}/> Entra hoje · {people(t.arriving.adults,t.arriving.children)}</em>}{t.checklist.length>0&&<em className="ops-count">{t.checklist.filter(i=>i.done).length}/{t.checklist.length}</em>}{t.photos>0&&<em className="ops-count"><Camera size={12}/>{t.photos}</em>}{t.comments>0&&<em className="ops-count"><MessageSquare size={12}/>{t.comments}</em>}</span>
     {t.notes&&<span className="ops-notes">{t.notes}</span>}</span></button>
    {canEdit&&t.status!=='done'&&<button type="button" className={'ops-quick'+(t.status==='doing'?' done':'')} disabled={!!busy} aria-label={t.status==='todo'?`Começar a limpeza do ${t.unitNumber}`:`Terminar a limpeza do ${t.unitNumber}`} onClick={()=>quick(t)}>{busy===t.id?<LoaderCircle className="spin" size={20}/>:t.status==='todo'?<><Play size={20}/><span>Começar</span></>:<><CheckCheck size={20}/><span>Terminar</span></>}</button>}
   </li>)}</ul></section>)}</>
  :<>{!rooms.length?<div className="ops-empty"><BedDouble size={26}/><strong>Sem quartos</strong><p>Os quartos vêm das fichas dos alojamentos.</p></div>
   :rooms.map(([name,list])=><section key={name} className="ops-group"><h2>{name}<small>{list.length}</small></h2><ul className="ops-rooms">{list.map(r=><li key={r.unitId}><button type="button" className={'s-'+r.state} onClick={()=>roomTap(r)} disabled={!r.cleaningId&&!canEdit}>
    <strong>{r.unitNumber}</strong><span>{STATE[r.state]}{r.state==='occupied'&&r.until?` até ${shortDay(r.until)}`:''}</span>{r.people>0&&<small><Users size={12}/>{r.people}</small>}
    {r.cleaning?<em className={'ops-chip t-'+r.cleaning}>{TASK_STATUS_LABEL.cleaning[r.cleaning]}</em>:canEdit&&<em className="ops-ask">Pedir limpeza</em>}</button></li>)}</ul></section>)}
   <p className="ops-legend">Toca num quarto para abrir a limpeza ou pedir uma nova (de estadia, se estiver ocupado).</p></>}
  {open&&ctx&&<TaskSheet key={open.id+open.version} task={open} ctx={ctx} onClose={()=>setOpen(null)} onChanged={()=>setRefresh(x=>x+1)} onReport={t=>setOpen(blank('maintenance',ctx,{propertyId:t.propertyId,propertyName:t.propertyName,unitId:t.unitId,unitNumber:t.unitNumber,unitCategory:t.unitCategory,notes:`Reportado durante a limpeza do quarto ${t.unitNumber}.`}))}/>}
 </div>;
}
