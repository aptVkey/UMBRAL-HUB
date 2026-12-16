"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {TableProperties,CalendarRange,ConciergeBell,SprayCan,Users,Tags,Receipt,PlugZap,Search,ChevronLeft,ChevronRight,LogIn,LogOut,House,BedDouble,Info,Database,RefreshCw,CircleCheck,CircleDashed} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {Skeleton} from '@/components/ui/skeleton';
import {RES_STATUSES,RES_STATUS_LABEL,ROOM_STATUSES,ROOM_STATUS_LABEL,DATE_FIELDS,PLANNING_DAYS,addDays,nightsBetween,fmtMoney,fmtDay,paxOf,type Reservation,type PlanningBar,type PmsUnit,type HousekeepingRoom,type GuestRow,type SyncRun,type DateField} from '@/lib/pms';

type Prop={id:string,name:string,units:number};
type Base={properties:Prop[],today:string,can:{edit:boolean,admin:boolean}};
const SUBTABS=[
 {id:'reservations',label:'Reservas',icon:TableProperties},
 {id:'planning',label:'Planning',icon:CalendarRange},
 {id:'frontdesk',label:'Receção',icon:ConciergeBell},
 {id:'housekeeping',label:'Governanta',icon:SprayCan},
 {id:'guests',label:'Hóspedes',icon:Users},
 {id:'rates',label:'Tarifas e Disponibilidade',icon:Tags},
 {id:'billing',label:'Faturação',icon:Receipt},
 {id:'sync',label:'Integração Host',icon:PlugZap},
] as const;
type SubTab=typeof SUBTABS[number]['id'];

async function get(params:Record<string,string|number>){
 const sp=new URLSearchParams(Object.entries(params).map(([k,v])=>[k,String(v)]));
 const r=await fetch('/api/pms?'+sp,{cache:'no-store'});const d:any=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(d.error||'Não foi possível carregar o PMS.');return d;
}
/** Carrega uma vista do PMS sempre que os parâmetros mudam. Respostas de pedidos antigos são ignoradas. */
function useView<T>(params:Record<string,string|number>){
 const key=JSON.stringify(params),seq=useRef(0);
 const [data,setData]=useState<(T&Base)|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 async function load(){const n=++seq.current;setLoading(true);setError('');
  try{const d=await get(params);if(n===seq.current)setData(d)}catch(e){if(n===seq.current)setError(e instanceof Error?e.message:'Não foi possível carregar o PMS.')}finally{if(n===seq.current)setLoading(false)}}
 useEffect(()=>{load()},[key]);
 return {data,error,loading,reload:load};
}
function useDebounced(v:string,ms=300){const [d,setD]=useState(v);useEffect(()=>{const t=setTimeout(()=>setD(v),ms);return()=>clearTimeout(t)},[v,ms]);return d}

