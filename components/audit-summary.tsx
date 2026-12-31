"use client";
import {useMemo,useState} from 'react';
import {Bar,BarChart,CartesianGrid,XAxis,YAxis} from 'recharts';
import {ArrowRight,Banknote,Check,ChevronRight,CircleCheck,FileUp,Landmark,Lock,ReceiptText,Scale,SlidersHorizontal,X,type LucideIcon} from 'lucide-react';
import {ChartContainer,ChartTooltip,type ChartConfig} from '@/components/ui/chart';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Skeleton} from '@/components/ui/skeleton';
import {RangePicker} from '@/components/range-picker';
import {BankList,bankValue,Dot,Empty,ErrorLine,IssueList,nav,NO_FILTER,ProofBar,Sheet,STATES,useAudit,WAIT,yesterday,type Filter as LedgerFilter} from '@/components/audit-ui';
import {addDay,DAILY,dayPt,euro,FILE_LABEL,GROUP_LABEL,GROUPS,MAX_PERIOD,plural,STATE_LABEL,type Cell,type Group,type MoveState,type Period,type PeriodDay,type PeriodIssue,type Totals} from '@/lib/audit';

type Range={from:string,to:string};
type Filter={house:string,group:Group|'',cashbox:string,user:string};
type By='day'|'group'|'cashbox'|'user'|'house';
type Panel='slips'|'cash'|'bank'|'booking'|'reports'|'review';
const NONE:Filter={house:'',group:'',cashbox:'',user:''};
const BY:[By,string,string][]=[['day','Dia','Dia'],['group','Meio','Meio de pagamento'],['cashbox','Caixa','Caixa'],['user','Utilizador','Utilizador'],['house','Alojamento','Alojamento']];
const BANK:Group[]=['transfer','online','other'];
/** O que foi escolhido mantém-se ao ir ver um dia e voltar. */
const kept:{range:Range|null,filter:Filter,by:By,list:boolean,panel:Panel|null}={range:null,filter:NONE,by:'day',list:false,panel:null};

const sumUp=(l:Cell[])=>l.reduce((t,c)=>{t.total+=c.cents;t[c.state]+=c.cents;t.count+=c.count;return t},{total:0,ok:0,confirm:0,waiting:0,missing:0,count:0} as Totals);
const add=(l:{cents:number}[])=>l.reduce((n,x)=>n+Math.abs(x.cents),0);
const share=(t:Totals)=>t.total>0?Math.max(0,Math.min(100,Math.floor(t.ok/t.total*100))):t.count?t.ok===t.total?100:0:0;
const MONTHS=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'],monthOf=(d:string)=>`${MONTHS[+d.slice(5,7)-1]} ${d.slice(2,4)}`;
const monthEnd=(d:string)=>addDay(addDay(d.slice(0,8)+'01',31).slice(0,8)+'01',-1);
const short=(c:number)=>Math.abs(c)>=100000?`${(c/100000).toLocaleString('pt-PT',{maximumFractionDigits:1})} mil €`:`${Math.round(c/100)} €`;
const chart=Object.fromEntries(STATES.map(s=>[s,{label:STATE_LABEL[s],color:`var(--${s})`}])) as ChartConfig;
/** A que meios de pagamento diz respeito cada tipo de diferença. */
const groupsOf=(type:string):Group[]=>/^(card|slip|closing)/.test(type)?['card']:type==='cash_diff'?['cash']:/booking/.test(type)?['booking']:type==='transfer_late'?BANK:[];
const panelOf=(i:PeriodIssue):Panel=>i.type==='card_no_slip'?'slips':i.type==='cash_diff'?'cash':i.type==='transfer_late'?'bank':i.type.startsWith('booking')?'booking':'review';
function presets(first:string,last:string):[string,Range][]{
 const y=yesterday(),t=addDay(y,1),before=addDay(t.slice(0,8)+'01',-1),oldest=addDay(last||t,1-MAX_PERIOD);
 return [['7 dias',{from:addDay(y,-6),to:y}],['Este mês',{from:t.slice(0,8)+'01',to:monthEnd(t)}],['Mês passado',{from:before.slice(0,8)+'01',to:before}],['Este ano',{from:t.slice(0,4)+'-01-01',to:t.slice(0,4)+'-12-31'}],...(first?[['Tudo',{from:first>oldest?first:oldest,to:last}] as [string,Range]]:[])];
}

