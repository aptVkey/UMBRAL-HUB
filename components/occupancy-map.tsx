"use client";
import {memo,useEffect,useMemo,useRef,useState,type CSSProperties,type RefObject} from 'react';
import {toast} from 'sonner';
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Hotel,List,Maximize2,Minimize2,Plus,Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {RangePicker} from '@/components/range-picker';
import {hoverKey,ReservationHover} from '@/components/reservation-hover';
import {ReservationList} from '@/components/reservation-list';
import {ReservationDetails,ReservationForm,type ReservationStart} from '@/components/reservation-dialog';
import {byRoom,dayOf,daysBetween,monthSpans,searchRooms,windowOf,windowStart,type Booked,type Day,type OccupancyProperty} from '@/lib/occupancy';
import {addDays,holdsRoom,localDay,nightsBetween,shortDay,STATUS_LABEL,type Reservation,type SlimReservation} from '@/lib/reservation';

const MAX_DAYS=92;
/** Datas à vista: a partir de `from` (vazio é hoje) até `to`, excluído (vazio é um mês). `offset` conta os passos dados com as setas. */
type View={from:string,to:string,offset:number};
const TODAY:View={from:'',to:'',offset:0};
const ROW=38; // altura de cada quarto (igual à do CSS), para reservar o espaço dos que ainda não foram desenhados
const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
const about=(r:SlimReservation)=>`${r.guest}, ${shortDay(r.arrival)} a ${shortDay(r.departure)} (${STATUS_LABEL[r.status].toLowerCase()})`;
/** Um dia de um quarto. Cada estadia é uma barra contínua, desenhada a partir do seu primeiro dia visível: começa a meio do dia de entrada e acaba a meio do dia de saída, por isso a tarde do dia de saída fica livre para outra entrada. */
function DayCell({d,i,total,list,onOpen}:{d:Day,i:number,total:number,list?:SlimReservation[],onOpen:(id:string)=>void}){
 const {stay,out}=dayOf(list,d.iso),today=(d.today?' today':'')+(d.first?' first':'');
 const starts=!!stay&&(stay.arrival===d.iso||i===0),cutLeft=!!stay&&stay.arrival<d.iso;
 let bar=null;
 if(stay&&starts){const from=cutLeft?0:.5,end=nightsBetween(d.iso,stay.departure)+.5,cutRight=end>total-i,to=Math.min(end,total-i);
  bar=<button type="button" className={'occ-bar s-'+stay.status+(cutLeft?' cut-l':'')+(cutRight?' cut-r':'')} style={{'--x':from,'--w':to-from} as CSSProperties} data-r={hoverKey(stay)} aria-label={`${stay.arrival===d.iso?'Check-in':'Estadia'}: ${about(stay)}`} onClick={()=>onOpen(stay.id)}><span>{stay.guest}</span></button>}
 return <td className={(stay?'stay':'free')+(out?' out':'')+today}>{(bar||(stay&&out))&&<div className="occ-in">{bar}{stay&&out&&<i className="occ-turn" title="Saída e entrada no mesmo dia"/>}</div>}</td>;
}
/** Um alojamento e os seus quartos. São centenas de quartos × 31 dias, por isso só se desenham os que estão perto da zona visível. */
const PropertyRows=memo(function PropertyRows({p,eager,days,open,booked,onToggle,onOpen,onFree,root}:{p:OccupancyProperty,/** Os primeiros aparecem logo, sem esperar. */eager:boolean,days:Day[],open:boolean,booked?:Map<string,SlimReservation[]>,onToggle:(id:string)=>void,onOpen:(id:string)=>void,onFree?:(propertyId:string,unitId:string,day:string)=>void,root:RefObject<HTMLDivElement|null>}){
 const ref=useRef<HTMLTableSectionElement>(null),[near,setNear]=useState(eager);
 useEffect(()=>{if(near||!ref.current)return;const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting))setNear(true)},{root:root.current,rootMargin:'600px 0px'});o.observe(ref.current);return()=>o.disconnect()},[near,root]);
 return <tbody ref={ref}><tr className="occ-prop"><th colSpan={days.length+1} scope="rowgroup"><button type="button" aria-expanded={open} onClick={()=>onToggle(p.id)}><ChevronDown size={16}/><strong>{p.name}</strong><span>({p.units.length})</span></button></th></tr>
  {open&&(!p.units.length?<tr className="occ-none"><td colSpan={days.length+1}><span>Sem quartos na ficha. Adiciona-os em Alojamentos › Fichas, no separador Quartos.</span></td></tr>
   :near?p.units.map(u=><tr key={u.id} className="occ-room" onClick={onFree&&(e=>{const t=e.target as HTMLElement,cell=t.closest('button')?null:t.closest('td.free') as HTMLTableCellElement|null;if(cell)onFree(p.id,u.id,days[cell.cellIndex-1].iso)})}><th scope="row" title={u.category?`${u.number} · ${u.category}`:u.number}><strong>{u.number}</strong>{u.category&&<small>{u.category}</small>}</th>{days.map((d,i)=><DayCell key={d.iso} d={d} i={i} total={days.length} list={booked?.get(u.id)} onOpen={onOpen}/>)}</tr>)
   :<tr aria-hidden="true"><td colSpan={days.length+1} style={{height:p.units.length*ROW}}/></tr>)}</tbody>;
});
const NONE:Booked=new Map();
export default function OccupancyMap({canEdit}:{canEdit:boolean}){
 const [properties,setProperties]=useState<OccupancyProperty[]|null>(null),[error,setError]=useState(''),[today,setToday]=useState(()=>localDay()),[view,setView]=useState<View>(TODAY),[closed,setClosed]=useState<Set<string>>(new Set()),[query,setQuery]=useState('');
 const [bookings,setBookings]=useState<{key:string,list:SlimReservation[]}|null>(null),[bookingError,setBookingError]=useState(''),[form,setForm]=useState<ReservationStart|null>(null),[viewing,setViewing]=useState(''),[showOff,setShowOff]=useState(false),[mode,setMode]=useState<'map'|'list'>('map'),[changes,setChanges]=useState(0),[full,setFull]=useState(false);
 const scroller=useRef<HTMLDivElement>(null),base=view.from||today,size=view.to?nightsBetween(base,view.to):0,from=size?addDays(base,size*view.offset):windowStart(base,view.offset),to=size?addDays(from,size):windowStart(base,view.offset+1),wanted=useRef(from);
 async function load(quiet=false){if(!quiet)setError('');try{const r=await fetch('/api/reservations/rooms',{cache:'no-store'});const d:{properties?:OccupancyProperty[],error?:string}=await r.json();if(!r.ok||!d.properties)throw Error(d.error);setProperties(d.properties);setError('')}catch(e){if(!quiet)setError(e instanceof Error&&e.message?e.message:'Não foi possível carregar os quartos.')}}
 // Se as datas mudarem enquanto se espera pela resposta, essa resposta já não interessa.
 async function loadBookings(quiet=false){const key=from;wanted.current=key;if(!quiet)setBookingError('');try{const r=await fetch(`/api/reservations?from=${key}&to=${to}`,{cache:'no-store'});const d:{reservations?:SlimReservation[],error?:string}=await r.json();if(!r.ok||!d.reservations)throw Error(d.error);if(wanted.current===key){setBookings({key,list:d.reservations});setBookingError('')}}catch(e){if(!quiet&&wanted.current===key)setBookingError(e instanceof Error&&e.message&&!(e instanceof TypeError)?e.message:'Não foi possível carregar as reservas.')}}
 useEffect(()=>{load()},[]);
 // Ao voltar ao separador do browser, apanha o que entretanto mudou nas fichas e nas reservas.
 useEffect(()=>{loadBookings();const back=()=>{if(document.visibilityState==='visible'){load(true);loadBookings(true)}};document.addEventListener('visibilitychange',back);return()=>document.removeEventListener('visibilitychange',back)},[from]);
 // Com o mapa aberto à meia-noite, o primeiro dia passa a ser o novo dia.
 useEffect(()=>{const check=()=>setToday(localDay()),t=setInterval(check,60000);document.addEventListener('visibilitychange',check);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',check)}},[]);
 // Ecrã inteiro: o painel tapa o Hub e a página pede o ecrã todo ao browser. É a página que o pede, e não o painel, para as janelas das reservas continuarem a abrir por cima. Onde o browser não o permite (iPhone), o painel ocupa a janela.
 useEffect(()=>{if(!full)return;let on=true;const leave=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})};
  document.documentElement.requestFullscreen?.().then(()=>{if(!on)leave()}).catch(()=>{});
  const change=()=>{if(!document.fullscreenElement)setFull(false)},key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented)setFull(false)};
  document.addEventListener('fullscreenchange',change);document.addEventListener('keydown',key);
  return()=>{on=false;document.removeEventListener('fullscreenchange',change);document.removeEventListener('keydown',key);leave()}},[full]);
 const loaded=bookings?.key===from,booked=useMemo(()=>loaded?byRoom(bookings!.list):NONE,[bookings,loaded]);
 // Reservas em quartos que já saíram da ficha (ou de um alojamento inativo): não têm linha no mapa, mas não podem desaparecer.
 const lost=useMemo(()=>{if(!loaded||!properties)return [];const units=new Set(properties.flatMap(p=>p.units.map(u=>u.id)));return bookings!.list.filter((r,i,l)=>holdsRoom(r.status)&&!units.has(r.unitId)&&l.findIndex(x=>x.id===r.id&&!units.has(x.unitId)&&holdsRoom(x.status))===i)},[bookings,loaded,properties]);
 // Canceladas e não comparências não ocupam quartos, mas têm de se poder consultar.
 const off=useMemo(()=>loaded?bookings!.list.filter((r,i,l)=>!holdsRoom(r.status)&&l.findIndex(x=>x.id===r.id&&x.status===r.status)===i):[],[bookings,loaded]),busyRooms=loaded?bookings!.list.filter(r=>holdsRoom(r.status)):[],count=new Set(busyRooms.map(r=>r.id)).size;
 const open=useRef((id:string)=>setViewing(id)).current,free=useRef((propertyId:string,unitId:string,arrival:string)=>setForm({propertyId,unitId,arrival})).current;
 /** Abre a edição a partir da tabela. Se a reserva tiver alojamentos fora do acesso desta pessoa, mostra só os detalhes. */
 async function edit(id:string){try{const r=await fetch(`/api/reservations/${id}`,{cache:'no-store'});const d:{reservation?:Reservation,error?:string}=await r.json();if(!r.ok||!d.reservation)throw Error(d.error);if(d.reservation.hidden)setViewing(id);else setForm({arrival:d.reservation.stays[0].arrival,edit:d.reservation})}catch(e){toast.error(e instanceof Error&&e.message&&!(e instanceof TypeError)?e.message:'Não foi possível abrir a reserva.')}}
 function saved(r:Reservation){setForm(null);setViewing('');setChanges(n=>n+1);if(mode==='list'){loadBookings(true);return}setClosed(s=>{const n=new Set(s);r.stays.forEach(x=>n.delete(x.propertyId));return n});if(!r.stays.some(x=>x.departure>=from&&x.arrival<to))setView({...TODAY,offset:windowOf(today,r.stays[0].arrival)});else loadBookings()}
 const days=useMemo(()=>daysBetween(from,to,today),[from,to,today]),months=useMemo(()=>monthSpans(days),[days]),period=`${shortDay(from)} a ${shortDay(addDays(to,-1))}`,shown=useMemo(()=>searchRooms(properties||[],query),[properties,query]);
 // Em ecrãs estreitos nem todos os dias cabem: volta sempre ao primeiro.
 useEffect(()=>{if(scroller.current)scroller.current.scrollLeft=0},[from]);
 const toggle=useRef((id:string)=>setClosed(s=>{const n=new Set(s);if(!n.delete(id))n.add(id);return n})).current;
 const rooms=shown.reduce((n,p)=>n+p.units.length,0),allClosed=!!shown.length&&shown.every(p=>closed.has(p.id)),isNow=!view.from&&!view.offset,step=size?plural(size,'dia','dias'):'um mês',move=(by:number)=>setView(v=>({...v,offset:v.offset+by}));
 return <div className="occ">
  <div className="page-heading"><div><div className="eyebrow">RESERVAS</div><h1>{mode==='map'?'Mapa de Ocupação':'Lista de Reservas'}</h1><p>{mode==='map'?<>Todos os quartos, dia a dia.{canEdit&&' Clica num dia livre para reservar.'}</>:'Todas as reservas, com as próximas chegadas primeiro.'}</p></div>
   <div className="occ-actions"><div className="occ-switch" role="group" aria-label="Ver como"><button type="button" aria-pressed={mode==='map'} onClick={()=>setMode('map')}><CalendarDays size={16}/> Mapa</button><button type="button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}><List size={16}/> Lista</button></div>{canEdit&&<Button className="primary-btn" disabled={!properties?.length} onClick={()=>setForm({arrival:mode==='list'||from<=today?today:from})}><Plus/> Nova reserva</Button>}</div></div>
  {mode==='list'&&<ReservationList canEdit={canEdit&&!!properties} refresh={changes} onOpen={open} onEdit={edit}/>}
  {mode==='map'&&<div className={'occ-panel'+(full?' full':'')}>{bookingError&&!error&&<div className="error-banner" role="alert">{bookingError} Até lá, o mapa não mostra os quartos ocupados.<Button variant="outline" onClick={()=>loadBookings()}>Tentar novamente</Button></div>}
  {!!lost.length&&<div className="occ-lost" role="status"><strong>{plural(lost.length,'reserva está num quarto que já não aparece nas fichas','reservas estão em quartos que já não aparecem nas fichas')}:</strong>{lost.map(r=><button key={r.id} type="button" onClick={()=>setViewing(r.id)}>#{r.number} {r.guest} ({r.unitNumber})</button>)}</div>}
  {error?<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={()=>load()}>Tentar novamente</Button></div>:!properties?<div className="loading-list" role="status" aria-label="A carregar o mapa"><Skeleton className="h-12"/><Skeleton className="h-96"/></div>
  :!properties.length?<Empty className="main-empty"><EmptyHeader><EmptyMedia className="empty-hotel"><Hotel size={34}/></EmptyMedia><EmptyTitle>Ainda não há alojamentos</EmptyTitle><EmptyDescription>Os alojamentos que registares em Alojamentos › Fichas aparecem aqui com os seus quartos.</EmptyDescription></EmptyHeader></Empty>:<>
  <div className="occ-tools"><div className="bar-search"><Search size={14}/><Input aria-label="Pesquisar alojamento ou quarto" value={query} placeholder="Pesquisar alojamento ou quarto" onChange={e=>setQuery(e.target.value)}/></div><span>{plural(shown.length,'alojamento','alojamentos')} · {plural(rooms,'quarto','quartos')}</span><div className="occ-month"><button type="button" aria-label={`Recuar ${step}`} title={`Recuar ${step}`} onClick={()=>move(-1)}><ChevronLeft size={18}/></button><RangePicker from={from} to={addDays(to,-1)} max={MAX_DAYS} onChange={(a,b)=>setView({from:a,to:addDays(b,1),offset:0})} startLabel={d=>`Ver um mês a partir de ${d}`} onStart={a=>setView({from:a,to:'',offset:0})}/><button type="button" aria-label={`Avançar ${step}`} title={`Avançar ${step}`} onClick={()=>move(1)}><ChevronRight size={18}/></button><Button variant="outline" disabled={isNow} onClick={()=>setView(TODAY)}>Hoje</Button></div><Button variant="ghost" disabled={!shown.length||!!query.trim()} onClick={()=>setClosed(allClosed?new Set():new Set(shown.map(p=>p.id)))}>{allClosed?'Abrir todos':'Fechar todos'}</Button><Button variant="outline" className="occ-full" aria-label={full?'Sair do ecrã inteiro':'Ver o mapa em ecrã inteiro'} title={full?'Sair do ecrã inteiro (Esc)':'Ver o mapa em ecrã inteiro'} onClick={()=>setFull(v=>!v)}>{full?<Minimize2/>:<Maximize2/>}<span>{full?'Sair do ecrã inteiro':'Ecrã inteiro'}</span></Button></div>
  <div className={'occ-scroll'+(canEdit&&loaded?' can':'')+(loaded?'':' wait')} aria-busy={!loaded&&!bookingError} ref={scroller} tabIndex={0} role="region" aria-label={`Mapa de ocupação, ${period}`}>{shown.length?<table style={{'--days':days.length} as CSSProperties}><colgroup><col className="occ-col"/>{days.map(d=><col key={d.iso}/>)}</colgroup><thead><tr className="occ-months"><th scope="col" rowSpan={2}>Alojamento / Quarto</th>{months.map(m=><th key={m.key} scope="colgroup" colSpan={m.span} aria-label={m.label}><span>{m.span>3?m.label:m.short}</span></th>)}</tr><tr>{days.map(d=><th key={d.iso} scope="col" className={[d.first&&'first',d.weekend&&'weekend',d.today&&'today'].filter(Boolean).join(' ')||undefined} aria-current={d.today?'date':undefined}><small>{d.letter}</small><span>{d.day}</span></th>)}</tr></thead>
   {shown.map((p,i)=><PropertyRows key={p.id} p={p} eager={i<3} days={days} root={scroller} booked={booked.get(p.id)} onOpen={open} onFree={canEdit&&loaded?free:undefined} open={!!query.trim()||!closed.has(p.id)} onToggle={toggle}/>)}</table>:<p className="occ-empty">Nenhum alojamento ou quarto corresponde à pesquisa.</p>}</div>
  <div className="occ-legend"><span><i className="s-pending"/>Por confirmar</span><span><i className="s-confirmed"/>Confirmada</span><span><i className="s-checked_in"/>Check-in feito</span><span><i className="s-checked_out"/>Check-out feito</span><span><i className="turn"/>Saída e entrada</span><p aria-live="polite">{loaded?count?`${plural(count,'reserva','reservas')} nestes dias`+(busyRooms.length>count?` · ${plural(new Set(busyRooms.map(r=>r.id+r.unitId)).size,'quarto reservado','quartos reservados')}`:''):'Ainda não há reservas nestes dias.':bookingError?'':'A carregar as reservas…'}</p></div>
  {!!off.length&&<div className="occ-off"><button type="button" aria-expanded={showOff} onClick={()=>setShowOff(v=>!v)}><ChevronDown size={15}/>{plural(off.length,'cancelada ou não compareceu','canceladas ou não compareceram')} nestes dias</button>{showOff&&<div>{off.map(r=><button key={r.id+r.status} type="button" onClick={()=>setViewing(r.id)}>#{r.number} {r.guest}, {shortDay(r.arrival)} a {shortDay(r.departure)} ({STATUS_LABEL[r.status].toLowerCase()})</button>)}</div>}</div>}<ReservationHover root={scroller} list={loaded?bookings!.list:[]} propertyName={id=>properties.find(p=>p.id===id)?.name||''}/></>}</div>}
  {viewing&&!form&&<ReservationDetails key={viewing} id={viewing} properties={properties||[]} canEdit={canEdit} onClose={()=>setViewing('')} onEdit={r=>setForm({arrival:r.stays[0].arrival,edit:r})} onChanged={()=>{loadBookings(true);setChanges(n=>n+1)}}/>}
  {form&&properties&&<ReservationForm properties={properties} start={form} onClose={()=>{setForm(null);loadBookings(true);setChanges(n=>n+1)}} onSaved={saved}/>}
 </div>;
}
