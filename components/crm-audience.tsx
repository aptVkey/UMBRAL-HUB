"use client";
import dynamic from 'next/dynamic';
import {useState,type ReactNode} from 'react';
import {CalendarClock,Cake,MoonStar,Repeat2} from 'lucide-react';
import {Skeleton} from '@/components/ui/skeleton';
import {euro} from '@/lib/collab';
import {countryName} from '@/lib/reservation';
import {AGE_LABEL,LEAD_LABEL,LENGTH_LABEL,PARTY_LABEL,SEGMENT_LABEL,SEGMENTS,type Audience as Data,type Bucket} from '@/lib/crm';
import {API,Bars,dec,Failed,Loading,pct,Pills,plural,useLoad} from '@/components/crm-ui';

const WorldMap=dynamic(()=>import('@/components/world-map'),{ssr:false,loading:()=><Skeleton className="rep-map-wait"/>});
const MONTHS=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
type Period='all'|'year'|'next';
export default function Audience(){
 const [period,setPeriod]=useState<Period>('all'),[segment,setSegment]=useState(''),[home,setHome]=useState(''),[europe,setEurope]=useState(false),[homes,setHomes]=useState<{id:string,name:string}[]>([]);
 const {data:d,error,load}=useLoad<Data>(`${API}audience?${new URLSearchParams({period,segment,property:home})}`);
 // A lista de alojamentos do filtro vem dos dados sem filtro, e mantém-se quando se escolhe um.
 if(d&&!home&&!segment&&period==='all'&&d.properties.length!==homes.length)setHomes(d.properties.map(p=>({id:p.id,name:p.name})).sort((a,b)=>a.name.localeCompare(b.name,'pt')));
 const tools=<div className="em-bar"><Pills label="Período" value={period} options={[['all','Desde sempre'],['year','Últimos 12 meses'],['next','Chegadas futuras']]} onChange={setPeriod}/><select className={'native-select crm-pick'+(segment?' on':'')} aria-label="Segmento" value={segment} onChange={e=>setSegment(e.target.value)}><option value="">Todos os segmentos</option>{SEGMENTS.filter(s=>s!=='none').map(s=><option key={s} value={s}>{SEGMENT_LABEL[s]}</option>)}</select><select className={'native-select crm-pick'+(home?' on':'')} aria-label="Alojamento" value={home} onChange={e=>setHome(e.target.value)}><option value="">Todos os alojamentos</option>{homes.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></div>;
 if(error)return <div className="crm">{tools}<Failed error={error} retry={load}/></div>;if(!d)return <div className="crm">{tools}<Loading/></div>;
 if(!d.bookings)return <div className="crm">{tools}<div className="panel em-empty"><Repeat2/><h2>Ainda não há reservas para analisar</h2><p>{segment||home||period!=='all'?'Não há reservas com estes filtros. Experimenta retirar um deles.':'Assim que houver reservas no Hub, vês aqui de onde vêm os hóspedes, com quem viajam, com que antecedência reservam e quem volta.'}</p></div></div>;
 const rows=(labels:Record<string,string>,b:Bucket[],money?:boolean)=>Object.keys(labels).map(k=>{const x=b.find(y=>y.key===k);return {key:k,label:labels[k],n:x?.n||0,extra:money&&x?.cents?`${euro(x.cents/x.n)} por reserva`:undefined}});
 const known=d.ages.reduce((n,b)=>n+b.n,0),direct=d.otaReturned?d.otaToDirect/d.otaReturned:null,all=d.frequency.reduce((n,b)=>n+(b.cents||0),0);
 return <div className="crm">{tools}<p className="em-note" aria-live="polite">{plural(d.clients,'cliente','clientes')} e {plural(d.bookings,'reserva','reservas')}. Quem viaja com o cliente não conta como cliente.</p>
  <div className="crm-kpis four"><Stat icon={<Cake/>} label="Idade média" value={d.avgAge===null?'—':`${Math.round(d.avgAge)} anos`} note={`${plural(known,'cliente','clientes')} com data de nascimento`}/><Stat icon={<CalendarClock/>} label="Antecedência média" value={d.avgLead===null?'—':plural(Math.round(d.avgLead),'dia','dias')} note="Da reserva à chegada"/><Stat icon={<MoonStar/>} label="Estadia média" value={d.avgStay===null?'—':`${dec(d.avgStay)} noites`} note="Por reserva"/><Stat icon={<Repeat2/>} label="Da plataforma ao direto" value={pct(direct)} note={d.otaReturned?`${d.otaToDirect} de ${plural(d.otaReturned,'cliente que voltou','clientes que voltaram')}`:'Ainda ninguém voltou'}/></div>
  <section className="panel crm-card"><header><div><h2>De onde vêm</h2><p>País de residência, ou nacionalidade quando falta.</p></div><Pills label="Zona do mapa" value={europe?'eu':'world'} options={[['world','Mundo'],['eu','Europa']]} onChange={v=>setEurope(v==='eu')}/></header>
   <div className="crm-map"><div className="rep-map-card"><WorldMap europe={europe} rows={d.countries.filter(c=>c.country).map(c=>({country:c.country,people:c.people,lines:[plural(c.people,'cliente','clientes'),plural(c.bookings,'reserva','reservas'),euro(c.cents)]}))}/></div><ul className="crm-bars">{d.countries.slice(0,8).map(c=><li key={c.country}><div><span>{countryName(c.country)||'Por indicar'}</span><span><b>{c.people}</b> {pct(c.people/d.clients)}{c.cents>0&&<> · {euro(c.cents/c.people)} por cliente</>}</span></div><i><i style={{width:`${c.people/d.countries[0].people*100}%`}}/></i></li>)}</ul></div></section>
  <div className="crm-two even"><Trend rows={d.trend}/><Season rows={d.months}/></div>
  <div className="crm-three"><Bars title="Com quem viajam" note="Pelo número de pessoas de cada reserva." rows={rows(PARTY_LABEL,d.party,true)}/><Bars title="Como reservam" note="Origem de cada reserva." rows={d.channels.map(c=>({key:c.key,label:c.key||'Sem origem indicada',n:c.n,extra:c.cents?euro(c.cents):undefined}))}/><Bars title="Quantas vezes reservam" note="E que parte do valor total representam." rows={['1','2','3','4','5'].map(k=>{const x=d.frequency.find(y=>y.key===k);return {key:k,label:k==='1'?'1 reserva':k==='5'?'5 ou mais':`${k} reservas`,n:x?.n||0,extra:all&&x?.cents?`${pct(x.cents/all)} do valor`:undefined}})}/>
   <Bars title="Idade" note="Só clientes com data de nascimento." rows={rows(AGE_LABEL,d.ages)} empty="Ainda não há datas de nascimento."/><Bars title="Antecedência" note="Dias entre a reserva e a chegada." rows={rows(LEAD_LABEL,d.lead)}/><Bars title="Duração da estadia" rows={rows(LENGTH_LABEL,d.length)}/></div>
  <section className="panel crm-card"><header><div><h2>Clientes por alojamento</h2><p>Quem ficou em cada um e quantos já voltaram à Umbral.</p></div></header><div className="crm-scroll"><table className="crm-stays"><thead><tr><th>Alojamento</th><th className="num">Clientes</th><th className="num">Voltaram</th><th className="num">Reservas</th><th className="num">Valor por reserva</th><th className="num">Valor total</th></tr></thead><tbody>{d.properties.map(p=><tr key={p.id}><td><strong>{p.name}</strong></td><td className="num">{p.clients}</td><td className="num">{pct(p.clients?p.returning/p.clients:null)}</td><td className="num">{p.bookings}</td><td className="num">{p.priced?euro(p.cents/p.priced):'—'}</td><td className="num strong">{p.priced?euro(p.cents):'—'}</td></tr>)}</tbody></table></div></section></div>;
}
const Stat=({icon,label,value,note}:{icon:ReactNode,label:string,value:string,note:string})=><div className="crm-kpi"><header>{icon}<h2>{label}</h2></header><strong>{value}</strong><small>{note}</small></div>;
/** Colunas com o valor ao passar o rato, ao focar e para leitores de ecrã. */
function Columns({rows,label}:{rows:{key:string,name:string,parts:{n:number,color:string}[],tip:string}[],label:string}){
 const max=Math.max(1,...rows.map(r=>r.parts.reduce((n,p)=>n+p.n,0)));
 return <ul className="crm-cols" aria-label={label}>{rows.map(r=><li key={r.key} tabIndex={0} aria-label={`${r.name}: ${r.tip}`}><div>{r.parts.map((p,i)=>p.n>0&&<i key={i} style={{height:`${p.n/max*100}%`,background:p.color}}/>)}</div><span>{r.name}</span><em role="tooltip">{r.tip}</em></li>)}</ul>;
}
function Trend({rows}:{rows:Data['trend']}){
 return <section className="panel crm-card"><header><div><h2>Novos e de volta</h2><p>Reservas dos últimos 12 meses, pelo mês de chegada.</p></div><p className="crm-legend"><span><i style={{background:'#2a3175'}}/>Voltaram</span><span><i style={{background:'#00979f'}}/>Primeira vez</span></p></header>{!rows.some(r=>r.first||r.again)?<p className="crm-none">Sem chegadas nos últimos 12 meses com estes filtros.</p>:<Columns label="Reservas por mês de chegada" rows={rows.map(r=>({key:r.month,name:MONTHS[Number(r.month.slice(5))-1],parts:[{n:r.first,color:'#00979f'},{n:r.again,color:'#2a3175'}],tip:`${r.first} pela primeira vez, ${r.again} de volta`}))}/>}</section>;
}
function Season({rows}:{rows:Bucket[]}){
 const total=rows.reduce((n,r)=>n+r.n,0);
 return <section className="panel crm-card"><header><div><h2>Quando viajam</h2><p>Mês de chegada, somando todos os anos.</p></div></header><Columns label="Reservas por mês do ano" rows={MONTHS.map((m,i)=>{const n=rows.find(r=>Number(r.key)===i+1)?.n||0;return {key:m,name:m,parts:[{n,color:'#00979f'}],tip:`${plural(n,'reserva','reservas')} (${pct(total?n/total:0)})`}})}/></section>;
}
