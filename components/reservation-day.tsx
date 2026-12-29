"use client";
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {toast} from 'sonner';
import {BedDouble,CalendarDays,ChevronLeft,ChevronRight,LogIn,LogOut,Plus,Sparkles,Wrench} from 'lucide-react';
import {pt} from 'react-day-picker/locale';
import {Button} from '@/components/ui/button';
import {Calendar} from '@/components/ui/calendar';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {Skeleton} from '@/components/ui/skeleton';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {ReservationDetails,ReservationForm,type ReservationStart} from '@/components/reservation-dialog';
import {sendTask,TaskDialog,taskError,toInput} from '@/components/task-dialog';
import {KIND_LABEL,NEXT_MAX,TASK_STATUS_LABEL,TASK_STATUSES,type Counts,type DayOverview,type Kind,type Task,type TaskInput,type TaskStatus} from '@/lib/day';
import {integer} from '@/lib/collab';
import {pageList} from '@/lib/page-list';
import type {OccupancyProperty} from '@/lib/occupancy';
import {addDays,localDay,longDay,shortDay,STATUS_LABEL} from '@/lib/reservation';

const plural=(n:number,one:string,many:string)=>`${integer(n)} ${n===1?one:many}`;
const full=(iso:string)=>`${shortDay(iso)} ${iso.slice(0,4)}`;
const roomsOf=(l:{property:string,units:string[]}[])=>l.length>1?`${l.length} alojamentos, ${plural(l.reduce((n,p)=>n+p.units.length,0),'quarto','quartos')}`:`${l[0].property}, ${l[0].units.length<4?l[0].units.join(', '):plural(l[0].units.length,'quarto','quartos')}`;
const FIRST=6,TALL='(min-width:1400px) and (min-height:800px)'; // a mesma condição do CSS em que os dois cartões vão até ao fundo do ecrã
/** Lista de um cartão, em páginas. Em ecrãs grandes o cartão vai até ao fundo do ecrã e cada página leva as linhas que lá couberem (`row` é a altura mínima de uma); nos outros leva seis. */
function DayList<T>({items,row,one,many,max,empty,children}:{items:T[],row:number,one:string,many:string,max?:number,empty:string,children:(item:T)=>ReactNode}){
 const box=useRef<HTMLDivElement>(null),[fit,setFit]=useState({size:FIRST,height:0}),[page,setPage]=useState(1);
 // Uma linha pode ocupar mais do que o mínimo (nomes compridos). Guarda-se a mais alta já vista nesta largura, para o número de linhas não andar para trás e para a frente.
 const seen=useRef({width:0,row:0});
 const measure=()=>{const el=box.current;if(!el)return;if(!window.matchMedia(TALL).matches){setFit(f=>f.size===FIRST&&!f.height?f:{size:FIRST,height:0});return}
  if(seen.current.width!==el.clientWidth)seen.current={width:el.clientWidth,row:0};seen.current.row=Math.max(seen.current.row,row,...Array.from(el.querySelectorAll<HTMLElement>('.day-row'),x=>x.offsetHeight+1));
  const h=el.clientHeight,size=Math.max(1,Math.floor(h/seen.current.row)),height=Math.floor(h/size);setFit(f=>f.size===size&&f.height===height?f:{size,height})};
 useLayoutEffect(measure);
 useEffect(()=>{const el=box.current;if(!el)return;const watch=new ResizeObserver(measure),media=window.matchMedia(TALL);watch.observe(el);media.addEventListener('change',measure);return()=>{watch.disconnect();media.removeEventListener('change',measure)}},[row]);
 const pages=Math.max(1,Math.ceil(items.length/fit.size)),at=Math.min(page,pages),from=(at-1)*fit.size,shown=items.slice(from,from+fit.size);
 const go=(p:number)=>{setPage(p);if(box.current)box.current.scrollTop=0};
 return <><div className="day-list" ref={box}>{items.length?<ul style={{'--row':fit.height+'px'} as CSSProperties}>{shown.map(children)}</ul>:<p className="day-none">{empty}</p>}</div>
  {!!items.length&&<nav className="day-pager" aria-label={`Paginação: ${many}`}><span aria-live="polite">{pages>1?`${from+1}–${from+shown.length} de `:''}{items.length===max?`mais de ${integer(max-1)} ${many}`:plural(items.length,one,many)}</span>
   {pages>1&&<div><Button variant="outline" size="sm" aria-label="Página anterior" disabled={at===1} onClick={()=>go(at-1)}><ChevronLeft/></Button>{pageList(at,pages).map((p,i)=>p==='…'?<span key={'gap'+i}>…</span>:<Button key={p} size="sm" variant={p===at?'default':'outline'} className={p===at?'primary-btn':''} aria-current={p===at?'page':undefined} aria-label={'Página '+p} onClick={()=>go(p)}>{p}</Button>)}<Button variant="outline" size="sm" aria-label="Página seguinte" disabled={at===pages} onClick={()=>go(at+1)}><ChevronRight/></Button></div>}</nav>}</>;
}
function Tile({label,icon,tone,value,note}:{label:string,icon:ReactNode,tone?:'coral'|'navy',value:string,note:string}){
 return <div className="rep-kpi day-kpi"><header><h3>{label}</h3><span className={'kpi-icon'+(tone?' '+tone:'')}>{icon}</span></header><strong>{value}</strong><small>{note}</small></div>;
}
/** "2 em atraso · 1 em curso · 3 resolvidas" */
const taskNote=(c:Counts,doing:string,done:(n:number)=>string,none:string)=>[c.late&&`${c.late} em atraso`,c.doing&&`${c.doing} ${doing}`,c.done&&done(c.done)].filter(Boolean).join(' · ')||(c.open?'Por fazer':none);
/** Reservas → Dashboard: o que se passa num dia, com as próximas chegadas e as limpezas e manutenções por acompanhar. */
export default function ReservationDay({canEdit}:{canEdit:boolean}){
 const [today,setToday]=useState(()=>localDay()),[picked,setPicked]=useState(''),[calendar,setCalendar]=useState(false),day=picked||today,now=day===today,wanted=useRef(day);
 const [data,setData]=useState<DayOverview|null>(null),[error,setError]=useState(''),[properties,setProperties]=useState<OccupancyProperty[]>([]),[only,setOnly]=useState<Kind|''>(''),[saving,setSaving]=useState('');
 const [viewing,setViewing]=useState(''),[form,setForm]=useState<ReservationStart|null>(null),[task,setTask]=useState<(TaskInput&Partial<Task>)|null>(null);
 async function load(quiet=false){const key=day;wanted.current=key;if(!quiet)setError('');try{const r=await fetch(`/api/reservations/day?day=${key}`,{cache:'no-store'}),d:{overview?:DayOverview,error?:string}=await r.json();if(!r.ok||!d.overview)throw Error(d.error);if(wanted.current===key){setData(d.overview);setError('')}}catch(e){if(!quiet&&wanted.current===key)setError(taskError(e,'Não foi possível carregar o dia.'))}}
 const homes=()=>fetch('/api/reservations/rooms',{cache:'no-store'}).then(async r=>{const d:{properties?:OccupancyProperty[]}=await r.json();if(r.ok&&d.properties)setProperties(d.properties)}).catch(()=>{});
 useEffect(()=>{homes()},[]);
 // Vários colegas usam este ecrã ao mesmo tempo: atualiza sozinho a cada minuto e ao voltar ao separador.
 useEffect(()=>{load();const again=()=>{if(document.visibilityState==='visible'){setToday(localDay());load(true)}},t=setInterval(again,60000);document.addEventListener('visibilitychange',again);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',again)}},[day]);
 const go=(d:string)=>setPicked(d===localDay()?'':d);
 async function change(t:Task,status:TaskStatus){setSaving(t.id);try{await sendTask('POST',{...toInput(t),status});await load(true)}catch(e){toast.error(taskError(e,'Não foi possível mudar o estado.'));await load(true)}finally{setSaving('')}}
 const ready=data?.day===day,suffix=now?' hoje':'',tasks=data?.tasks.filter(t=>!only||t.kind===only)||[],flags=(t:Task)=>t.status!=='done'&&(t.late||t.next||t.waiting);
 return <div className="day day-page"><div className="page-heading"><div><div className="eyebrow">RESERVAS</div><h1>Dashboard</h1><p>Chegadas, saídas, limpezas e manutenções, num só ecrã.</p></div>
  <div className="occ-month"><button type="button" aria-label="Dia anterior" title="Dia anterior" onClick={()=>go(addDays(day,-1))}><ChevronLeft size={18}/></button>
   <Popover open={calendar} onOpenChange={setCalendar}><PopoverTrigger asChild><button type="button" className="range-trigger" aria-label={`Escolher o dia. A ver ${longDay(day)}`}><CalendarDays size={17}/><span>{full(day)}</span></button></PopoverTrigger><PopoverContent align="end" className="range-pop" collisionPadding={12}><Calendar autoFocus mode="single" locale={pt} weekStartsOn={1} defaultMonth={new Date(day+'T00:00:00')} selected={new Date(day+'T00:00:00')} onSelect={(_,d)=>{setCalendar(false);go(localDay(d))}}/></PopoverContent></Popover>
   <button type="button" aria-label="Dia seguinte" title="Dia seguinte" onClick={()=>go(addDays(day,1))}><ChevronRight size={18}/></button><Button variant="outline" disabled={now} onClick={()=>setPicked('')}>Hoje</Button></div></div>
  {error&&<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={()=>load()}>Tentar novamente</Button></div>}
  {!data?!error&&<div className="loading-list" role="status" aria-label="A carregar o dia"><Skeleton className="h-32"/><Skeleton className="h-96"/></div>:<div className="rep-body" aria-busy={!ready}>
   <div className="rep-grid day-tiles">
    <Tile label={'Ocupação'+suffix} icon={<BedDouble/>} value={`${data.total?(data.occupied/data.total*100).toLocaleString('pt-PT',{maximumFractionDigits:1}):0}%`} note={`${integer(data.occupied)} de ${plural(data.total,'quarto','quartos')}`}/>
    <Tile label={'Check-ins'+suffix} icon={<LogIn/>} tone="navy" value={integer(data.arrivals.reservations)} note={data.arrivals.reservations?`${plural(data.arrivals.rooms,'quarto','quartos')} · ${data.arrivals.pending?`${data.arrivals.pending} por fazer`:'todos feitos'}`:'Sem chegadas'}/>
    <Tile label={'Check-outs'+suffix} icon={<LogOut/>} tone="coral" value={integer(data.departures.reservations)} note={data.departures.reservations?`${plural(data.departures.rooms,'quarto','quartos')} · ${data.departures.pending?`${data.departures.pending} por fazer`:'todos feitos'}`:'Sem saídas'}/>
    <Tile label={'Limpezas'+suffix} icon={<Sparkles/>} value={integer(data.cleaning.open)} note={taskNote(data.cleaning,'em limpeza',n=>plural(n,'limpo','limpos'),'Nada por limpar')}/>
    <Tile label={'Manutenções'+suffix} icon={<Wrench/>} tone="navy" value={integer(data.maintenance.open)} note={taskNote(data.maintenance,'em curso',n=>plural(n,'resolvida','resolvidas'),'Nada por resolver')}/></div>
   <div className="rep-grid two">
    <section className="day-card"><header><div><h2>Próximas reservas</h2><p>{now?'As próximas chegadas.':`Chegadas a partir de ${full(day)}.`}</p></div></header>
     <DayList key={day} items={data.next} row={59} one="reserva" many="reservas" max={NEXT_MAX} empty="Não há chegadas marcadas.">{r=><li key={r.id+r.arrival}><button type="button" className="day-row" onClick={()=>setViewing(r.id)}><span className="kpi-icon"><BedDouble/></span><span><strong>{r.guest}</strong><small>{roomsOf(r.places)} · {r.arrival===today?'Check-in hoje':`Check-in ${full(r.arrival)}`}</small></span></button><em className={'rsv-status s-'+r.status}>{STATUS_LABEL[r.status]}</em></li>}</DayList></section>
    <section className="day-card"><header><div><h2>Tarefas</h2><p>Limpeza e manutenção por acompanhar.</p></div>{canEdit&&<Button variant="outline" size="sm" disabled={!properties.length} onClick={()=>setTask({id:'',version:0,kind:'maintenance',propertyId:'',unitId:'',title:'',notes:'',assignee:'',day,status:'todo'})}><Plus/> Nova tarefa</Button>}</header>
     {!!data.tasks.length&&<div className="day-tabs" role="group" aria-label="Filtrar tarefas">{([['','Todas',data.tasks.length],['cleaning','Limpeza',data.cleaning.open+data.cleaning.done],['maintenance','Manutenção',data.maintenance.open+data.maintenance.done]] as const).map(([k,l,n])=><button key={k} type="button" aria-pressed={only===k} onClick={()=>setOnly(k)}>{l} <span>{n}</span></button>)}</div>}
     <DayList key={day+only} items={tasks} row={tasks.some(flags)?79:59} one="tarefa" many="tarefas" empty={data.tasks.length?'Nenhuma tarefa deste tipo.':'Sem tarefas neste dia. As limpezas aparecem aqui sozinhas quando há saídas.'}>{t=>{const label=TASK_STATUS_LABEL[t.kind],where=t.unitNumber?`${t.unitNumber}, ${t.propertyName}`:`${t.propertyName}, zona comum`,name=t.kind==='cleaning'?`Limpeza ${t.unitNumber}`:t.title,open=<><span className={'kpi-icon'+(t.kind==='maintenance'?' navy':'')}>{t.kind==='cleaning'?<Sparkles/>:<Wrench/>}</span><span><strong>{name}</strong><small>{t.kind==='cleaning'?t.propertyName:where} · {t.assignee||'Por atribuir'}</small>{flags(t)&&<small className="day-flags">{t.late&&<b className="late">Em atraso desde {shortDay(t.day)}</b>}{t.next&&<b>Entra hóspede {now?'hoje':'neste dia'}</b>}{t.waiting&&<span>Saída por fazer</span>}</small>}</span></>;
      return <li key={t.id} className={t.status==='done'?'done':undefined}>{canEdit?<button type="button" className="day-row" onClick={()=>setTask(t)}>{open}</button>:<div className="day-row">{open}</div>}
       {canEdit?<NativeSelect aria-label={`Estado: ${KIND_LABEL[t.kind].toLowerCase()} ${where}`} className={'day-state t-'+t.status} value={t.status} disabled={!!saving} onChange={e=>change(t,e.target.value as TaskStatus)}>{TASK_STATUSES.filter(s=>t.kind!=='cleaning'||s!=='waiting').map(s=><NativeSelectOption key={s} value={s}>{label[s]}</NativeSelectOption>)}</NativeSelect>:<em className={'day-state t-'+t.status}>{label[t.status]}</em>}</li>}}</DayList></section></div></div>}
  {viewing&&!form&&<ReservationDetails key={viewing} id={viewing} properties={properties} canEdit={canEdit} onClose={()=>setViewing('')} onEdit={r=>setForm({arrival:r.stays[0].arrival,edit:r})} onChanged={()=>load(true)}/>}
  {form&&<ReservationForm properties={properties} start={form} onClose={()=>{setForm(null);load(true)}} onSaved={()=>{setForm(null);setViewing('');load(true)}}/>}
  {task&&<TaskDialog start={task} properties={properties} people={data?.people||[]} onClose={()=>setTask(null)} onSaved={()=>{setTask(null);load(true)}}/>}
 </div>;
}