/** Auditoria → Resumo: tudo o que se passou num período, com filtros. As contas vêm do mesmo motor do Fecho de Caixa. */
export default function AuditSummary({desc,onTab}:{desc:string,onTab:(t:string)=>void}){
 const [range,setRangeState]=useState(kept.range),[filter,setFilterState]=useState(kept.filter),[filters,setFilters]=useState(false),{data:d,error,busy,reload}=useAudit<Period>(range?`/api/audit/summary?from=${range.from}&to=${range.to}`:'/api/audit/summary');
 const setRange=(r:Range)=>{kept.range=r;setRangeState(r)},setFilter=(f:Partial<Filter>)=>{kept.filter={...filter,...f};setFilterState(kept.filter)};
 const now=range||(d?{from:d.from,to:d.to}:null),cells=useMemo(()=>d?.days.flatMap(x=>x.cells)||[],[d]);
 const options=(k:keyof Filter)=>[...new Set([...cells.map(c=>c[k] as string),...(filter[k]?[filter[k] as string]:[])])].filter(Boolean).sort((a,b)=>k==='group'?GROUPS.indexOf(a as Group)-GROUPS.indexOf(b as Group):a.localeCompare(b,'pt'));
 const pick=(k:keyof Filter,all:string)=><NativeSelect aria-label={all} value={filter[k]} onChange={e=>setFilter({[k]:e.target.value})}><NativeSelectOption value="">{all}</NativeSelectOption>{options(k).map(o=><NativeSelectOption key={o} value={o}>{k==='group'?GROUP_LABEL[o as Group]:o}</NativeSelectOption>)}</NativeSelect>;
 const active=(Object.keys(filter) as (keyof Filter)[]).filter(k=>filter[k]);
 return <><div className="page-heading ops-heading"><div><div className="eyebrow">AUDITORIA</div><h1>Resumo</h1><p>{desc}</p></div></div>
  {error&&!d?<ErrorLine text={error} retry={reload}/>:!d||!now?<div className="loading-list" role="status" aria-label="A carregar"><Skeleton className="h-28"/><Skeleton className="h-64"/></div>:!d.first?<Empty icon={<FileUp/>} title="Ainda não há dias importados">Importa os ficheiros do PMS em Fecho de Caixa. O resumo aparece aqui.</Empty>:<>
   <div className="aud-tools"><div className="ops-switch" role="group" aria-label="Período">{presets(d.first,d.last).map(([l,r])=><button type="button" key={l} aria-pressed={r.from===now.from&&r.to===now.to} onClick={()=>setRange(r)}>{l}</button>)}</div>
    <div className="sum-tools"><button type="button" className="sum-filter" aria-expanded={filters} onClick={()=>setFilters(!filters)}><SlidersHorizontal size={16}/> Filtros{active.length>0&&<b>{active.length}</b>}</button><RangePicker from={now.from} to={now.to} max={MAX_PERIOD} startLabel={x=>`Só o dia ${x}`} onChange={(from,to)=>setRange({from,to})} onStart={x=>setRange({from:x,to:x})}/></div></div>
   {filters&&<div className="ops-filters">{pick('house','Todos os alojamentos')}{pick('group','Todos os meios')}{pick('cashbox','Todas as caixas')}{pick('user','Todos os utilizadores')}</div>}
   {active.length>0&&<div className="sum-chips"><span>A ver só:</span>{active.map(k=><button type="button" key={k} aria-label={`Retirar o filtro ${k==='group'?GROUP_LABEL[filter.group as Group]:filter[k]}`} onClick={()=>setFilter({[k]:''})}>{k==='group'?GROUP_LABEL[filter.group as Group]:filter[k]} <X size={14}/></button>)}</div>}
   {error&&<ErrorLine text={error} retry={reload}/>}
   <div className="aud-period" aria-busy={busy}><Body d={d} filter={filter} setFilter={setFilter} setRange={setRange} reload={reload} onTab={onTab}/></div></>}</>;
}

function Body({d,filter,setFilter,setRange,reload,onTab}:{d:Period,filter:Filter,setFilter:(f:Partial<Filter>)=>void,setRange:(r:Range)=>void,reload:()=>Promise<unknown>,onTab:(t:string)=>void}){
 const goDay=(day:string)=>{nav.day=day;onTab('Fecho de Caixa')},goLedger=(day:string,f:Partial<LedgerFilter>)=>{nav.day=day;nav.filter={...NO_FILTER,...f};onTab('Diários')};
 const pass=(c:Cell)=>(!filter.house||c.house===filter.house)&&(!filter.group||c.group===filter.group)&&(!filter.cashbox||c.cashbox===filter.cashbox)&&(!filter.user||c.user===filter.user);
 const v=useMemo(()=>{
  const days=new Map(d.days.map(x=>[x.day,{...x,cells:x.cells.filter(pass)}])),cells=[...days.values()].flatMap(x=>x.cells);
  const issues=d.issues.filter(i=>(!filter.house||i.house===filter.house)&&(!filter.cashbox||i.cashbox===filter.cashbox)&&(!filter.user||i.user===filter.user)&&(!filter.group||groupsOf(i.type).includes(filter.group)));
  // Só contam como dias em falta os que já passaram, desde o primeiro dia importado.
  const y=yesterday(),end=d.last>y?d.last:y,from=d.from>d.first?d.from:d.first,to=d.to<end?d.to:end,all:string[]=[];for(let x=from;x<=to;x=addDay(x,1))all.push(x);
  const both=new Set(d.days.filter(x=>x.files.includes('diary')&&x.files.includes('invoices')).map(x=>x.day)),bills=d.billed.filter(b=>both.has(b.day)&&(!filter.house||b.house===filter.house)&&(!filter.group||b.group===filter.group));
  return {days,cells,issues,all,total:sumUp(cells),billed:both.size&&!filter.cashbox&&!filter.user?{days:both.size,cents:bills.reduce((n,b)=>n+b.cents,0),got:[...both].reduce((n,x)=>n+sumUp(days.get(x)!.cells).total,0)}:null};
 },[d,filter]);// eslint-disable-line react-hooks/exhaustive-deps
 const have=v.all.filter(x=>v.days.get(x)?.files.includes('diary')).length;
 return !have&&!v.issues.length?<p className="aud-none aud-nodata">Ainda não há dias importados neste período. Importa os ficheiros do PMS em Fecho de Caixa, ou escolhe outras datas.</p>:<>
  <Hero t={v.total} billed={v.billed} all={v.all} days={v.days} have={have} goDay={goDay} setRange={setRange}/>
  <Todo d={d} days={[...v.days.values()]} issues={v.issues} cells={v.cells} filter={filter} setFilter={setFilter} reload={reload} goDay={goDay} goLedger={goLedger} onTab={onTab}/>
  <Explore key={d.from+d.to} v={v} filter={filter} setFilter={setFilter} goDay={goDay} setRange={setRange}/></>;
}

