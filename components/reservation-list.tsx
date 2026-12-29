"use client";
import {useEffect,useRef,useState} from 'react';
import {ArrowDown,CalendarX2,LoaderCircle,Pencil,Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {RangePicker} from '@/components/range-picker';
import {euro} from '@/lib/collab';
import {nightsBetween,peopleLabel,shortDay,STATUS_LABEL,STATUSES,type ListedReservation,type ListQuery} from '@/lib/reservation';

const plural=(n:number,one:string,many:string)=>`${n.toLocaleString('pt-PT')} ${n===1?one:many}`;
/** "201AV, 202AV e mais 18" */
const units=(l:string[])=>l.length<5?l.join(', '):`${l.slice(0,3).join(', ')} e mais ${l.length-3}`;
const full=(iso:string)=>`${shortDay(iso)} ${iso.slice(0,4)}`;
/** As reservas em tabela, uma por linha. A pesquisa e os filtros correm no servidor, porque a lista não para de crescer. */
export function ReservationList({canEdit,refresh,onOpen,onEdit}:{canEdit:boolean,/** Muda quando uma reserva é criada ou alterada. */refresh:number,onOpen:(id:string)=>void,onEdit:(id:string)=>Promise<void>}){
 const [query,setQuery]=useState(''),[status,setStatus]=useState<ListQuery['status']>(''),[range,setRange]=useState({from:'',to:''}),[sort,setSort]=useState<ListQuery['sort']>('next');
 const [data,setData]=useState<{list:ListedReservation[],total:number}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[opening,setOpening]=useState(''),ticket=useRef(0),last=useRef({query:'',rows:0});
 const filtered=!!(query.trim()||status||range.from);
 async function load(offset:number,limit=50){const mine=++ticket.current;setBusy(true);setError('');
  try{const r=await fetch('/api/reservations/list',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,status,...range,sort,offset,limit} satisfies ListQuery)});const d:{list?:ListedReservation[],total?:number,error?:string}=await r.json();if(!r.ok||!d.list)throw Error(d.error);
   if(mine!==ticket.current)return;setData(old=>{const list=offset&&old?[...old.list,...d.list!.filter(x=>!old.list.some(y=>y.id===x.id))]:d.list!;last.current.rows=list.length;return {list,total:d.total||0}})}
  catch(e){if(mine===ticket.current)setError(e instanceof Error&&e.message&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:'Não foi possível carregar as reservas.')}
  finally{if(mine===ticket.current)setBusy(false)}}
 // Ao escrever, espera um instante; nos outros filtros responde logo.
 useEffect(()=>{const typing=last.current.query!==query;last.current.query=query;const t=setTimeout(()=>load(0),typing?250:0);return()=>clearTimeout(t)},[query,status,range,sort]);
 // Depois de uma alteração, recarrega as linhas que já estavam à vista.
 const first=useRef(true);useEffect(()=>{if(first.current){first.current=false;return}load(0,Math.min(200,Math.max(50,last.current.rows)))},[refresh]);
 async function edit(id:string){setOpening(id);try{await onEdit(id)}finally{setOpening('')}}
 const order=(key:ListQuery['sort'],label:string,hint:string)=><button type="button" aria-pressed={sort===key} title={hint} onClick={()=>setSort(key)}>{label}{sort===key&&<ArrowDown size={13}/>}</button>;
 return <div className="rsv-list">
  <div className="occ-tools"><div className="bar-search"><Search size={14}/><Input aria-label="Pesquisar reservas" value={query} maxLength={120} placeholder="Cliente, quarto, voucher ou fatura" onChange={e=>setQuery(e.target.value)}/></div>
   <Select value={status||'all'} onValueChange={v=>setStatus(v==='all'?'':v as ListQuery['status'])}><SelectTrigger aria-label="Filtrar por estado" className="rsv-filter"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todos os estados</SelectItem>{STATUSES.map(s=><SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent></Select>
   <RangePicker from={range.from} to={range.to} max={731} placeholder="Filtrar por datas" startLabel={d=>`Tudo a partir de ${d}`} onChange={(from,to)=>setRange({from,to})} onStart={from=>setRange({from,to:''})} onClear={()=>setRange({from:'',to:''})}/></div>
  {error&&<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={()=>load(0)}>Tentar novamente</Button></div>}
  {!data?!error&&<div className="loading-list" role="status" aria-label="A carregar as reservas"><Skeleton className="h-12"/><Skeleton className="h-96"/></div>
  :!data.list.length?<Empty className="main-empty"><EmptyHeader><EmptyMedia variant="icon"><CalendarX2/></EmptyMedia><EmptyTitle>{filtered?'Nenhuma reserva encontrada':'Ainda não há reservas'}</EmptyTitle><EmptyDescription>{filtered?'Experimenta outra pesquisa ou retira os filtros.':'As reservas que criares aparecem aqui.'}</EmptyDescription></EmptyHeader>{filtered&&<Button variant="outline" onClick={()=>{setQuery('');setStatus('');setRange({from:'',to:''})}}>Limpar filtros</Button>}</Empty>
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
   <div className="rsv-more"><p aria-live="polite">{data.list.length<data.total?`${data.list.length} de ${plural(data.total,'reserva','reservas')}`:plural(data.total,'reserva','reservas')}</p>{data.list.length<data.total&&<Button variant="outline" disabled={busy} onClick={()=>load(data.list.length)}>{busy&&<LoaderCircle className="spin"/>}Mostrar mais</Button>}</div></>}
 </div>;
}
