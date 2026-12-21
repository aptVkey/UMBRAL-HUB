"use client";
import {useMemo,useState} from 'react';
import {Camera,MessageSquare,Plus,Search,TriangleAlert,User,Wrench} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {ago,categoryLabel,PRIORITIES,PRIORITY_LABEL,type Maintenance as Data,type OpsTask,type Priority} from '@/lib/ops';
import {blank,call,photoUrl,StatusChip,TaskSheet,useRefresh,where,type Ctx} from '@/components/ops-ui';

const plain=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
type Filter='all'|'urgent'|'todo'|'doing'|'waiting'|'late';

export default function Maintenance(){
 const [show,setShow]=useState<'open'|'done'>('open'),[data,setData]=useState<Data|null>(null),[canEdit,setCanEdit]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const [filter,setFilter]=useState<Filter>('all'),[home,setHome]=useState(''),[priority,setPriority]=useState<''|Priority>(''),[mine,setMine]=useState(false),[query,setQuery]=useState(''),[open,setOpen]=useState<OpsTask|null>(null);
 const load=()=>{call<{data:Data,canEdit:boolean}>(`/api/operations/maintenance?show=${show}`).then(d=>{setData(d.data);setCanEdit(d.canEdit);setError('')}).catch(e=>setError((e as Error).message))};
 useRefresh(load,[show,refresh]);
 const ctx:Ctx|null=data&&{properties:data.properties,people:data.people,you:data.you,today:data.today,canEdit};
 const scoped=useMemo(()=>{if(!data)return [];const q=plain(query.trim());return data.tasks.filter(t=>(!home||t.propertyId===home)&&(!priority||t.priority===priority)&&(!mine||t.assignee===data.you)&&(!q||plain(`${t.title} ${t.unitNumber} ${t.propertyName} ${t.assignee} ${t.notes} ${categoryLabel('maintenance',t.category)}`).includes(q)))},[data,home,priority,mine,query]);
 const late=(t:OpsTask)=>!!data&&t.status!=='done'&&t.day<data.today;
 const n={all:scoped.length,urgent:scoped.filter(t=>t.priority==='urgent'||t.priority==='high').length,todo:scoped.filter(t=>t.status==='todo').length,doing:scoped.filter(t=>t.status==='doing').length,waiting:scoped.filter(t=>t.status==='waiting').length,late:scoped.filter(late).length};
 const shown=show==='done'||filter==='all'?scoped:scoped.filter(t=>filter==='urgent'?t.priority==='urgent'||t.priority==='high':filter==='late'?late(t):t.status===filter);
 return <div className="ops">
  <div className="page-heading ops-heading"><div><div className="eyebrow">OPERAÇÃO</div><h1>Manutenção</h1><p>Avarias e reparações nos quartos e zonas comuns, com fotografias e o histórico de cada uma.</p></div>
   {canEdit&&ctx&&<Button className="primary-btn ops-new" onClick={()=>setOpen(blank('maintenance',ctx))}><Plus/> Nova avaria</Button>}</div>
  <div className="ops-bar"><div className="ops-switch" role="group" aria-label="Ver"><button type="button" aria-pressed={show==='open'} onClick={()=>{setShow('open');setData(null)}}>Em aberto{show==='open'&&data?` ${data.tasks.length}`:''}</button><button type="button" aria-pressed={show==='done'} onClick={()=>{setShow('done');setData(null)}}>Resolvidas</button></div></div>
  <div className="ops-filters"><div className="bar-search"><Search size={14}/><Input aria-label="Procurar" value={query} placeholder="Procurar avaria, quarto ou pessoa" onChange={e=>setQuery(e.target.value)}/></div>
   {data&&data.properties.length>1&&<NativeSelect aria-label="Alojamento" value={home} onChange={e=>setHome(e.target.value)}><NativeSelectOption value="">Todos os alojamentos</NativeSelectOption>{data.properties.map(p=><NativeSelectOption key={p.id} value={p.id}>{p.name}</NativeSelectOption>)}</NativeSelect>}
   <NativeSelect aria-label="Prioridade" value={priority} onChange={e=>setPriority(e.target.value as Priority|'')}><NativeSelectOption value="">Todas as prioridades</NativeSelectOption>{PRIORITIES.map(p=><NativeSelectOption key={p} value={p}>{PRIORITY_LABEL[p]}</NativeSelectOption>)}</NativeSelect>
   <button type="button" className="ops-toggle" aria-pressed={mine} onClick={()=>setMine(m=>!m)}><User size={15}/> As minhas</button></div>
  {error&&<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>}
  {!data?!error&&<div className="loading-list" role="status" aria-label="A carregar"><Skeleton className="h-20"/><Skeleton className="h-64"/></div>:<>
   {show==='open'&&<div className="ops-kpis" role="group" aria-label="Filtrar">{([['all','Em aberto'],['urgent','Urgentes / altas'],['todo','Por fazer'],['doing','Em curso'],['waiting','À espera'],['late','Em atraso']] as [Filter,string][]).map(([k,label])=><button type="button" key={k} aria-pressed={filter===k} className={'k-'+k} onClick={()=>setFilter(filter===k?'all':k)}><strong>{n[k]}</strong>{label}</button>)}</div>}
   {show==='done'&&<p className="ops-note">Resolvidas nos últimos 90 dias.</p>}
   {!shown.length?<div className="ops-empty"><Wrench size={26}/><strong>{show==='done'?'Nenhuma manutenção resolvida':data.tasks.length?'Nada nesta lista':'Sem avarias em aberto'}</strong><p>{show==='open'&&!data.tasks.length?'Quando alguém encontrar um problema, regista-o em Nova avaria, de preferência com uma fotografia.':'Muda os filtros para veres outras.'}</p></div>
   :<ul className="ops-cards m">{shown.map(t=><li key={t.id} className={'ops-card p-'+t.priority+' c-'+t.status}><button type="button" className="ops-card-main" onClick={()=>setOpen(t)}>
    {t.cover?<img className="ops-cover" src={photoUrl(t.cover,true)} alt="" loading="lazy"/>:<span className="ops-cover none"><Wrench size={20}/></span>}
    <span className="ops-what"><strong>{t.title}</strong><small>{t.propertyName} · {where(t)}</small>
     <span className="ops-tags"><StatusChip t={t}/>{t.priority!=='normal'&&<em className={'ops-chip p-'+t.priority}>{PRIORITY_LABEL[t.priority]}</em>}{late(t)&&<em className="ops-chip late"><TriangleAlert size={12}/> Prevista para {new Date(t.day+'T12:00:00').toLocaleDateString('pt-PT',{day:'numeric',month:'short'}).replace('.','')}</em>}<em className="ops-count">{categoryLabel('maintenance',t.category)}</em>{t.photos>0&&<em className="ops-count"><Camera size={12}/>{t.photos}</em>}{t.comments>0&&<em className="ops-count"><MessageSquare size={12}/>{t.comments}</em>}</span>
     <span className="ops-sub">{t.assignee?<><User size={12}/> {t.assignee}</>:'Por atribuir'} · {show==='done'&&t.doneAt?`resolvida ${ago(t.doneAt.slice(0,10),data.today)}`:`registada ${ago((t.createdAt||t.day).slice(0,10),data.today)}`}</span></span></button></li>)}</ul>}
  </>}
  {canEdit&&ctx&&<button type="button" className="ops-fab" aria-label="Nova avaria" onClick={()=>setOpen(blank('maintenance',ctx))}><Plus size={26}/></button>}
  {open&&ctx&&<TaskSheet key={open.id+open.version} task={open} ctx={ctx} onClose={()=>setOpen(null)} onChanged={()=>setRefresh(x=>x+1)}/>}
 </div>;
}