const HINT:Record<MoveState,string>={ok:'Com prova, está fechado',confirm:'Alguém tem de confirmar',waiting:'Dentro do prazo ou sem relatório',missing:'Falta o talão ou o pagamento'};
/** Quanto entrou e quanto está provado. O círculo repete, em desenho, os valores escritos ao lado. */
function Hero({t,billed,all,days,have,goDay,setRange}:{t:Totals,billed:{days:number,cents:number,got:number}|null,all:string[],days:Map<string,PeriodDay>,have:number,goDay:(d:string)=>void,setRange:(r:Range)=>void}){
 const sum=STATES.reduce((n,s)=>n+Math.abs(t[s]),0),R=52,C=2*Math.PI*R,parts=STATES.filter(s=>t[s]!==0),gap=parts.length>1?3:0,off=billed?billed.cents-billed.got:0;
 const arcs=parts.map((s,i)=>({s,len:Math.max(1.5,Math.abs(t[s])/sum*C-gap),at:parts.slice(0,i).reduce((n,x)=>n+Math.abs(t[x])/sum*C,0)}));
 return <section className="sum-hero"><div className="sum-main">
   <div className="sum-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r={R} className="track"/>{arcs.map(a=><circle key={a.s} cx="60" cy="60" r={R} className={'s-'+a.s} strokeDasharray={`${a.len} ${C-a.len}`} strokeDashoffset={-a.at}/>)}</svg><div><strong>{share(t)}%</strong><span>provado</span></div></div>
   <div className="sum-total"><span>Recebido no PMS</span><strong>{euro(t.total)}</strong><p>{plural(t.count,'pagamento','pagamentos')}{billed&&<> · {off?<>{euro(Math.abs(off))} {off>0?'abaixo':'acima'} do faturado</>:'igual ao faturado'}</>}</p></div>
   <ul className="sum-states">{STATES.map(s=><li key={s}><Dot s={s}/><div><span>{STATE_LABEL[s]}</span><small>{HINT[s]}</small></div><strong>{euro(t[s])}</strong></li>)}</ul></div>
  <Strip all={all} days={days} have={have} goDay={goDay} setRange={setRange}/></section>;
}
/** Os dias do período num relance: fechados, importados e por importar. Nos períodos longos, um quadrado por mês. */
function Strip({all,days,have,goDay,setRange}:{all:string[],days:Map<string,PeriodDay>,have:number,goDay:(d:string)=>void,setRange:(r:Range)=>void}){
 if(all.length<2)return null;
 const kind=(x:string)=>{const r=days.get(x);return !r?.files.includes('diary')?'off':r.status==='closed'?'closed':'open'},closed=all.filter(x=>kind(x)==='closed').length,off=all.length-have,NAME={off:'por importar',open:'importado',closed:'fechado'} as const;
 const months=all.length>62?[...new Set(all.map(x=>x.slice(0,7)))].map(m=>{const l=all.filter(x=>x.startsWith(m));return {m,n:l.filter(x=>kind(x)!=='off').length,of:l.length}}):null;
 return <div className="sum-strip"><p><b>{have} de {all.length} dias importados</b>{off>0&&<span>{off===1?'Falta 1 dia':`Faltam ${off} dias`}: os totais ainda não são os finais</span>}<em><i className="open"/> Importado</em>{closed>0&&<em><i className="closed"/> Fechado</em>}{off>0&&<em><i className="off"/> Por importar</em>}</p>
  {months?<ol className="months">{months.map(({m,n,of})=><li key={m}><button type="button" className={n===of?'open':n?'part':'off'} aria-label={`${monthOf(m+'-01')}: ${n} de ${of} dias importados`} onClick={()=>setRange({from:m+'-01',to:monthEnd(m+'-01')})}>{monthOf(m+'-01')}<small>{n}/{of}</small></button></li>)}</ol>
  :<ol>{all.map(x=>{const k=kind(x) as keyof typeof NAME;return <li key={x}><button type="button" className={k} title={`${dayPt(x)}, ${NAME[k]}`} aria-label={`${dayPt(x)}, ${NAME[k]}`} onClick={()=>goDay(x)}>{+x.slice(8)}</button></li>})}</ol>}</div>;
}

