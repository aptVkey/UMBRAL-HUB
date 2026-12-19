"use client";
import {memo,useEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {ChevronDown,ChevronLeft,ChevronRight,Hotel,Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {monthDays,monthLabel,monthOf,searchRooms,shiftMonth,type Day,type OccupancyProperty} from '@/lib/occupancy';

const ROW=38; // altura de cada quarto (igual à do CSS), para reservar o espaço dos que ainda não foram desenhados
const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
/** Um alojamento e os seus quartos. São centenas de quartos × 31 dias, por isso só se desenham os que estão perto da zona visível. */
const PropertyRows=memo(function PropertyRows({p,days,open,onToggle,root}:{p:OccupancyProperty,days:Day[],open:boolean,onToggle:(id:string)=>void,root:RefObject<HTMLDivElement|null>}){
 const ref=useRef<HTMLTableSectionElement>(null),[near,setNear]=useState(false);
 useEffect(()=>{if(near||!ref.current)return;const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting))setNear(true)},{root:root.current,rootMargin:'600px 0px'});o.observe(ref.current);return()=>o.disconnect()},[near,root]);
 return <tbody ref={ref}><tr className="occ-prop"><th colSpan={days.length+1} scope="rowgroup"><button type="button" aria-expanded={open} onClick={()=>onToggle(p.id)}><ChevronDown size={16}/><strong>{p.name}</strong><span>({p.units.length})</span></button></th></tr>
  {open&&(!p.units.length?<tr className="occ-none"><td colSpan={days.length+1}><span>Sem quartos na ficha. Adiciona-os em Alojamentos › Fichas, no separador Quartos.</span></td></tr>
   :near?p.units.map(u=><tr key={u.id} className="occ-room"><th scope="row" title={u.category?`${u.number} · ${u.category}`:u.number}><strong>{u.number}</strong>{u.category&&<small>{u.category}</small>}</th>{days.map(d=><td key={d.day} className={d.today?'today':undefined}/>)}</tr>)
   :<tr aria-hidden="true"><td colSpan={days.length+1} style={{height:p.units.length*ROW}}/></tr>)}</tbody>;
});
export default function OccupancyMap(){
 const [properties,setProperties]=useState<OccupancyProperty[]|null>(null),[error,setError]=useState(''),[month,setMonth]=useState(()=>monthOf(new Date())),[closed,setClosed]=useState<Set<string>>(new Set()),[query,setQuery]=useState('');
 const scroller=useRef<HTMLDivElement>(null);
 async function load(quiet=false){if(!quiet)setError('');try{const r=await fetch('/api/reservations/rooms',{cache:'no-store'});const d:{properties?:OccupancyProperty[],error?:string}=await r.json();if(!r.ok||!d.properties)throw Error(d.error);setProperties(d.properties);setError('')}catch(e){if(!quiet)setError(e instanceof Error&&e.message?e.message:'Não foi possível carregar os quartos.')}}
 // Ao voltar ao separador do browser, apanha o que entretanto mudou nas fichas.
 useEffect(()=>{load();const back=()=>{if(document.visibilityState==='visible')load(true)};document.addEventListener('visibilitychange',back);return()=>document.removeEventListener('visibilitychange',back)},[]);
 const days=useMemo(()=>monthDays(month),[month]),shown=useMemo(()=>searchRooms(properties||[],query),[properties,query]);
 // Em ecrãs estreitos o mês não cabe: começa no dia de hoje.
 const ready=!!properties;useEffect(()=>{const s=scroller.current,t=s?.querySelector<HTMLElement>('th.today'),first=s?.querySelector<HTMLElement>('thead th');if(s&&first)s.scrollLeft=t?t.offsetLeft-first.offsetWidth-t.offsetWidth:0},[month,ready]);
 const toggle=useRef((id:string)=>setClosed(s=>{const n=new Set(s);if(!n.delete(id))n.add(id);return n})).current;
 const rooms=shown.reduce((n,p)=>n+p.units.length,0),allClosed=!!shown.length&&shown.every(p=>closed.has(p.id)),now=monthOf(new Date()),isNow=now.y===month.y&&now.m===month.m;
 return <div className="occ">
  <div className="page-heading"><div><div className="eyebrow">RESERVAS</div><h1>Mapa de Ocupação</h1><p>Os quartos de todos os alojamentos, dia a dia. Os quartos vêm das fichas dos alojamentos.</p></div>
   <div className="occ-month"><button type="button" aria-label="Mês anterior" onClick={()=>setMonth(m=>shiftMonth(m,-1))}><ChevronLeft size={18}/></button><strong aria-live="polite">{monthLabel(month)}</strong><button type="button" aria-label="Mês seguinte" onClick={()=>setMonth(m=>shiftMonth(m,1))}><ChevronRight size={18}/></button><Button variant="outline" disabled={isNow} onClick={()=>setMonth(now)}>Hoje</Button></div></div>
  {error?<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={()=>load()}>Tentar novamente</Button></div>:!properties?<div className="loading-list" role="status" aria-label="A carregar o mapa"><Skeleton className="h-12"/><Skeleton className="h-96"/></div>
  :!properties.length?<Empty className="main-empty"><EmptyHeader><EmptyMedia className="empty-hotel"><Hotel size={34}/></EmptyMedia><EmptyTitle>Ainda não há alojamentos</EmptyTitle><EmptyDescription>Os alojamentos que registares em Alojamentos › Fichas aparecem aqui com os seus quartos.</EmptyDescription></EmptyHeader></Empty>:<>
  <div className="occ-tools"><div className="bar-search"><Search size={14}/><Input aria-label="Pesquisar alojamento ou quarto" value={query} placeholder="Pesquisar alojamento ou quarto" onChange={e=>setQuery(e.target.value)}/></div><span>{plural(shown.length,'alojamento','alojamentos')} · {plural(rooms,'quarto','quartos')}</span><Button variant="ghost" disabled={!shown.length||!!query.trim()} onClick={()=>setClosed(allClosed?new Set():new Set(shown.map(p=>p.id)))}>{allClosed?'Abrir todos':'Fechar todos'}</Button></div>
  <div className="occ-scroll" ref={scroller} tabIndex={0} role="region" aria-label={`Mapa de ocupação, ${monthLabel(month)}`}>{shown.length?<table><colgroup><col className="occ-col"/>{days.map(d=><col key={d.day}/>)}</colgroup><thead><tr><th scope="col">Alojamento / Quarto</th>{days.map(d=><th key={d.day} scope="col" className={[d.weekend&&'weekend',d.today&&'today'].filter(Boolean).join(' ')||undefined} aria-current={d.today?'date':undefined}><small>{d.letter}</small><span>{d.day}</span></th>)}</tr></thead>
   {shown.map(p=><PropertyRows key={p.id} p={p} days={days} root={scroller} open={!!query.trim()||!closed.has(p.id)} onToggle={toggle}/>)}</table>:<p className="occ-empty">Nenhum alojamento ou quarto corresponde à pesquisa.</p>}</div>
  <div className="occ-legend"><span><i className="stay"/>Check-in / Estadia</span><span><i className="out"/>Check-out</span><span><i className="turn"/>Check-out + Check-in</span><span><i/>Livre</span><p>Ainda não há reservas no Hub, por isso todos os quartos aparecem livres.</p></div></>}
 </div>;
}
