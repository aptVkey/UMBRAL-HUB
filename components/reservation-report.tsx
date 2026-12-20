"use client";
import dynamic from 'next/dynamic';
import {useEffect,useState,type ReactNode} from 'react';
import {Area,CartesianGrid,ComposedChart,Line,XAxis,YAxis} from 'recharts';
import {ArrowDownRight,ArrowRight,ArrowUpRight,BedDouble,CalendarCheck,CalendarClock,ChartLine,Euro,MoonStar,Receipt,TrendingUp,Users,Wallet} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ChartContainer,ChartTooltip,type ChartConfig} from '@/components/ui/chart';
import {Skeleton} from '@/components/ui/skeleton';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {RangePicker} from '@/components/range-picker';
import {euro,integer} from '@/lib/collab';
import {countryName,localDay,longDay,shortDay,STATUS_LABEL} from '@/lib/reservation';
import {adr,MAX_REPORT_DAYS,PERIODS,periodRange,ratio,type Period,type Point,type Report,type Totals} from '@/lib/report';

const WorldMap=dynamic(()=>import('@/components/world-map'),{ssr:false,loading:()=><Skeleton className="rep-map-wait"/>});
const full=(iso:string)=>`${shortDay(iso)} ${iso.slice(0,4)}`;
const plural=(n:number,one:string,many:string)=>`${integer(n)} ${n===1?one:many}`;
const decimal=(n:number)=>n.toLocaleString('pt-PT',{minimumFractionDigits:1,maximumFractionDigits:1});
const percent=(n:number)=>`${decimal(n*100)}%`;
const monthName=(iso:string)=>`${shortDay(iso).split(' ')[1]} ${iso.slice(2,4)}`;
const short=(cents:number)=>{const v=cents/100;return v>=1000?`${(v/1000).toLocaleString('pt-PT',{maximumFractionDigits:2})}k €`:`${Math.round(v)} €`};
const chart={now:{label:'Este período',color:'var(--brand-navy)'},before:{label:'Ano anterior',color:'#8b8fa8'}} satisfies ChartConfig;