type Task={k:Panel,icon:LucideIcon,title:string,/** Quantos faltam. */n:number,unit:string,cents:number,done:number,of:number,/** O progresso é em dinheiro: as faturas anuladas por nota de crédito somam zero e não contam como feitas. */money?:boolean,doneText:string,off:string,/** Ainda não há dados para dizer que está certo. */none?:string,alert?:string,desc:string};
/** O que falta fazer: um cartão por tarefa. A lista de cada uma só abre quando se carrega. */
function Todo({d,days,issues,cells,filter,setFilter,reload,goDay,goLedger,onTab}:{d:Period,days:PeriodDay[],issues:PeriodIssue[],cells:Cell[],filter:Filter,setFilter:(f:Partial<Filter>)=>void,reload:()=>Promise<unknown>,goDay:(d:string)=>void,goLedger:(d:string,f:Partial<LedgerFilter>)=>void,onTab:(t:string)=>void}){
 const [panel,setPanelState]=useState(kept.panel),setPanel=(p:Panel|null)=>{kept.panel=p;setPanelState(p)},{group,house,user,cashbox}=filter,not=(...g:Group[])=>!!group&&!g.includes(group);
 const all=(p:Panel)=>issues.filter(i=>panelOf(i)===p&&i.level!=='info'),left=(p:Panel)=>all(p).filter(i=>!i.note),times=(l:Cell[])=>l.reduce((n,c)=>n+c.count,0),sum=(l:Cell[])=>l.reduce((n,c)=>n+c.cents,0);
 const slips=left('slips'),cards=cells.filter(c=>c.group==='card'),proved=(l:Cell[])=>sum(l.filter(c=>c.state==='ok')),waits=issues.filter(i=>i.type.startsWith('wait_')),late=left('booking'),review=all('review'),stays=review.filter(i=>i.scope==='stay'),other=review.filter(i=>i.scope!=='stay'),open=review.filter(i=>!i.note);
 const cash=days.flatMap(x=>x.cash.filter(c=>!cashbox||c.cashbox===cashbox).map(c=>({...c,day:x.day}))),toCount=cash.filter(c=>c.counted===null),counted=cash.filter(c=>c.counted!==null),diff=counted.reduce((n,c)=>n+c.counted!-c.expected,0);
 const banked=cells.filter(c=>BANK.includes(c.group)),bank=banked.filter(c=>c.state==='confirm'),booking=cells.filter(c=>c.group==='booking'&&c.state!=='ok'),num=(t:Task,n:number)=>t.money?euro(n):String(n);
 const pays=d.payouts.filter(p=>!house||p.house.split(', ').includes(house)),hits=pays.filter(p=>p.matched),see=hits.filter(p=>!p.confirmedBy),houses=reportsOf(d,booking,house),without=houses.filter(h=>!h.until);
 // Nem tudo se pode dividir por todos os filtros: nesses casos diz-se porquê, em vez de mostrar um zero enganador.
 const noBooking=not('booking')?'Só os pagamentos da Booking.':'',noStays=group||user||cashbox?'As reservas não têm caixa, utilizador nem meio de pagamento. Filtra só por alojamento.':'';
 const tasks:Task[]=[
  {k:'slips',icon:ReceiptText,title:slips.length||!d.review?'Talões em falta':'Talões por confirmar',n:slips.length,unit:'',cents:add(slips),done:proved(cards),of:sum(cards),money:true,doneText:'com talão',off:not('card')?'Só há talões nos pagamentos com cartão.':'',alert:d.review>0?`${plural(d.review,'talão enviado','talões enviados')} por confirmar`:'',desc:'Pagamentos com cartão que ainda não têm a fotografia do talão.'},
  {k:'cash',icon:Banknote,title:toCount.length||!diff?'Caixas por contar':'Diferença nas caixas',n:toCount.length,unit:'',cents:toCount.reduce((n,c)=>n+c.expected,0),done:counted.length,of:cash.length,doneText:'caixas contadas',off:not('cash')?'Só se conta o dinheiro.':house||user?'As caixas são contadas por inteiro: não se dividem por alojamento nem por utilizador.':'',alert:diff?`${euro(Math.abs(diff))} ${diff>0?'a mais':'a menos'} nas contadas`:'',desc:'O dinheiro que o PMS diz que entrou, por caixa e por dia.'},
  {k:'bank',icon:Landmark,title:'Transferências por confirmar',n:times(bank),unit:'',cents:sum(bank),done:proved(banked),of:sum(banked),money:true,doneText:'vistos no banco',off:not(...BANK)?'Só se confirmam no banco as transferências e os pagamentos online.':'',desc:'Transferências e pagamentos online que alguém tem de ver no banco.'},
  {k:'booking',icon:Check,title:see.length||!late.length?'Booking com match':'Booking atrasada',n:see.length,unit:see.length===1?'transferência para ver no banco':'transferências para ver no banco',cents:see.reduce((n,p)=>n+bankValue(p),0),done:hits.length-see.length,of:hits.length,doneText:'vistas no banco',off:noBooking,none:hits.length?'':pays.length?'Os relatórios importados ainda não batem certo com nenhum pagamento do PMS.':'Aparece aqui quando importares os relatórios da Booking.',alert:late.length?`${plural(late.length,'pagamento atrasado','pagamentos atrasados')}`:'',desc:'O que a Booking diz que pagou e já bate certo com o PMS. Falta ver o dinheiro no banco.'},
  {k:'reports',icon:FileUp,title:'Relatórios da Booking em falta',n:without.length,unit:without.length===1?'alojamento':'alojamentos',cents:without.reduce((n,h)=>n+h.c,0),done:houses.length-without.length,of:houses.length,doneText:'alojamentos com relatório',off:noBooking,desc:'Cada alojamento tem o seu relatório de pagamentos na Booking. Sem ele não há match.'},
  {k:'review',icon:Scale,title:'Diferenças por rever',n:open.length,unit:'',cents:add(open),done:review.length-open.length,of:review.length,doneText:'justificadas',off:'',desc:'Reservas e documentos em que o PMS não bate certo consigo próprio.'}];
 const good=(text:string)=><p className="aud-good"><CircleCheck size={18}/> {text}</p>,list=(l:PeriodIssue[],text:string)=>l.length?<IssueList first={8} list={[...l].sort((a,b)=>+!!a.note-+!!b.note)} can={d.canEdit} reload={reload} onDay={goDay}/>:good(text),on=tasks.find(t=>t.k===panel);
 const clear=(t:Task)=>!t.off&&!t.n&&!t.alert,shown=[...tasks].sort((a,b)=>+(!!a.off||clear(a))-+(!!b.off||clear(b))),todo=tasks.filter(t=>!t.off&&!clear(t)).length;
 return <section className="aud-block"><div className="aud-block-head sum-h"><h2>O que falta fazer</h2><span>{todo?'Carrega num cartão para ver a lista':'Está tudo tratado neste período'}</span></div>
  <div className="sum-tasks">{shown.map(t=>{const ok=clear(t),I=ok&&!t.none?CircleCheck:t.icon;return <button type="button" key={t.k} className={'sum-task k-'+t.k+(ok?t.none?' none':' ok':'')+(t.off?' off':'')} disabled={!!t.off} onClick={()=>setPanel(t.k)}><i><I size={20}/></i><span className="sum-task-t">{t.title}</span>
    {t.off?<small>{t.off}</small>:ok&&t.none?<><strong>Ainda sem match</strong><small>{t.none}</small></>:ok?<><strong>Tudo certo</strong><small>{t.of>0?`${num(t,t.done)} de ${num(t,t.of)} ${t.doneText}`:'Nada a fazer neste período'}</small></>:<>{t.n?<><strong>{t.n}{t.unit&&<em>{t.unit}</em>}</strong><b>{euro(t.cents)}{t.k==='reports'&&' à espera'}</b>{t.alert&&<small className="bad">{t.alert}</small>}</>:<strong className="warn">{t.alert}</strong>}{t.of>0&&<span className="sum-prog"><span><u style={{width:`${Math.max(0,Math.min(100,t.done/t.of*100))}%`}}/></span><small>{num(t,Math.max(0,t.done))} de {num(t,t.of)} {t.doneText}</small></span>}</>}
    <ArrowRight className="go" size={18} aria-hidden="true"/></button>})}</div>
  {on&&!on.off&&<Sheet title={on.title} desc={on.desc} onClose={()=>setPanel(null)}><div className="aud-panel aud-period" key={panel}>{d.more&&<p className="aud-tip">Há mais de 3000 diferenças neste período. Escolhe um período mais curto para as veres todas.</p>}
   {panel==='slips'?<div className="aud-cols wide"><div>{d.review>0&&<p className="aud-tip">{plural(d.review,'talão enviado está','talões enviados estão')} por confirmar. <button type="button" onClick={()=>{setPanel(null);onTab('Talões')}}>Ver talões</button></p>}{list(all('slips'),'Não falta nenhum talão neste período.')}</div><aside><ByBox slips={slips} cells={cells} on={cashbox} onPick={c=>setFilter({cashbox:c===cashbox?'':c})}/>{!house&&!user&&<Terminals d={d} days={days} cashbox={cashbox}/>}</aside></div>
   :panel==='cash'?<Cash lines={cash} goDay={goDay}/>
   :panel==='bank'?<Bank days={days} late={left('bank')} goLedger={goLedger}/>
   :panel==='booking'?<>{all('booking').length>0&&<><h3>Atrasados</h3>{list(all('booking'),'')}<h3 className="next">Para ver no banco</h3></>}{pays.length?<BankList list={pays} can={d.canEdit} reload={reload} first={20}/>:<p className="aud-none">Não há pagamentos da Booking importados neste período.</p>}</>
   :panel==='reports'?<Reports rows={houses}/>
   :<div className="aud-cols wide"><div>{(stays.length>0||!noStays)&&<><h3>Reservas por acertar</h3>{noStays?<p className="aud-none">{noStays}</p>:list(stays,'As reservas com saída neste período estão certas ou dentro do prazo.')}</>}{noStays&&!stays.length&&<p className="aud-none">{noStays}</p>}<h3 className="next">Documentos e outras diferenças</h3>{list(other,'Não há outras diferenças neste período.')}</div><aside><h3>Ainda dentro do prazo</h3>{waits.length?<ul className="aud-rows">{Object.keys(WAIT).filter(k=>waits.some(i=>i.type===k)).map(k=>{const l=waits.filter(i=>i.type===k);return <li key={k}><div><strong>{WAIT[k]}</strong><small>{plural(l.length,'reserva','reservas')} · a primeira vence a {dayPt(l.map(i=>i.due||'').sort()[0])}</small></div><div className="aud-right"><strong>{euro(add(l))}</strong></div></li>})}</ul>:<p className="aud-none">Nenhuma reserva à espera.</p>}</aside></div>}</div></Sheet>}</section>;
}
/** Quantos talões faltam em cada caixa, e de quantos pagamentos com cartão. */
function ByBox({slips,cells,on,onPick}:{slips:PeriodIssue[],cells:Cell[],on:string,onPick:(c:string)=>void}){
 const cards=cells.filter(c=>c.group==='card'),boxes=[...new Set([...slips.map(i=>i.cashbox),...cards.map(c=>c.cashbox)])].map(b=>({b,l:slips.filter(i=>i.cashbox===b),n:cards.filter(c=>c.cashbox===b).reduce((n,c)=>n+c.count,0)})).sort((x,y)=>y.l.length-x.l.length||x.b.localeCompare(y.b,'pt'));
 return <><h3>Por caixa</h3>{boxes.length?<ul className="aud-rows">{boxes.map(({b,l,n})=><li key={b}><div><button type="button" className="aud-linkname" aria-pressed={on===b} onClick={()=>onPick(b)}>{b||'Sem caixa'}</button><small>{plural(n,'pagamento','pagamentos')} com cartão</small></div><div className="aud-right"><strong>{l.length?euro(add(l)):'completa'}</strong>{l.length>0&&<small className="bad">{l.length===1?'falta 1 talão':`faltam ${l.length} talões`}</small>}</div></li>)}</ul>:<p className="aud-none">Não houve pagamentos com cartão.</p>}</>;
}
/** Cada alojamento tem a sua conta na Booking e o seu relatório: primeiro os que faltam, do maior valor para o menor. */
const reportsOf=(d:Period,cells:Cell[],house:string)=>[...new Set([...cells.map(c=>c.house),...Object.keys(d.bookingHouses)])].filter(h=>h&&(!house||h===house)).map(h=>({h,until:(d.bookingHouses[h]||[]).map(s=>s.from===s.until?`a ${dayPt(s.from)}`:`de ${dayPt(s.from)} a ${dayPt(s.until)}`).join(', '),c:cells.filter(x=>x.house===h&&x.state!=='confirm').reduce((n,x)=>n+x.cents,0)})).filter(r=>r.c||r.until).sort((a,b)=>+!!a.until-+!!b.until||b.c-a.c);
function Reports({rows}:{rows:ReturnType<typeof reportsOf>}){
 const top=Math.max(1,...rows.map(r=>r.c)),part=(title:string,l:typeof rows)=>l.length>0&&<><h3 className="next">{title} <small className="n">{l.length}</small></h3><ul className="sum-reports">{l.map(r=><li key={r.h}><div><strong>{r.h}</strong>{r.until&&<small>Pagamentos {r.until}</small>}</div><span aria-hidden="true"><u style={{width:`${Math.max(0,r.c)/top*100}%`}}/></span><b>{euro(r.c)}</b></li>)}</ul></>;
 return <><p className="aud-none">Na Booking, abre cada alojamento e descarrega os pagamentos do período. Depois importa os ficheiros todos juntos em Fecho de Caixa. O valor é o que ainda está por receber.</p>{part('Falta o relatório',rows.filter(r=>!r.until))}{part('Já importados',rows.filter(r=>r.until))}</>;
}
function Terminals({d,days,cashbox}:{d:Period,days:PeriodDay[],cashbox:string}){
 const m=new Map<string,{name:string,slips:number,cents:number,closed:number,open:number,diff:number}>();
 for(const x of days)for(const t of x.tpa){if(cashbox&&!d.boxes[t.terminal]?.includes(cashbox))continue;const r=m.get(t.terminal)||{name:t.name,slips:0,cents:0,closed:0,open:0,diff:0};r.slips+=t.slips;r.cents+=t.cents;if(t.closing===null)r.open++;else{r.closed++;r.diff+=t.closing-t.cents}m.set(t.terminal,r)}
 if(!m.size)return null;
 return <><h3>Por terminal</h3><ul className="aud-rows">{[...m].sort((a,b)=>Math.abs(b[1].diff)-Math.abs(a[1].diff)||b[1].open-a[1].open).map(([id,r])=><li key={id}><div><strong>{r.name||id}</strong><small>{plural(r.slips,'talão','talões')} · {r.open?`${plural(r.open,'dia','dias')} sem fecho`:plural(r.closed,'dia com fecho','dias com fecho')}</small></div><div className="aud-right"><strong>{euro(r.cents)}</strong>{r.closed>0&&<small className={r.diff?'bad':''}>{r.diff?`${euro(Math.abs(r.diff))} ${r.diff>0?'sem talão':'a mais'}`:'igual ao fecho'}</small>}</div></li>)}</ul></>;
}
function Cash({lines,goDay}:{lines:{cashbox:string,day:string,expected:number,counted:number|null}[],goDay:(d:string)=>void}){
 if(!lines.length)return <p className="aud-none">Não entrou dinheiro neste período.</p>;
 const boxes=[...new Set(lines.map(l=>l.cashbox))].map(b=>{const l=lines.filter(x=>x.cashbox===b),c=l.filter(x=>x.counted!==null);return {b,in:l.reduce((n,x)=>n+x.expected,0),counted:c.length,diff:c.reduce((n,x)=>n+x.counted!-x.expected,0),off:l.filter(x=>x.counted!==null&&x.counted!==x.expected),todo:l.filter(x=>x.counted===null)}}).sort((x,y)=>Math.abs(y.diff)-Math.abs(x.diff)||y.in-x.in);
 const chips=(l:{day:string}[])=>l.map(x=><button type="button" key={x.day} onClick={()=>goDay(x.day)}>{dayPt(x.day).slice(0,5)}</button>);
 return <ul className="aud-rows">{boxes.map(b=><li key={b.b}><div><strong>{b.b||'Sem caixa'}</strong>{b.todo.length>0&&<small className="aud-chips">Por contar: {chips(b.todo)}</small>}{b.off.length>0&&<small className="aud-chips">Com diferença: {chips(b.off)}</small>}</div><div className="aud-right"><strong>{euro(b.in)}</strong><small className={b.diff?'bad':''}>{!b.counted?'por contar':b.diff?`${b.diff>0?'sobram':'faltam'} ${euro(Math.abs(b.diff))}`:`${plural(b.counted,'contagem certa','contagens certas')}`}</small></div></li>)}</ul>;
}
function Bank({days,late,goLedger}:{days:PeriodDay[],late:PeriodIssue[],goLedger:(d:string,f:Partial<LedgerFilter>)=>void}){
 const [all,setAll]=useState(false),rows=days.flatMap(x=>BANK.map(g=>({day:x.day,g,l:x.cells.filter(c=>c.group===g&&c.state==='confirm')}))).filter(r=>r.l.length),old=(day:string)=>late.filter(i=>i.day===day).length;
 if(!rows.length)return <p className="aud-good"><CircleCheck size={18}/> Todos os pagamentos deste período já foram vistos no banco.</p>;
 return <><ul className="aud-rows">{(all?rows:rows.slice(0,31)).map(r=><li key={r.day+r.g}><button type="button" className="aud-rowbtn" onClick={()=>goLedger(r.day,{group:r.g,state:'confirm'})}><div><strong>{dayPt(r.day)}</strong><small>{GROUP_LABEL[r.g]} · {plural(r.l.reduce((n,c)=>n+c.count,0),'pagamento','pagamentos')}{old(r.day)>0&&' · fora do prazo'}</small></div><div className="aud-right"><strong>{euro(r.l.reduce((n,c)=>n+c.cents,0))}</strong><small>confirmar nos Diários</small></div><ChevronRight size={16} aria-hidden="true"/></button></li>)}</ul>{rows.length>31&&!all&&<button type="button" className="aud-link aud-all" onClick={()=>setAll(true)}>Mostrar as {rows.length}</button>}</>;
}

