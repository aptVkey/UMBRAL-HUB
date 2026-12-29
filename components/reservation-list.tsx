"use client";
import {useEffect,useRef,useState} from 'react';
import {ArrowDown,CalendarX2,ChevronLeft,ChevronRight,LoaderCircle,Pencil,Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {RangePicker} from '@/components/range-picker';
import {euro} from '@/lib/collab';
import {pageList} from '@/lib/page-list';
import {nightsBetween,peopleLabel,shortDay,STATUS_LABEL,STATUSES,type ListedReservation,type ListQuery} from '@/lib/reservation';

const plural=(n:number,one:string,many:string)=>`${n.toLocaleString('pt-PT')} ${n===1?one:many}`;
/** "201AV, 202AV e mais 18" */
const units=(l:string[])=>l.length<5?l.join(', '):`${l.slice(0,3).join(', ')} e mais ${l.length-3}`;
const full=(iso:string)=>`${shortDay(iso)} ${iso.slice(0,4)}`;
/** As reservas em tabela, uma por linha. A pesquisa e os filtros correm no servidor, porque a lista não para de crescer. */
export function ReservationList({canEdit,refresh,onOpen,onEdit}:{canEdit:boolean,/** Muda quando uma reserva é criada ou alterada. */refresh:number,onOpen:(id:string)=>void,onEdit:(id:string)=>Promise<void>}){
 const [query,setQuery]=useState(''),[status,setStatus]=useState<ListQuery['status']>(''),[range,setRange]=useState({from:'',to:''}),[sort,setSort]=useState<ListQuery['sort']>('next');
 const [data,setData]=useState<{list:ListedReservation[],total:number}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[opening,setOpening]=useState(''),ticket=useRef(0),lastQuery=useRef(''),top=useRef<HTMLDivElement>(null);
 const [page,setPage]=useState(1),[size,setSize]=useState(20);
 const filtered=!!(query.trim()||status||range.from);
 async function load(){const mine=++ticket.current;setBusy(true);setError('');
  try{const r=await fetch('/api/reservations/list',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,status,...range,sort,offset:(page-1)*size,limit:size} satisfies ListQuery)});const d:{list?:ListedReservation[],total?:number,error?:string}=await r.json();if(!r.ok||!d.list)throw Error(d.error);
   if(mine!==ticket.current)return;
   // A última página pode ficar vazia depois de uma alteração: volta à anterior.
   if(!d.list.length&&page>1){setPage(page-1);return}
   setData({list:d.list,total:d.total||0})}
  catch(e){if(mine===ticket.current)setError(e instanceof Error&&e.message&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:'Não foi possível carregar as reservas.')}
  finally{if(mine===ticket.current)setBusy(false)}}
 // Ao escrever, espera um instante; nos outros filtros, ao mudar de página ou depois de uma alteração responde logo.
 useEffect(()=>{const typing=lastQuery.current!==query;lastQuery.current=query;const t=setTimeout(load,typing?250:0);return()=>clearTimeout(t)},[query,status,range,sort,page,size,refresh]);
 /** Qualquer filtro novo volta à primeira página. */
 const from1=(change:()=>void)=>{change();setPage(1)};
 const pages=Math.max(1,Math.ceil((data?.total||0)/size)),goTo=(p:number)=>{setPage(Math.min(Math.max(1,p),pages));top.current?.scrollIntoView({block:'start',behavior:'smooth'})};
 async function edit(id:string){setOpening(id);try{await onEdit(id)}finally{setOpening('')}}
 const order=(key:ListQuery['sort'],label:string,hint:string)=><button type="button" aria-pressed={sort===key} title={hint} onClick={()=>from1(()=>setSort(key))}>{label}{sort===key&&<ArrowDown size={13}/>}</button>;
 return <div className="rsv-list" ref={top}>
  <div className="occ-tools"><div className="bar-search"><Search size={14}/><Input aria-label="Pesquisar reservas" value={query} maxLength={120} placeholder="Cliente, quarto, voucher ou fatura" onChange={e=>from1(()=>setQuery(e.target.value))}/></div>
   <Select value={status||'all'} onValueChange={v=>from1(()=>setStatus(v==='all'?'':v as ListQuery['status']))}><SelectTrigger aria-label="Filtrar por estado" className="rsv-filter"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todos os estados</SelectItem>{STATUSES.map(s=><SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent></Select>
   <RangePicker from={range.from} to={range.to} max={731} placeholder="Filtrar por datas" startLabel={d=>`Tudo a partir de ${d}`} onChange={(from,to)=>from1(()=>setRange({from,to}))} onStart={from=>from1(()=>setRange({from,to:''}))} onClear={()=>from1(()=>setRange({from:'',to:''}))}/></div>
  {error&&<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>}
  {!data?!error&&<div className="loading-list" role="status" aria-label="A carregar as reservas"><Skeleton className="h-12"/><Skeleton className="h-96"/></div>
  :!data.list.length?<Empty className="main-empty"><EmptyHeader><EmptyMedia variant="icon"><CalendarX2/></EmptyMedia><EmptyTitle>{filtered?'Nenhuma reserva encontrada':'Ainda não há reservas'}</EmptyTitle><EmptyDescription>{filtered?'Experimenta outra pesquisa ou retira os filtros.':'As reservas que criares aparecem aqui.'}</EmptyDescription></EmptyHeader>{filtered&&<Button variant="outline" onClick={()=>from1(()=>{setQuery('');setStatus('');setRange({from:'',to:''})})}>Limpar filtros</Button>}</Empty>
  :<><div className="rsv-table" aria-busy={busy}><table><thead><tr><th scope="col">{order('new','Número','Criadas mais recentemente primeiro')}</th><th scope="col">Cliente</th><th scope="col">Alojamento e quartos</th><th scope="col">{order('next','Datas','Próximas chegadas primeiro, depois as já terminadas')}</th><th scope="col">Pessoas</th><th scope="col">Estado</th><th scope="col">Fatura</th><th scope="col" className="num">Valor</th>{canEdit&&<th scope="col"><span className="sr-only">Ações</span></th>}</tr></thead>
   <tbody>{data.list.map(r=>{const n=nightsBetween(r.arrival,r.departure),total=r.places.reduce((a,p)=>a+p.units.length,0);return <tr key={r.id} onClick={()=>onOpen(r.id)}>
    <td className="c-number">#{r.number}</td>
    <td className="c-guest"><button type="button" onClick={e=>{e.stopPropagation();onOpen(r.id)}}>{r.guest}</button>{r.channel&&<small>{r.channel}</small>}</td>
    <td className="c-rooms">{r.places.length===1?<>{r.places[0].property}<small>{units(r.places[0].units)}</small></>:<>{r.places.length} alojamentos, {plural(total,'quarto','quartos')}<small>{r.places.map(p=>`${p.property} (${p.units.length})`).join(', ')}</small></>}</td>
    <td className="c-dates">{full(r.arrival)} <i aria-hidden="true">→</i><span className="sr-only">a</span> {full(r.departure)}<small>{plural(n,'noite','noites')}</small></td>
    <td className="c-people">{peopleLabel(r.adults,r.children)}</td>
    <td className="c-status">{r.statuses.map(s=><em key={s} className={'rsv-status s-'+s}>{STATUS_LABEL[s]}</em>)}</td>
    <td className="c-invoice">{r.invoice||<span className="rsv-none">Sem fatura</span>}{r.voucher&&<small>Voucher {r.voucher}</small>}</td>
    <td className="c-total num">{r.totalCents==null?<span className="rsv-none">Por indicar</span>:euro(r.totalCents,2)}</td>
    {canEdit&&<td className="c-edit"><button type="button" aria-label={`Editar a reserva #${r.number}`} title="Editar" disabled={!!opening} onClick={e=>{e.stopPropagation();edit(r.id)}}>{opening===r.id?<LoaderCircle size={16} className="spin"/>:<Pencil size={16}/>}</button></td>}</tr>})}</tbody></table></div>
   {data.total>20?<nav className="review-pager ecom-pager" aria-label="Paginação das reservas"><span className="review-pager-info"><span aria-live="polite">A mostrar {(page-1)*size+1}–{Math.min(page*size,data.total)} de {plural(data.total,'reserva','reservas')}</span>
      <select className="native-select ecom-page-size" aria-label="Reservas por página" value={size} onChange={e=>from1(()=>setSize(Number(e.target.value)))}>{[20,50,100].map(n=><option key={n} value={n}>{n} por página</option>)}</select></span>
     {pages>1&&<div className="review-pager-pages"><Button variant="outline" size="sm" disabled={page===1} onClick={()=>goTo(page-1)}><ChevronLeft/> Anterior</Button>{pageList(page,pages).map((p,i)=>p==='…'?<span key={'gap'+i} className="review-pager-gap">…</span>:<Button key={p} size="sm" variant={p===page?'default':'outline'} className={p===page?'primary-btn':''} aria-current={p===page?'page':undefined} aria-label={'Página '+p} onClick={()=>goTo(p)}>{p}</Button>)}<Button variant="outline" size="sm" disabled={page===pages} onClick={()=>goTo(page+1)}>Seguinte <ChevronRight/></Button></div>}</nav>
   :<p className="rsv-more" aria-live="polite">{plural(data.total,'reserva','reservas')}</p>}</>}
 </div>;
}