/** Quanto mudou face ao ano anterior. A ocupação compara-se em pontos percentuais. */
function Change({now,before,points}:{now:number,before:number|null,points?:boolean}){
 if(before===null)return <p className="rep-change">Sem dados do ano anterior</p>;
 const diff=points?(now-before)*100:before?(now/before-1)*100:null;
 if(diff===null)return <p className="rep-change">{now?'Sem valor no ano anterior':'Igual ao ano anterior'}</p>;
 const r=Math.round(diff*10)/10,Icon=r>0?ArrowUpRight:r<0?ArrowDownRight:ArrowRight;
 return <p className="rep-change"><b className={r>0?'up':r<0?'down':''}><Icon size={14}/>{r>0?'+':''}{decimal(r)}{points?' p.p.':'%'}</b><span>face ao ano anterior</span></p>;
}
function Kpi({label,icon,tone,value,note,children}:{label:string,icon:ReactNode,tone?:'coral'|'navy',value:string,note?:ReactNode,children?:ReactNode}){
 return <div className="rep-kpi"><header><h3>{label}</h3><span className={'kpi-icon'+(tone?' '+tone:'')}>{icon}</span></header><strong>{value}</strong><small>{note}</small>{children}</div>;
}
/** Barras horizontais: quantas reservas tem cada categoria. */
function Bars({title,rows}:{title:string,rows:{key:string,label:ReactNode,n:number,extra?:string}[]}){
 const total=rows.reduce((a,r)=>a+r.n,0),max=Math.max(1,...rows.map(r=>r.n));
 return <section className="rep-card"><h3>{title}</h3>{!rows.length?<p className="rep-none">Sem dados neste período.</p>:<ul className="rep-bars">{rows.map(r=><li key={r.key}><div><span>{r.label}</span><span><b>{integer(r.n)}</b> {percent(r.n/total)}{r.extra&&<> · {r.extra}</>}</span></div><i style={{width:`${r.n/max*100}%`}}/></li>)}</ul>}</section>;
}
/** Tabela com as primeiras linhas à vista e o resto a pedido. No telemóvel esconde as noites, para a receita caber. */
function Ranking({title,head,rows}:{title:string,head:string[],rows:{key:string,cells:ReactNode[]}[]}){
 const [all,setAll]=useState(false),shown=all?rows:rows.slice(0,8);
 return <section className="rep-card"><h3>{title}</h3>{!rows.length?<p className="rep-none">Sem dados neste período.</p>:<><div className="table-scroll"><table className="rep-table"><thead><tr>{head.map(h=><th key={h} scope="col" className={h==='Noites'?'less':undefined}>{h}</th>)}</tr></thead><tbody>{shown.map(r=><tr key={r.key}>{r.cells.map((c,i)=><td key={i} className={head[i]==='Noites'?'less':undefined}>{c}</td>)}</tr>)}</tbody></table></div>{rows.length>8&&<Button variant="outline" size="sm" onClick={()=>setAll(!all)}>{all?'Ver menos':`Ver todos (${rows.length})`}</Button>}</>}</section>;
}
function RevenueChart({report}:{report:Report}){
 const compare=report.series.some(p=>p.previousCents!==null),day=report.by==='day',none=!report.series.some(p=>p.revenueCents||p.previousCents);
 return <section className="rep-card"><div className="rep-chart-head"><div><h3>Receita por {day?'dia':'mês'}</h3><strong>{euro(report.totals.revenueCents,2)}</strong></div>{!none&&<div className="rep-legend"><span><i/>Este período</span>{compare&&<span><i className="before"/>Ano anterior</span>}</div>}</div>
  {none?<div className="rep-flat">Sem receita neste período.</div>:<ChartContainer config={chart} className="rep-chart" role="img" aria-label={`Gráfico da receita por ${day?'dia':'mês'}, de ${full(report.from)} a ${full(report.to)}`}><ComposedChart data={report.series} margin={{left:0,right:12,top:8,bottom:0}}>
   <defs><linearGradient id="repFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--color-now)" stopOpacity={.2}/><stop offset="95%" stopColor="var(--color-now)" stopOpacity={.02}/></linearGradient></defs>
   <CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={10} minTickGap={22} tickFormatter={day?shortDay:monthName}/><YAxis width={58} tickLine={false} axisLine={false} tickFormatter={short}/>
   <ChartTooltip cursor={{stroke:'var(--brand-gray)',strokeDasharray:'3 3'}} content={({active,payload})=>{const p=active?payload?.[0]?.payload as Point|undefined:undefined;return p?<div className="rep-tip still"><strong>{day?longDay(p.day):monthName(p.day)}</strong><span>Receita: {euro(p.revenueCents,2)}</span>{p.previousCents!==null&&<span>Ano anterior: {euro(p.previousCents,2)}</span>}<span>{plural(p.nights,'noite vendida','noites vendidas')}{p.available>0&&<> ({percent(p.nights/p.available)})</>}</span></div>:null}}/>
   {compare&&<Line dataKey="previousCents" type="linear" stroke="var(--color-before)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{r:4}} isAnimationActive={false}/>}
   <Area dataKey="revenueCents" type="linear" stroke="var(--color-now)" strokeWidth={2.5} fill="url(#repFill)" dot={report.series.length===1?{r:4}:false} activeDot={{r:5}} isAnimationActive={false}/></ComposedChart></ChartContainer>}</section>;
}
const occupancy=(t:Totals)=>ratio(t.nights,t.available),revpar=(t:Totals)=>ratio(t.revenueCents,t.available);
/** Reservas → Dados e Reporting. As contas são feitas no servidor; aqui só se apresentam. */
export default function ReservationReport(){
 const today=localDay(),[period,setPeriod]=useState<Period|''>('month'),[range,setRange]=useState(()=>periodRange('month',today)),[home,setHome]=useState(''),[homes,setHomes]=useState<{id:string,name:string}[]>([]);
 const [report,setReport]=useState<Report|null|undefined>(undefined),[busy,setBusy]=useState(true),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[europe,setEurope]=useState(false);
 useEffect(()=>{fetch('/api/reservations/rooms',{cache:'no-store'}).then(async r=>{const d:{properties?:{id:string,name:string}[]}=await r.json();if(r.ok&&d.properties)setHomes(d.properties)}).catch(()=>{})},[]);
 useEffect(()=>{const stop=new AbortController();setBusy(true);setError('');
  (async()=>{try{const q=new URLSearchParams({from:range.from,to:range.to,property:home}),r=await fetch(`/api/reservations/report?${q}`,{cache:'no-store',signal:stop.signal}),d:{report?:Report|null,error?:string}=await r.json();if(stop.signal.aborted)return;if(!r.ok)throw Error(d.error);setReport(d.report??null);setBusy(false)}
   catch(e){if(stop.signal.aborted)return;setBusy(false);setError(e instanceof Error&&e.message&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:'Não foi possível carregar os dados.')}})();return()=>stop.abort()},[range,home,attempt]);
 const choose=(p:Period)=>{setPeriod(p);setRange(periodRange(p,localDay()))},custom=(from:string,to:string)=>{setPeriod('');setRange({from,to})};
 const t=report?.totals,b=report?.before??null,compare=!!report?.previous;
 const change=(f:(x:Totals)=>number,points?:boolean)=>compare&&t?<Change now={f(t)} before={b?f(b):null} points={points}/>:null;
 const cancelled=report?.statuses.filter(s=>s.status==='cancelled'||s.status==='no_show').reduce((a,s)=>a+s.reservations,0)||0;
 return <div className="rep"><div className="page-heading"><div><div className="eyebrow">RESERVAS</div><h1>Dados e Reporting</h1><p>O desempenho das reservas, com relatórios e métricas por período.</p></div></div>
  <div className="rep-tools"><div className="occ-switch" role="group" aria-label="Período">{PERIODS.map(p=><button key={p.id} type="button" aria-pressed={period===p.id} onClick={()=>choose(p.id)}>{p.label}</button>)}</div>
   <div className="rep-filters"><Select value={home||'all'} onValueChange={v=>setHome(v==='all'?'':v)}><SelectTrigger aria-label="Filtrar por alojamento" className="rsv-filter"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todos os alojamentos</SelectItem>{homes.map(p=><SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
    <RangePicker from={period?'':range.from} to={period?'':range.to} max={MAX_REPORT_DAYS} placeholder="Período personalizado" startLabel={d=>`Só o dia ${d}`} onChange={custom} onStart={d=>custom(d,d)} onClear={()=>choose('month')}/></div></div>
  {error&&<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={()=>setAttempt(a=>a+1)}>Tentar novamente</Button></div>}
  {report===undefined?!error&&<div className="loading-list" role="status" aria-label="A carregar os dados"><Skeleton className="h-40"/><Skeleton className="h-96"/></div>
  :!report||!t?<div className="rep-card rep-flat" aria-busy={busy}>Ainda não há reservas para analisar.</div>
  :<div className="rep-body" aria-busy={busy}>
   <p className="rep-period" aria-live="polite">A mostrar dados de {full(report.from)} a {full(report.to)}{report.previous&&<>, a comparar com {full(report.previous.from)} a {full(report.previous.to)}</>}.{t.unpriced>0&&<> {t.unpriced===1?'1 reserva não tem':`${integer(t.unpriced)} reservas não têm`} valor indicado e não {t.unpriced===1?'entra':'entram'} na receita.</>}</p>
   <div className="rep-grid four">
    <Kpi label="Receita" icon={<Euro/>} tone="navy" value={euro(t.revenueCents,2)} note={t.pendingCents>0?`${euro(t.pendingCents,2)} por confirmar`:'Valor das noites deste período'}>{change(x=>x.revenueCents)}</Kpi>
    <Kpi label="Taxa de ocupação" icon={<BedDouble/>} value={percent(occupancy(t))} note={plural(t.nights,'noite ocupada','noites ocupadas')}>{change(occupancy,true)}</Kpi>
    <Kpi label="Reservas" icon={<CalendarCheck/>} tone="coral" value={integer(t.reservations)} note={cancelled?`Mais ${plural(cancelled,'cancelada ou não compareceu','canceladas ou não compareceram')}`:'Sem cancelamentos'}>{change(x=>x.reservations)}</Kpi>
    <Kpi label="Hóspedes" icon={<Users/>} tone="navy" value={integer(t.people)} note={plural(t.returning,'cliente recorrente','clientes recorrentes')}>{change(x=>x.people)}</Kpi></div>
   {report.from!==report.to&&<RevenueChart report={report}/>}
   <div className="rep-title"><h2>Desempenho</h2><p>Indicadores de hotelaria para o período selecionado.</p></div>
   <div className="rep-grid three">
    <Kpi label="ADR" icon={<Receipt/>} tone="navy" value={euro(adr(t),2)} note="Valor médio por noite vendida">{change(adr)}</Kpi>
    <Kpi label="RevPAR" icon={<TrendingUp/>} value={euro(revpar(t),2)} note="Receita por quarto disponível">{change(revpar)}</Kpi>
    <Kpi label="TRevPAR" icon={<ChartLine/>} tone="coral" value={euro(revpar(t),2)} note="Igual ao RevPAR: o Hub ainda não regista outras receitas">{change(revpar)}</Kpi>
    <Kpi label="Room nights" icon={<MoonStar/>} tone="navy" value={integer(t.nights)} note={`de ${integer(t.available)} disponíveis`}>{change(x=>x.nights)}</Kpi>
    <Kpi label="Duração média da estadia" icon={<CalendarClock/>} value={`${decimal(t.stay)} noites`} note="Da entrada à saída de cada reserva">{change(x=>x.stay)}</Kpi>
    <Kpi label="Valor médio da reserva" icon={<Wallet/>} tone="coral" value={euro(t.valueCents,2)} note="Valor total de cada reserva">{change(x=>x.valueCents)}</Kpi></div>
   <div className="rep-grid two"><Bars title="Reservas por estado" rows={report.statuses.map(s=>({key:s.status,label:<em className={'rsv-status s-'+s.status}>{STATUS_LABEL[s.status]}</em>,n:s.reservations}))}/>
    <Bars title="Reservas por canal" rows={report.channels.map(c=>({key:c.channel,label:c.channel||'Sem origem indicada',n:c.reservations,extra:euro(c.revenueCents)}))}/></div>
   <div className="rep-title split"><div><h2>Distribuição geográfica</h2><p>De onde vêm os hóspedes, pelo país de residência (ou nacionalidade) do cliente que fez a reserva.</p></div><div className="occ-switch" role="group" aria-label="Zona do mapa"><button type="button" aria-pressed={!europe} onClick={()=>setEurope(false)}>Mundo</button><button type="button" aria-pressed={europe} onClick={()=>setEurope(true)}>Europa</button></div></div>
   <section className="rep-card rep-map-card"><WorldMap europe={europe} rows={report.countries.map(c=>({country:c.country,people:c.people,lines:[plural(c.people,'hóspede','hóspedes'),plural(c.reservations,'reserva','reservas'),euro(c.revenueCents,2)]}))}/><div className="rep-scale"><span>Menos hóspedes</span><i/><span>Mais hóspedes</span></div></section>
   <div className="rep-grid two"><Ranking title="Desempenho por país" head={['País','Reservas','Hóspedes','Noites','Receita']} rows={report.countries.map(c=>({key:c.country,cells:[countryName(c.country)||'Por indicar',integer(c.reservations),integer(c.people),integer(c.nights),euro(c.revenueCents)]}))}/>
    <Ranking title="Desempenho por alojamento" head={['Alojamento','Ocupação','Noites','ADR','Receita']} rows={report.properties.map(p=>({key:p.id,cells:[p.name,p.available?percent(p.nights/p.available):'-',integer(p.nights),p.pricedNights?euro(adr(p),2):'-',euro(p.revenueCents)]}))}/></div>
  </div>}
 </div>;
}