/** Recebido por dia (ou por mês, em períodos longos), dividido pelo que está provado e pelo que falta. */
function Flow({days,goDay,setRange}:{days:{day:string,t:Totals}[],goDay:(d:string)=>void,setRange:(r:Range)=>void}){
 const daily=days.length<=62,m=new Map<string,Totals&{key:string}>();
 for(const x of days){const k=daily?x.day:x.day.slice(0,7)+'-01',r=m.get(k)||{key:k,total:0,ok:0,confirm:0,waiting:0,missing:0,count:0};for(const f of ['total','count',...STATES] as const)r[f]+=x.t[f];m.set(k,r)}
 const data=[...m.values()];
 const open=(key:string)=>{const x=data.find(r=>r.key===key);if(x?.count){if(daily)goDay(key);else setRange({from:key,to:monthEnd(key)})}};
 return <ChartContainer config={chart} className="aud-chart" role="img" aria-label={`Valor recebido por ${daily?'dia':'mês'}, dividido por estado. Os mesmos valores estão na vista Lista.`}><BarChart data={data} stackOffset="sign" margin={{left:0,right:8,top:14,bottom:0}}>
   <CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="key" tickLine={false} axisLine={false} tickMargin={10} minTickGap={14} tickFormatter={(k:string)=>daily?dayPt(k).slice(0,5):monthOf(k)}/><YAxis width={76} tickLine={false} axisLine={false} tickFormatter={short}/>
   <ChartTooltip cursor={{fill:'#f1f2f8'}} content={({active,payload})=>{const x=active?payload?.[0]?.payload as (Totals&{key:string})|undefined:undefined;return x?<div className="aud-hover"><strong>{daily?dayPt(x.key):monthOf(x.key)}</strong>{x.count?<><b>{euro(x.total)}</b>{STATES.filter(s=>x[s]).map(s=><span key={s}><Dot s={s}/> {STATE_LABEL[s]} <em>{euro(x[s])}</em></span>)}</>:<span>Sem movimentos</span>}</div>:null}}/>
   {STATES.map(s=><Bar key={s} dataKey={s} stackId="a" fill={`var(--color-${s})`} stroke="#fff" strokeWidth={1} maxBarSize={34} isAnimationActive={false} cursor="pointer" onClick={(b:{payload?:{key:string}})=>b.payload&&open(b.payload.key)}/>)}</BarChart></ChartContainer>;
}