const StatusBadge=({s}:{s:Reservation['status']})=><span className={'pms-status pms-s-'+s}>{RES_STATUS_LABEL[s]}</span>;
const LoadError=({error,retry}:{error:string,retry:()=>void})=><div className="error-banner" role="alert">{error}<Button variant="outline" onClick={retry}>Tentar novamente</Button></div>;
const Loading=()=><div className="loading-list" aria-label="A carregar"><Skeleton className="h-12"/><Skeleton className="h-40"/></div>;
function PmsEmpty({icon:Icon,title,text}:{icon:any,title:string,text:string}){return <Empty className="small-empty"><EmptyHeader><EmptyMedia variant="icon"><Icon/></EmptyMedia><EmptyTitle>{title}</EmptyTitle><EmptyDescription>{text}</EmptyDescription></EmptyHeader></Empty>}
function PropertySelect({value,onChange,properties,all}:{value:string,onChange:(v:string)=>void,properties:Prop[],all?:boolean}){
 return <select aria-label="Alojamento" value={value} onChange={e=>onChange(e.target.value)}>{all&&<option value="">Todos os alojamentos</option>}{properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>;
}
function Pager({page,total,size,onPage}:{page:number,total:number,size:number,onPage:(p:number)=>void}){
 const pages=Math.max(1,Math.ceil(total/size));if(total<=size)return null;
 return <nav className="review-pager" aria-label="Paginação"><span className="review-pager-info">A mostrar {(page-1)*size+1}–{Math.min(page*size,total)} de {total}</span><div className="review-pager-pages"><Button variant="outline" size="sm" disabled={page<=1} onClick={()=>onPage(page-1)}><ChevronLeft/> Anterior</Button><span className="muted">Página {page} de {pages}</span><Button variant="outline" size="sm" disabled={page>=pages} onClick={()=>onPage(page+1)}>Seguinte <ChevronRight/></Button></div></nav>;
}
const NO_DATA='As reservas e os hóspedes chegam com a migração do Host por API (ver Integração Host). Criar e alterar reservas no Hub chega na Fase 2.';

export default function Pms(){
 const [tab,setTab]=useState<SubTab>('reservations');
 return <div className="pms-area">
  <div className="page-heading"><div><div className="eyebrow">PROPERTY MANAGEMENT SYSTEM</div><h1>PMS</h1><p>Reservas, planning, receção e governanta de todos os alojamentos, num só lugar.</p></div><span className="pms-phase"><Info size={14}/> Estrutura inicial · ligação ao Host por configurar</span></div>
  <Tabs value={tab} onValueChange={v=>setTab(v as SubTab)}>
   <div className="tabs-scroll"><TabsList className="editor-tabs pms-tabs">{SUBTABS.map(s=><TabsTrigger key={s.id} value={s.id}><s.icon/>{s.label}</TabsTrigger>)}</TabsList></div>
   <TabsContent value="reservations"><ReservationsTab/></TabsContent>
   <TabsContent value="planning"><PlanningTab/></TabsContent>
   <TabsContent value="frontdesk"><FrontDeskTab/></TabsContent>
   <TabsContent value="housekeeping"><HousekeepingTab/></TabsContent>
   <TabsContent value="guests"><GuestsTab/></TabsContent>
   <TabsContent value="rates"><ComingSoon icon={Tags} title="Tarifas e Disponibilidade" phase="Fase 3" items={['Planos de tarifa por alojamento, tipologia e época','Disponibilidade e restrições (estadia mínima, fecho de vendas)','Envio de tarifas e disponibilidade para o channel manager (D-Edge)','Calendário de preços e ocupação por dia']}/></TabsContent>
   <TabsContent value="billing"><ComingSoon icon={Receipt} title="Faturação" phase="Fase 3" items={['Conta corrente de cada reserva (alojamento, extras, caução)','Faturas e recibos emitidos por um software certificado pela AT, ligado por API','Pagamentos, devoluções e cauções','Taxa turística por município e relatórios para a contabilidade']} note="O Hub não emite faturas por si: a emissão passa por um programa de faturação certificado (SAF-T, ATCUD, QR code)."/></TabsContent>
   <TabsContent value="sync"><SyncTab/></TabsContent>
  </Tabs>
 </div>;
}

/* ───────── Reservas ───────── */
function ReservationsTab(){
 const [q,setQ]=useState(''),[property,setProperty]=useState(''),[status,setStatus]=useState('active'),[channel,setChannel]=useState(''),[dateField,setDateField]=useState<DateField>('arrival'),[from,setFrom]=useState(''),[to,setTo]=useState(''),[page,setPage]=useState(1),[open,setOpen]=useState<Reservation|null>(null);
 const dq=useDebounced(q);
 useEffect(()=>{setPage(1)},[dq,property,status,channel,dateField,from,to]);
 const {data,error,loading,reload}=useView<{reservations:Reservation[],total:number,page:number,pageSize:number,today:{arrivals:number,departures:number,inHouse:number,total:number},channels:string[]}>({view:'reservations',q:dq.trim(),property,status,channel,dateField,from,to,page});
 const filtered=!!(dq.trim()||property||channel||from||to||status!=='active');
 return <>
  {data&&<div className="stats pms-stats">{[{label:'Chegadas hoje',n:data.today.arrivals,icon:LogIn},{label:'Saídas hoje',n:data.today.departures,icon:LogOut},{label:'Ocupados esta noite',n:data.today.inHouse,icon:House},{label:'Reservas ativas',n:data.today.total,icon:TableProperties}].map(s=><div className="stat" key={s.label}><span className="stat-icon"><s.icon/></span><div><span>{s.label}</span><strong>{s.n}</strong></div></div>)}</div>}
  <section className="panel">
   <div className="review-filters"><div className="bar-search"><Search size={14}/><Input aria-label="Pesquisar reservas" value={q} placeholder="Nº, hóspede, voucher, agência" onChange={e=>setQ(e.target.value)}/></div>
    <PropertySelect all value={property} onChange={setProperty} properties={data?.properties||[]}/>
    <select aria-label="Estado" value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Ativas (sem canceladas)</option><option value="">Todos os estados</option>{RES_STATUSES.map(s=><option key={s} value={s}>{RES_STATUS_LABEL[s]}</option>)}</select>
    <select aria-label="Canal" value={channel} onChange={e=>setChannel(e.target.value)}><option value="">Todos os canais</option>{(data?.channels||[]).map(c=><option key={c}>{c}</option>)}</select>
    <span className="pms-range"><select aria-label="Filtrar por data" value={dateField} onChange={e=>setDateField(e.target.value as DateField)}>{DATE_FIELDS.map(d=><option key={d.value} value={d.value}>{d.label}</option>)}</select><input type="date" aria-label="Desde" value={from} onChange={e=>setFrom(e.target.value)}/><span>a</span><input type="date" aria-label="Até" value={to} onChange={e=>setTo(e.target.value)}/></span>
   </div>
   {loading&&!data?<Loading/>:error?<div className="pms-pad"><LoadError error={error} retry={reload}/></div>:!data?.reservations.length?<PmsEmpty icon={TableProperties} title={filtered?'Nenhuma reserva com estes filtros':'Ainda não há reservas no Hub'} text={filtered?'Muda os filtros para veres outras reservas.':NO_DATA}/>
   :<><div className="pms-table-wrap"><table className="pms-table"><thead><tr><th>Nº</th><th>Estado</th><th>Alojamento</th><th>Check-in</th><th>Check-out</th><th>Noites</th><th>Hóspede</th><th>Categoria</th><th>Quarto</th><th>Pax</th><th>Regime</th><th>Tarifa</th><th className="num">Preço médio</th><th className="num">Total</th><th>Agência</th><th>Empresa</th><th>Canal</th><th>Voucher</th><th>Mercado</th><th>Criada</th></tr></thead>
    <tbody>{data.reservations.map(r=>{const n=nightsBetween(r.arrival,r.departure);return <tr key={r.id} tabIndex={0} onClick={()=>setOpen(r)} onKeyDown={e=>{if(e.key==='Enter')setOpen(r)}}>
     <td className="strong">{r.number||'—'}</td><td><StatusBadge s={r.status}/></td><td>{r.propertyName}</td><td>{fmtDay(r.arrival)}</td><td>{fmtDay(r.departure)}</td><td className="num">{n}</td><td className="strong">{r.guestName||'—'}</td>
     <td>{[...new Set(r.rooms.map(x=>x.categoryCode).filter(Boolean))].join(', ')||'—'}</td><td>{r.rooms.map(x=>x.unitNumber).filter(Boolean).join(', ')||'—'}</td><td className="num">{paxOf(r)}</td><td>{r.board||'—'}</td><td>{r.ratePlan||r.rateCode||'—'}</td>
     <td className="num">{n?fmtMoney(Math.round(r.totalCents/n),r.currency):'—'}</td><td className="num strong">{fmtMoney(r.totalCents,r.currency)}</td><td>{r.agency||'—'}</td><td>{r.company||'—'}</td><td>{r.channel||'—'}</td><td>{r.voucher||'—'}</td><td>{r.market||'—'}</td><td>{fmtDay((r.bookedAt||r.createdAt).slice(0,10))}</td></tr>})}</tbody></table></div>
    <Pager page={data.page} total={data.total} size={data.pageSize} onPage={setPage}/></>}
  </section>
  <ReservationDialog r={open} onClose={()=>setOpen(null)}/>
 </>;
}
function ReservationDialog({r,onClose}:{r:Reservation|null,onClose:()=>void}){
 const rows:[string,string][]=r?[['Alojamento',r.propertyName],['Estado',RES_STATUS_LABEL[r.status]],['Check-in',fmtDay(r.arrival)],['Check-out',fmtDay(r.departure)],['Noites',String(nightsBetween(r.arrival,r.departure))],['Pax',paxOf(r)],['Regime',r.board],['Tarifa',[r.ratePlan,r.rateCode].filter(Boolean).join(' · ')],['Total',fmtMoney(r.totalCents,r.currency)],['Agência',r.agency],['Empresa',r.company],['Grupo',r.groupName],['Canal',r.channel],['CRO',r.cro],['Voucher',r.voucher],['Mercado',r.market],['Código de origem',r.sourceCode],['Criada por',r.createdBy],['Origem',r.source==='host'?`Host${r.externalId?` · ${r.externalId}`:''}`:'Hub']]:[];
 return <Dialog open={!!r} onOpenChange={v=>{if(!v)onClose()}}><DialogContent className="pms-dialog" aria-describedby="pms-res-desc">{r&&<>
  <DialogHeader><DialogTitle>Reserva {r.number||''} · {r.guestName||'Hóspede'}</DialogTitle><DialogDescription id="pms-res-desc">Consulta da reserva. A edição, o check-in e o check-out chegam na Fase 2.</DialogDescription></DialogHeader>
  <dl className="pms-detail">{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>
  <h4 className="pms-sub">Quartos</h4>
  {r.rooms.length?<div className="pms-table-wrap"><table className="pms-table compact"><thead><tr><th>Quarto</th><th>Categoria</th><th>Check-in</th><th>Check-out</th><th>Pax</th><th className="num">Preço</th></tr></thead><tbody>{r.rooms.map(x=><tr key={x.id}><td className="strong">{x.unitNumber||'Por atribuir'}</td><td>{x.categoryCode||'—'}</td><td>{fmtDay(x.arrival)}</td><td>{fmtDay(x.departure)}</td><td className="num">{paxOf(x)}</td><td className="num">{fmtMoney(x.priceCents,r.currency)}</td></tr>)}</tbody></table></div>:<p className="muted">Sem quartos associados.</p>}
  {r.notes&&<><h4 className="pms-sub">Notas</h4><p className="pms-notes">{r.notes}</p></>}
 </>}</DialogContent></Dialog>;
}

/* ───────── Planning ───────── */
type Lane={label:string,sub:string,unitId:string|null,status?:string|null,bars:PlanningBar[]};
function PlanningTab(){
 const [property,setProperty]=useState(''),[from,setFrom]=useState(''),[days,setDays]=useState<number>(30);
 const {data,error,loading,reload}=useView<{property:string|null,from:string,days:number,units:PmsUnit[],bars:PlanningBar[],roomStatus:Record<string,string>}>({view:'planning',property,days,...(from?{date:from}:{})});
 const start=data?.from||from,today=data?.today||'';
 const dates=useMemo(()=>start?Array.from({length:days},(_,i)=>addDays(start,i)):[],[start,days]);
 /** Quartos agrupados por categoria; reservas sem quarto atribuído ficam em linhas próprias no fim. */
 const groups=useMemo(()=>{if(!data)return [];
  const byCat=new Map<string,Lane[]>();
  for(const u of data.units){const k=u.categoryName||u.categoryCode||'Sem categoria';if(!byCat.has(k))byCat.set(k,[]);byCat.get(k)!.push({label:u.number,sub:u.categoryCode,unitId:u.id,status:data.roomStatus[u.id],bars:data.bars.filter(b=>b.unitId===u.id)})}
  const known=new Set(data.units.map(u=>u.id)),loose=data.bars.filter(b=>!b.unitId||!known.has(b.unitId));
  const lanes:Lane[]=[];for(const b of loose.sort((x,y)=>x.arrival.localeCompare(y.arrival))){const lane=lanes.find(l=>l.bars.every(o=>o.departure<=b.arrival||o.arrival>=b.departure));if(lane)lane.bars.push(b);else lanes.push({label:'—',sub:b.categoryCode,unitId:null,bars:[b]})}
  const out=[...byCat.entries()].map(([name,lanes])=>({name,lanes}));if(lanes.length)out.push({name:'Sem quarto atribuído',lanes});return out},[data]);
 const shift=(n:number)=>setFrom(addDays(start||today,n));
 const dayW=days===14?64:days===30?40:28;
 return <section className="panel">
  <div className="review-filters"><PropertySelect value={data?.property||property} onChange={setProperty} properties={data?.properties||[]}/>
   <div className="pms-nav"><Button variant="outline" size="sm" aria-label="Período anterior" onClick={()=>shift(-Math.max(7,Math.round(days/2)))}><ChevronLeft/></Button><input type="date" aria-label="Primeiro dia" value={start} onChange={e=>e.target.value&&setFrom(e.target.value)}/><Button variant="outline" size="sm" aria-label="Período seguinte" onClick={()=>shift(Math.max(7,Math.round(days/2)))}><ChevronRight/></Button><Button variant="outline" size="sm" onClick={()=>setFrom('')}>Hoje</Button></div>
   <select aria-label="Dias" value={days} onChange={e=>setDays(Number(e.target.value))}>{PLANNING_DAYS.map(d=><option key={d} value={d}>{d} dias</option>)}</select>
   <div className="pms-legend">{(['option','confirmed','checked_in','checked_out'] as const).map(s=><span key={s}><i className={'pms-s-'+s}/>{RES_STATUS_LABEL[s]}</span>)}</div>
  </div>
  {loading&&!data?<Loading/>:error?<div className="pms-pad"><LoadError error={error} retry={reload}/></div>:!data?.property?<PmsEmpty icon={CalendarRange} title="Sem alojamentos" text="Não tens alojamentos ativos visíveis."/>
  :!data.units.length&&!data.bars.length?<PmsEmpty icon={BedDouble} title="Este alojamento ainda não tem quartos registados" text="Regista os números de quarto em Alojamentos → ficha do alojamento → Quartos. O planning usa essa lista e as categorias de cada quarto."/>
  :<div className="pms-plan-wrap" style={{'--day-w':dayW+'px','--days':days} as React.CSSProperties}>
   <div className="pms-plan-row pms-plan-head"><div className="pms-plan-label">Quarto</div>{dates.map(d=>{const dt=new Date(d+'T00:00:00Z'),wd=dt.getUTCDay();return <div key={d} className={'pms-plan-day'+(wd===0||wd===6?' we':'')+(d===today?' today':'')}><small>{dt.toLocaleDateString('pt-PT',{weekday:'short',timeZone:'UTC'}).slice(0,3)}</small><strong>{dt.getUTCDate()}</strong>{(dt.getUTCDate()===1||d===dates[0])&&<em>{dt.toLocaleDateString('pt-PT',{month:'short',year:'2-digit',timeZone:'UTC'})}</em>}</div>})}</div>
   {groups.map(g=><div key={g.name}><div className="pms-plan-group">{g.name}<span>{g.lanes.length}</span></div>
    {g.lanes.map((l,i)=><div className="pms-plan-row" key={(l.unitId||'x')+i}><div className="pms-plan-label"><strong>{l.label}</strong><small>{l.sub}</small>{l.status&&<i className={'pms-dot r-'+l.status} title={ROOM_STATUS_LABEL[l.status as keyof typeof ROOM_STATUS_LABEL]}/>}</div>
     {dates.map((d,j)=>{const wd=new Date(d+'T00:00:00Z').getUTCDay();return <div key={d} style={{gridColumn:j+2}} className={'pms-plan-cell'+(wd===0||wd===6?' we':'')+(d===today?' today':'')}/>})}
     {l.bars.map(b=>{const s=nightsBetween(start,b.arrival),e=nightsBetween(start,b.departure),cs=Math.max(0,s),ce=Math.min(days-1,e);if(ce<cs)return null;
      return <div key={b.roomId} className={'pms-bar pms-s-'+b.status+(s>=0?' in':'')+(e<=days-1?' out':'')} style={{gridColumn:`${cs+2} / ${ce+3}`}} title={`${b.guestName} · Reserva ${b.number}\n${fmtDay(b.arrival)} → ${fmtDay(b.departure)} · ${b.pax} pax${b.channel?` · ${b.channel}`:''}`}>{b.guestName||b.number}</div>})}
    </div>)}</div>)}
  </div>}
 </section>;
}

/* ───────── Receção ───────── */
function FrontDeskTab(){
 const [property,setProperty]=useState(''),[date,setDate]=useState('');
 const {data,error,loading,reload}=useView<{date:string,arrivals:Reservation[],departures:Reservation[],inHouse:Reservation[]}>({view:'frontdesk',property,...(date?{date}:{})});
 const cols=data?[{t:'Chegadas',icon:LogIn,list:data.arrivals},{t:'Saídas',icon:LogOut,list:data.departures},{t:'Em casa (estadias a decorrer)',icon:House,list:data.inHouse}]:[];
 return <>
  <section className="panel pms-toolbar"><div className="review-filters"><PropertySelect all value={property} onChange={setProperty} properties={data?.properties||[]}/><input type="date" aria-label="Data" value={data?.date||date} onChange={e=>e.target.value&&setDate(e.target.value)}/>{data&&date&&date!==data.today&&<Button variant="outline" size="sm" onClick={()=>setDate('')}>Hoje</Button>}<span className="muted">{data?fmtDay(data.date):''}</span></div></section>
  {loading&&!data?<Loading/>:error?<LoadError error={error} retry={reload}/>:<div className="pms-desk">{cols.map(c=><section className="panel" key={c.t}><div className="panel-heading"><h2><c.icon size={16}/> {c.t}</h2><span className="heading-counter">{c.list.length}</span></div>
   {c.list.length?<ul className="pms-desk-list">{c.list.map(r=><li key={r.id}><div><strong>{r.guestName||'Hóspede'}</strong><span>{r.propertyName} · {r.rooms.map(x=>x.unitNumber||x.categoryCode).filter(Boolean).join(', ')||'Quarto por atribuir'}</span><small>{nightsBetween(r.arrival,r.departure)} noites · {paxOf(r)} pax{r.channel?` · ${r.channel}`:''}</small></div><StatusBadge s={r.status}/></li>)}</ul>:<p className="pms-desk-empty">Sem registos para este dia.</p>}
  </section>)}</div>}
  <p className="pms-foot"><Info size={14}/> O check-in, o check-out, a caução e a comunicação ao SIBA/AIMA chegam na Fase 2.</p>
 </>;
}

/* ───────── Governanta ───────── */
function HousekeepingTab(){
 const [property,setProperty]=useState('');
 const {data,error,loading,reload}=useView<{property:string|null,rooms:HousekeepingRoom[]}>({view:'housekeeping',property});
 const rooms=data?.rooms||[],groups=useMemo(()=>{const m=new Map<string,HousekeepingRoom[]>();for(const r of rooms){const k=r.categoryName||'Sem categoria';if(!m.has(k))m.set(k,[]);m.get(k)!.push(r)}return [...m.entries()]},[rooms]);
 const count=(s:string|null)=>rooms.filter(r=>r.status===s).length;
 return <section className="panel">
  <div className="review-filters"><PropertySelect value={data?.property||property} onChange={setProperty} properties={data?.properties||[]}/><span className="muted">{data?fmtDay(data.today):''}</span></div>
  {loading&&!data?<Loading/>:error?<div className="pms-pad"><LoadError error={error} retry={reload}/></div>:!rooms.length?<PmsEmpty icon={BedDouble} title="Sem quartos registados" text="Regista os números de quarto em Alojamentos → ficha do alojamento → Quartos."/>
  :<><div className="pms-hk-summary">{ROOM_STATUSES.map(s=><span key={s} className={'pms-hk-chip r-'+s}>{ROOM_STATUS_LABEL[s]} <strong>{count(s)}</strong></span>)}<span className="pms-hk-chip">Por definir <strong>{count(null)}</strong></span><span className="pms-hk-chip occ">Ocupados <strong>{rooms.filter(r=>r.occupied).length}</strong></span></div>
   {groups.map(([name,list])=><div className="pms-hk-group" key={name}><h3>{name}<span>{list.length}</span></h3><div className="pms-hk-grid">{list.map(r=><div key={r.id} className={'pms-hk-room'+(r.status?' r-'+r.status:'')}><div className="pms-hk-top"><strong>{r.number}</strong><small>{r.categoryCode}</small></div><span className="pms-hk-state">{r.status?ROOM_STATUS_LABEL[r.status]:'Por definir'}</span><span className="pms-hk-occ">{r.arriving&&r.departing?'Saída e chegada':r.arriving?'Chegada':r.departing?'Saída':r.occupied?'Ocupado':'Livre'}</span>{r.guestName&&<small className="pms-hk-guest">{r.guestName}</small>}</div>)}</div></div>)}
  </>}
  <p className="pms-foot pms-pad"><Info size={14}/> A atualização do estado pela equipa (sujo, limpo, verificado, fora de serviço) e as tarefas de manutenção chegam na Fase 2.</p>
 </section>;
}

/* ───────── Hóspedes ───────── */
function GuestsTab(){
 const [q,setQ]=useState(''),[page,setPage]=useState(1),dq=useDebounced(q);
 useEffect(()=>{setPage(1)},[dq]);
 const {data,error,loading,reload}=useView<{guests:GuestRow[],total:number,page:number,pageSize:number}>({view:'guests',q:dq.trim(),page});
 return <section className="panel">
  <div className="review-filters"><div className="bar-search"><Search size={14}/><Input aria-label="Pesquisar hóspedes" value={q} placeholder="Nome, email ou telefone" onChange={e=>setQ(e.target.value)}/></div>{data&&<span className="muted">{data.total} hóspedes</span>}</div>
  {loading&&!data?<Loading/>:error?<div className="pms-pad"><LoadError error={error} retry={reload}/></div>:!data?.guests.length?<PmsEmpty icon={Users} title={dq.trim()?'Nenhum hóspede encontrado':'Ainda não há hóspedes no Hub'} text={dq.trim()?'Experimenta outro nome, email ou telefone.':NO_DATA}/>
  :<><div className="pms-table-wrap"><table className="pms-table"><thead><tr><th>Nome</th><th>Email</th><th>Telefone</th><th>Nacionalidade</th><th>País</th><th className="num">Estadias</th><th>Última estadia</th><th>Origem</th></tr></thead>
   <tbody>{data.guests.map(g=><tr key={g.id}><td className="strong">{g.name||'—'}</td><td>{g.email||'—'}</td><td>{g.phone||'—'}</td><td>{g.nationality||'—'}</td><td>{g.country||'—'}</td><td className="num">{g.stays}</td><td>{fmtDay(g.lastStay)}</td><td>{g.source==='host'?'Host':'Hub'}</td></tr>)}</tbody></table></div>
   <Pager page={data.page} total={data.total} size={data.pageSize} onPage={setPage}/></>}
 </section>;
}

/* ───────── Em preparação ───────── */
function ComingSoon({icon:Icon,title,phase,items,note}:{icon:any,title:string,phase:string,items:string[],note?:string}){
 return <section className="panel pms-soon"><div className="pms-soon-head"><span className="stat-icon"><Icon/></span><div><h2>{title}</h2><span className="pms-phase">Em preparação · {phase}</span></div></div>
  <ul>{items.map(i=><li key={i}><CircleDashed size={15}/>{i}</li>)}</ul>{note&&<p className="pms-foot"><Info size={14}/> {note}</p>}</section>;
}

/* ───────── Integração Host ───────── */
function SyncTab(){
 const {data,error,loading,reload}=useView<{host:{configured:boolean},runs:SyncRun[]}>({view:'sync'});
 const steps=['Pedir ao Host a documentação e as credenciais da API (reservas, hóspedes, quartos, estados).','Guardar o endereço e a chave da API no servidor (Vercel): HOST_API_URL e HOST_API_KEY.','Fazer a correspondência entre os alojamentos e os códigos de quarto do Host (ex.: DBLCAPRI, T1BEN) e os do Hub.','Migração inicial: histórico de reservas e hóspedes.','Sincronização contínua até o Hub substituir o Host.'];
 return <div className="pms-sync">
  {loading&&!data?<Loading/>:error?<LoadError error={error} retry={reload}/>:data&&<>
  <section className="panel pms-soon"><div className="pms-soon-head"><span className="stat-icon"><Database/></span><div><h2>Ligação ao Host (10i Host)</h2>{data.host.configured?<span className="pms-conn on"><CircleCheck size={14}/> Credenciais configuradas</span>:<span className="pms-conn"><CircleDashed size={14}/> Não ligado</span>}</div><Button variant="outline" size="sm" className="pms-soon-action" onClick={reload}><RefreshCw/> Atualizar</Button></div>
   <p className="muted">A migração dos dados do Host é feita por API. Cada reserva e cada hóspede guardam o identificador do Host, para que a sincronização atualize os registos em vez de os duplicar.</p>
   <ol className="pms-steps">{steps.map((s,i)=><li key={i}><span>{i+1}</span>{s}</li>)}</ol>
   <h4 className="pms-sub">O que vai ser migrado</h4>
   <div className="pms-chips">{['Reservas e estados','Quartos de cada reserva','Hóspedes','Tarifas e regimes','Agências, empresas e canais','Vouchers e CRO','Estado dos quartos'].map(c=><span key={c}>{c}</span>)}</div>
  </section>
  <section className="panel"><div className="panel-heading"><h2>Histórico de sincronização</h2><span className="muted">{data.runs.length} registos</span></div>
   {!data.runs.length?<PmsEmpty icon={PlugZap} title="Ainda não houve sincronizações" text="Quando a ligação ao Host estiver ativa, cada importação aparece aqui com o número de registos e eventuais erros."/>
   :<div className="pms-table-wrap"><table className="pms-table"><thead><tr><th>Início</th><th>Fim</th><th>Sistema</th><th>Tipo</th><th>Estado</th><th>Registos</th><th>Erro</th></tr></thead><tbody>{data.runs.map(r=><tr key={r.id}><td>{new Date(r.startedAt).toLocaleString('pt-PT')}</td><td>{r.finishedAt?new Date(r.finishedAt).toLocaleString('pt-PT'):'—'}</td><td>{r.provider}</td><td>{r.kind||'—'}</td><td>{r.status}</td><td>{Object.entries(r.counts).map(([k,v])=>`${k}: ${v}`).join(' · ')||'—'}</td><td>{r.error||'—'}</td></tr>)}</tbody></table></div>}
  </section></>}
 </div>;
}