const Head=({first}:{first:string})=><div className="aud-tr aud-th" aria-hidden="true"><span>{first}</span><span>Recebido</span>{STATES.map(s=><span key={s}>{STATE_LABEL[s]}</span>)}<span/></div>;
const Money=({t}:{t:Totals})=><><span className="aud-num main">{euro(t.total)}</span>{STATES.map(s=><span key={s} className={'aud-num s-'+s+(t[s]?'':' zero')} data-l={STATE_LABEL[s]}>{t[s]?euro(t[s]):'–'}</span>)}</>;
type View={days:Map<string,PeriodDay>,cells:Cell[],issues:PeriodIssue[],all:string[]};
/** O mesmo dinheiro visto de cinco maneiras, uma de cada vez. A lista tem os valores exatos. */
function Explore({v,filter,setFilter,goDay,setRange}:{v:View,filter:Filter,setFilter:(f:Partial<Filter>)=>void,goDay:(d:string)=>void,setRange:(r:Range)=>void}){
 const [by,setByState]=useState(kept.by),[listed,setListState]=useState(kept.list),setBy=(b:By)=>{kept.by=b;setByState(b)},setList=(l:boolean)=>{kept.list=l;setListState(l)};
 return <section className="aud-block"><div className="aud-block-head sum-h"><h2>De onde veio o dinheiro</h2><div className="ops-switch sum-view" role="group" aria-label="Mostrar como"><button type="button" aria-pressed={!listed} onClick={()=>setList(false)}>Gráfico</button><button type="button" aria-pressed={listed} onClick={()=>setList(true)}>Lista</button></div></div>
  <div className="sum-by"><div className="aud-tabs" role="group" aria-label="Agrupar por">{BY.map(([k,l])=><button type="button" key={k} aria-pressed={by===k} onClick={()=>setBy(k)}>{l}</button>)}</div>{!listed&&<div className="aud-legend">{STATES.map(s=><span key={s}><Dot s={s}/> {STATE_LABEL[s]}</span>)}</div>}</div>
  {by!=='day'?<Split by={by} listed={listed} cells={v.cells} filter={filter} setFilter={setFilter}/>:listed?<DayTable all={v.all} days={v.days} issues={v.issues} goDay={goDay}/>:v.cells.length?<Flow days={v.all.map(x=>({day:x,t:sumUp(v.days.get(x)?.cells||[])}))} goDay={goDay} setRange={setRange}/>:<p className="aud-none">Não há pagamentos com estes filtros.</p>}</section>;
}
/** Por meio, caixa, utilizador ou alojamento. Carregar numa linha filtra todo o resumo por ela. */
function Split({by,listed,cells,filter,setFilter}:{by:Exclude<By,'day'>,listed:boolean,cells:Cell[],filter:Filter,setFilter:(f:Partial<Filter>)=>void}){
 const [all,setAll]=useState(''),rows=useMemo(()=>{const m=new Map<string,Cell[]>();for(const c of cells){const l=m.get(c[by]);if(l)l.push(c);else m.set(c[by],[c])}return [...m].map(([k,l])=>({k,t:sumUp(l)})).sort((a,b)=>b.t.total-a.t.total)},[cells,by]);
 const name=(k:string)=>by==='group'?GROUP_LABEL[k as Group]:k||(by==='house'?'Sem fatura ligada':'Sem nome'),toggle=(k:string)=>setFilter({[by]:filter[by]===k?'':k}),size=(t:Totals)=>STATES.reduce((n,s)=>n+Math.abs(t[s]),0),top=Math.max(1,...rows.map(r=>size(r.t)));
 if(!rows.length)return <p className="aud-none">Não há pagamentos com estes filtros.</p>;
 if(!listed){const shown=all===by?rows:rows.slice(0,10);return <><div className="sum-bars">{shown.map(({k,t})=><button type="button" key={k} disabled={!k} aria-pressed={!!k&&filter[by]===k} title={filter[by]===k?'Retirar este filtro':'Ver só isto'} onClick={()=>toggle(k)}><span><strong>{name(k)}</strong><small>{plural(t.count,'pagamento','pagamentos')} · {share(t)}% provado</small></span><span className="sum-bar" aria-hidden="true"><span style={{width:`${size(t)/top*100}%`}}><ProofBar t={t}/></span></span><b>{euro(t.total)}</b></button>)}</div>{rows.length>shown.length&&<button type="button" className="aud-link aud-all" onClick={()=>setAll(by)}>Mostrar os {rows.length}</button>}</>}
 return <div className="aud-table"><Head first={BY.find(b=>b[0]===by)![2]}/>{rows.map(({k,t})=><button type="button" className="aud-tr" key={k} disabled={!k} aria-pressed={!!k&&filter[by]===k} title={filter[by]===k?'Retirar este filtro':'Ver só isto'} onClick={()=>toggle(k)}><span className="aud-name"><strong>{name(k)}</strong><small>{plural(t.count,'pagamento','pagamentos')}{t.count>0&&` · ${share(t)}% provado`}</small></span><Money t={t}/>{filter[by]===k&&k?<X size={16} aria-hidden="true"/>:<ChevronRight size={16} aria-hidden="true"/>}</button>)}
  {rows.length>1&&<div className="aud-tr aud-sumrow"><span className="aud-name"><strong>Total</strong></span><Money t={sumUp(cells)}/><span/></div>}</div>;
}

/** Todos os dias do período, incluindo os que ainda não foram importados. */
function DayTable({all,days,issues,goDay}:{all:string[],days:Map<string,PeriodDay>,issues:PeriodIssue[],goDay:(d:string)=>void}){
 const [only,setOnly]=useState<''|'missing'|'open'|'closed'>(''),[limit,setLimit]=useState(31),todo=useMemo(()=>{const m=new Map<string,number>();for(const i of issues)if(i.scope==='day'&&i.level!=='info'&&!i.note)m.set(i.day,(m.get(i.day)||0)+1);return m},[issues]);
 const kind=(x:string)=>{const r=days.get(x);return !r?.files.includes('diary')?'missing' as const:r.status},shown=[...all].reverse().filter(x=>!only||kind(x)===only),n=(k:string)=>all.filter(x=>kind(x)===k).length;
 // Três ou mais dias seguidos por importar ocupam uma só linha; carregar nela mostra-os um a um.
 const rows=useMemo(()=>{const out:{x:string,run:number}[]=[];for(let i=0;i<shown.length;){let j=i;while(!only&&j<shown.length&&!days.get(shown[j])?.files.length)j++;const run=j-i;if(run>2){out.push({x:shown[i],run});i=j}else{out.push({x:shown[i],run:0});i++}}return out},[shown.length,only,days,all]);// eslint-disable-line react-hooks/exhaustive-deps
 return <><div className="aud-tabs sum-days" role="group" aria-label="Mostrar dias">{([['','Todos',all.length],['missing','Por importar',n('missing')],['open','Abertos',n('open')],['closed','Fechados',n('closed')]] as const).map(([k,l,c])=><button type="button" key={k} aria-pressed={only===k} onClick={()=>{setOnly(k);setLimit(31)}}>{l} {c}</button>)}</div>
  {rows.length?<div className="aud-daylist"><div className="aud-dr aud-th" aria-hidden="true"><span>Dia</span><span>Recebido</span><span>Provado</span><span>Por resolver</span><span>Ficheiros</span><span/></div>{rows.slice(0,limit).map(({x,run})=>{if(run)return <button type="button" className="aud-dr off run" key={x} onClick={()=>{setOnly('missing');setLimit(31)}}><strong>{dayPt(addDay(x,1-run)).slice(0,5)} a {dayPt(x)}</strong><small className="aud-missing">{run} dias por importar</small><ChevronRight size={16} aria-hidden="true"/></button>;const r=days.get(x),t=sumUp(r?.cells||[]),k=kind(x),miss=DAILY.filter(f=>!r?.files.includes(f)),left=todo.get(x)||0;
   return <button type="button" className={'aud-dr'+(k==='missing'?' off':'')} key={x} onClick={()=>goDay(x)}><strong>{dayPt(x)}{k==='closed'&&<Lock size={13} aria-label="Fechado"/>}</strong><span className="aud-num main">{k==='missing'?'–':euro(t.total)}</span><span className="aud-prove">{t.count>0&&<><ProofBar small t={t}/><small>{share(t)}%</small></>}</span><span className={'aud-num'+(left?' s-missing':' zero')} data-l="Por resolver">{k==='missing'?'–':left}</span><small className="aud-missing">{miss.length===DAILY.length?'Por importar':miss.length?`Falta ${miss.map(f=>FILE_LABEL[f].toLowerCase()).join(' e ')}`:'Completo'}</small><ChevronRight size={16} aria-hidden="true"/></button>})}</div>:<p className="aud-none">Nenhum dia nesta situação.</p>}
  {rows.length>limit&&<button type="button" className="aud-link aud-all" onClick={()=>setLimit(limit+100)}>Mostrar mais {Math.min(100,rows.length-limit)}</button>}</>;
}
