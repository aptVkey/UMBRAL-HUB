"use client";
import {useMemo,useState,type ReactNode} from 'react';
import {Bar,BarChart,CartesianGrid,XAxis,YAxis} from 'recharts';
import {ChevronRight,CircleCheck,FileUp,Lock,X} from 'lucide-react';
import {ChartContainer,ChartTooltip,type ChartConfig} from '@/components/ui/chart';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Skeleton} from '@/components/ui/skeleton';
import {RangePicker} from '@/components/range-picker';
import {BankList,Dot,Empty,ErrorLine,IssueList,nav,NO_FILTER,ProofBar,STATES,useAudit,WAIT,yesterday,type Filter as LedgerFilter} from '@/components/audit-ui';
import {addDay,DAILY,dayPt,euro,FILE_LABEL,GROUP_LABEL,GROUPS,MAX_PERIOD,nights,plural,STATE_LABEL,type Cell,type Group,type MoveState,type Period,type PeriodDay,type PeriodIssue,type Totals} from '@/lib/audit';

type Range={from:string,to:string};
type Filter={house:string,group:Group|'',cashbox:string,user:string};
type By='group'|'cashbox'|'user'|'house';
type Panel='slips'|'cash'|'bank'|'booking'|'stays'|'other';
const NONE:Filter={house:'',group:'',cashbox:'',user:''};
const BY:[By,string,string][]=[['group','Meio','Meio de pagamento'],['cashbox','Caixa','Caixa'],['user','Utilizador','Utilizador'],['house','Alojamento','Alojamento']];
const BANK:Group[]=['transfer','online','other'];
/** O que foi escolhido mantém-se ao ir ver um dia e voltar. */
const kept:{range:Range|null,filter:Filter,by:By,panel:Panel}={range:null,filter:NONE,by:'group',panel:'slips'};

const sumUp=(l:Cell[])=>l.reduce((t,c)=>{t.total+=c.cents;t[c.state]+=c.cents;t.count+=c.count;return t},{total:0,ok:0,confirm:0,waiting:0,missing:0,count:0} as Totals);
const add=(l:{cents:number}[])=>l.reduce((n,x)=>n+Math.abs(x.cents),0);
const share=(t:Totals)=>t.total>0?Math.max(0,Math.min(100,Math.floor(t.ok/t.total*100))):t.count?t.ok===t.total?100:0:0;
const MONTHS=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'],monthOf=(d:string)=>`${MONTHS[+d.slice(5,7)-1]} ${d.slice(2,4)}`;
const monthEnd=(d:string)=>addDay(addDay(d.slice(0,8)+'01',31).slice(0,8)+'01',-1);
const short=(c:number)=>Math.abs(c)>=100000?`${(c/100000).toLocaleString('pt-PT',{maximumFractionDigits:1})} mil €`:`${Math.round(c/100)} €`;
const chart=Object.fromEntries(STATES.map(s=>[s,{label:STATE_LABEL[s],color:`var(--${s})`}])) as ChartConfig;
/** A que meios de pagamento diz respeito cada tipo de diferença. */
const groupsOf=(type:string):Group[]=>/^(card|slip|closing)/.test(type)?['card']:type==='cash_diff'?['cash']:/booking/.test(type)?['booking']:type==='transfer_late'?BANK:[];
const panelOf=(i:PeriodIssue):Panel=>i.type==='card_no_slip'?'slips':i.type==='cash_diff'?'cash':i.type==='transfer_late'?'bank':i.scope==='stay'?'stays':i.type.startsWith('booking')?'booking':'other';
function presets(first:string,last:string):[string,Range][]{
 const y=yesterday(),t=addDay(y,1),before=addDay(t.slice(0,8)+'01',-1),oldest=addDay(last||t,1-MAX_PERIOD);
 return [['7 dias',{from:addDay(y,-6),to:y}],['Este mês',{from:t.slice(0,8)+'01',to:monthEnd(t)}],['Mês passado',{from:before.slice(0,8)+'01',to:before}],['Este ano',{from:t.slice(0,4)+'-01-01',to:t.slice(0,4)+'-12-31'}],...(first?[['Tudo',{from:first>oldest?first:oldest,to:last}] as [string,Range]]:[])];
}

/** Auditoria → Resumo: tudo o que se passou num período, com filtros. As contas vêm do mesmo motor do Fecho de Caixa. */
export default function AuditSummary({desc,onTab}:{desc:string,onTab:(t:string)=>void}){
 const [range,setRangeState]=useState(kept.range),[filter,setFilterState]=useState(kept.filter),{data:d,error,busy,reload}=useAudit<Period>(range?`/api/audit/summary?from=${range.from}&to=${range.to}`:'/api/audit/summary');
 const setRange=(r:Range)=>{kept.range=r;setRangeState(r)},setFilter=(f:Partial<Filter>)=>{kept.filter={...filter,...f};setFilterState(kept.filter)};
 const now=range||(d?{from:d.from,to:d.to}:null),cells=useMemo(()=>d?.days.flatMap(x=>x.cells)||[],[d]);
 const options=(k:keyof Filter)=>[...new Set([...cells.map(c=>c[k] as string),...(filter[k]?[filter[k] as string]:[])])].filter(Boolean).sort((a,b)=>k==='group'?GROUPS.indexOf(a as Group)-GROUPS.indexOf(b as Group):a.localeCompare(b,'pt'));
 const pick=(k:keyof Filter,all:string)=><NativeSelect aria-label={all} value={filter[k]} onChange={e=>setFilter({[k]:e.target.value})}><NativeSelectOption value="">{all}</NativeSelectOption>{options(k).map(o=><NativeSelectOption key={o} value={o}>{k==='group'?GROUP_LABEL[o as Group]:o}</NativeSelectOption>)}</NativeSelect>;
 return <><div className="page-heading ops-heading"><div><div className="eyebrow">AUDITORIA</div><h1>Resumo</h1><p>{desc}</p></div></div>
  {error&&!d?<ErrorLine text={error} retry={reload}/>:!d||!now?<div className="loading-list" role="status" aria-label="A carregar"><Skeleton className="h-28"/><Skeleton className="h-64"/></div>:!d.first?<Empty icon={<FileUp/>} title="Ainda não há dias importados">Importa os ficheiros do PMS em Fecho de Caixa. O resumo aparece aqui.</Empty>:<>
   <div className="aud-tools"><div className="ops-switch" role="group" aria-label="Período">{presets(d.first,d.last).map(([l,r])=><button type="button" key={l} aria-pressed={r.from===now.from&&r.to===now.to} onClick={()=>setRange(r)}>{l}</button>)}</div>
    <RangePicker from={now.from} to={now.to} max={MAX_PERIOD} startLabel={x=>`Só o dia ${x}`} onChange={(from,to)=>setRange({from,to})} onStart={x=>setRange({from:x,to:x})}/></div>
   <div className="ops-filters">{pick('house','Todos os alojamentos')}{pick('group','Todos os meios')}{pick('cashbox','Todas as caixas')}{pick('user','Todos os utilizadores')}{Object.values(filter).some(Boolean)&&<button type="button" className="aud-link" onClick={()=>setFilter(NONE)}><X size={15}/> Limpar</button>}</div>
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
 const have=v.all.filter(x=>v.days.get(x)?.files.includes('diary')).length,closed=v.all.filter(x=>v.days.get(x)?.status==='closed').length,t=v.total;
 return <><p className="aud-cover">{d.from===d.to?dayPt(d.from):`De ${dayPt(d.from)} a ${dayPt(d.to)}`}: {plural(have,'dia importado','dias importados')}, {plural(closed,'fechado','fechados')}{v.all.length>have&&<>. <b>{v.all.length-have===1?'Falta 1 dia':`Faltam ${v.all.length-have} dias`} por importar</b>, por isso os totais ainda não são os do período inteiro</>}.</p>
  <section className="aud-head"><div className="aud-total"><span>Recebido no PMS</span><strong>{euro(t.total)}</strong><small>{plural(t.count,'pagamento','pagamentos')}{t.count>0&&` · ${share(t)}% provado`}</small></div>
   <div className="aud-proof"><ProofBar t={t}/><ul>{STATES.map(s=><li key={s}><div><span><Dot s={s}/> {STATE_LABEL[s]}</span><strong>{euro(t[s])}</strong></div></li>)}</ul>
    {v.billed&&<p>Faturado {v.billed.days===1?'no dia com':`nos ${v.billed.days} dias com`} diário e faturas: <b>{euro(v.billed.cents)}</b>. {v.billed.cents===v.billed.got?'Igual ao recebido.':`${euro(Math.abs(v.billed.cents-v.billed.got))} ${v.billed.cents>v.billed.got?'acima':'abaixo'} do recebido.`}</p>}</div></section>
  {!have&&!v.issues.length?<p className="aud-none aud-nodata">Ainda não há dias importados neste período. Importa os ficheiros do PMS em Fecho de Caixa, ou escolhe outras datas.</p>:<Todo d={d} days={[...v.days.values()]} issues={v.issues} cells={v.cells} filter={filter} setFilter={setFilter} reload={reload} goDay={goDay} goLedger={goLedger} onTab={onTab}/>}
  <Flow days={v.all.map(x=>({day:x,t:sumUp(v.days.get(x)?.cells||[])}))} goDay={goDay} setRange={setRange}/>
  {have>0&&<Split cells={v.cells} filter={filter} setFilter={setFilter}/>}
  <DayTable key={d.from+d.to} all={v.all} days={v.days} issues={v.issues} goDay={goDay}/></>;
}

/** O que falta, por tipo. Cada número abre a sua lista logo por baixo. */
function Todo({d,days,issues,cells,filter,setFilter,reload,goDay,goLedger,onTab}:{d:Period,days:PeriodDay[],issues:PeriodIssue[],cells:Cell[],filter:Filter,setFilter:(f:Partial<Filter>)=>void,reload:()=>Promise<unknown>,goDay:(d:string)=>void,goLedger:(d:string,f:Partial<LedgerFilter>)=>void,onTab:(t:string)=>void}){
 const [panel,setPanelState]=useState(kept.panel),setPanel=(p:Panel)=>{kept.panel=p;setPanelState(p)},{group,house,user,cashbox}=filter,not=(...g:Group[])=>!!group&&!g.includes(group);
 const all=(p:Panel)=>issues.filter(i=>panelOf(i)===p&&i.level!=='info'),left=(p:Panel)=>all(p).filter(i=>!i.note),slips=left('slips'),unbilled=left('stays'),other=left('other'),waits=issues.filter(i=>i.type.startsWith('wait_'));
 const cash=days.flatMap(x=>x.cash.filter(c=>!cashbox||c.cashbox===cashbox).map(c=>({...c,day:x.day}))),toCount=cash.filter(c=>c.counted===null),counted=cash.filter(c=>c.counted!==null),diff=counted.reduce((n,c)=>n+c.counted!-c.expected,0);
 const bank=cells.filter(c=>BANK.includes(c.group)&&c.state==='confirm'),booking=cells.filter(c=>c.group==='booking'&&c.state!=='ok'),late=left('booking'),pays=d.payouts.filter(p=>!house||p.house.split(', ').includes(house)),hits=booking.filter(c=>c.state==='confirm'),times=(l:Cell[])=>l.reduce((n,c)=>n+c.count,0),sum=(l:Cell[])=>l.reduce((n,c)=>n+c.cents,0);
 // Nem tudo se pode dividir por todos os filtros: nesses casos diz-se porquê, em vez de mostrar um zero enganador.
 const off:Record<Panel,string>={slips:not('card')?'Só há talões nos pagamentos com cartão.':'',cash:not('cash')?'Só se conta o dinheiro.':house||user?'As caixas são contadas por inteiro: não se dividem por alojamento nem por utilizador.':'',bank:not(...BANK)?'Só se confirmam no banco as transferências e os pagamentos online.':'',booking:not('booking')?'Só os pagamentos da Booking.':'',stays:group||user||cashbox?'As reservas não têm caixa, utilizador nem meio de pagamento. Filtra só por alojamento.':'',other:''};
 const tabs:[Panel,string,number,string][]=[['slips','Talões em falta',slips.length,euro(add(slips))],['cash','Caixas por contar',toCount.length,!cash.length?'não entrou dinheiro':counted.length?diff?`${euro(Math.abs(diff))} ${diff>0?'a mais':'a menos'} nas contadas`:'as contadas estão certas':euro(toCount.reduce((n,c)=>n+c.expected,0))],['bank','Por ver no banco',times(bank),euro(sum(bank))],['booking','Booking por receber',times(booking),euro(sum(booking))+(hits.length?` · ${times(hits)} com match`:'')],['stays','Reservas por acertar',unbilled.length,euro(add(unbilled))],['other','Outras diferenças',other.length,euro(add(other))]];
 const good=(text:string)=><p className="aud-good"><CircleCheck size={18}/> {text}</p>,list=(p:Panel,text:string)=>all(p).length?<IssueList key={p} first={6} list={[...all(p)].sort((a,b)=>+!!a.note-+!!b.note)} can={d.canEdit} reload={reload} onDay={goDay}/>:good(text);
 return <section className="aud-block"><div className="aud-block-head"><h2>O que falta</h2></div>
  <div className="aud-kpis" role="group" aria-label="O que falta">{tabs.map(([k,l,n,s])=><button type="button" key={k} aria-pressed={panel===k} onClick={()=>setPanel(k)}><span>{l}</span><strong className={!off[k]&&n===0?'zero':''}>{off[k]?'–':n}</strong><small>{off[k]?'não se aplica':n||k==='cash'?s:'tudo certo'}</small></button>)}</div>
  <div className="aud-panel">{d.more&&<p className="aud-tip">Há mais de 3000 diferenças neste período. Escolhe um período mais curto para as veres todas.</p>}
   {off[panel]?<p className="aud-none">{off[panel]}</p>
   :panel==='slips'?<div className="aud-cols wide"><div>{d.review>0&&<p className="aud-tip">{plural(d.review,'talão enviado está','talões enviados estão')} por confirmar. <button type="button" onClick={()=>onTab('Talões')}>Ver talões</button></p>}{list('slips','Não falta nenhum talão neste período.')}</div><aside><ByBox slips={slips} cells={cells} on={cashbox} onPick={c=>setFilter({cashbox:c===cashbox?'':c})}/>{!house&&!user&&<Terminals d={d} days={days} cashbox={cashbox}/>}</aside></div>
   :panel==='cash'?<Cash lines={cash} goDay={goDay}/>
   :panel==='bank'?<Bank days={days} late={left('bank')} goLedger={goLedger}/>
   :panel==='booking'?<div className="aud-cols wide"><div>{booking.length>0&&<p className="aud-none">{STATES.filter(s=>s!=='ok'&&booking.some(c=>c.state===s)).map(s=>`${euro(sum(booking.filter(c=>c.state===s)))} ${s==='waiting'?'por pagar ou sem relatório importado':s==='missing'?'já deviam ter sido pagos':'com match, a aguardar o banco'}`).join(', ')}.</p>}<h3>Para ver no banco</h3>{pays.length?<BankList list={pays} can={d.canEdit} reload={reload}/>:<p className="aud-none">Não há pagamentos da Booking importados neste período.</p>}<h3>Atrasados</h3>{list('booking',late.length?'':'Sem atrasos nos relatórios da Booking já importados.')}</div><aside><Reports d={d} cells={booking}/></aside></div>
   :panel==='stays'?<div className="aud-cols wide"><div>{list('stays','As reservas com saída neste período estão certas ou dentro do prazo.')}</div><aside><h3>Ainda dentro do prazo</h3>{waits.length?<ul className="aud-rows">{Object.keys(WAIT).filter(k=>waits.some(i=>i.type===k)).map(k=>{const l=waits.filter(i=>i.type===k);return <li key={k}><div><strong>{WAIT[k]}</strong><small>{plural(l.length,'reserva','reservas')} · a primeira vence a {dayPt(l.map(i=>i.due||'').sort()[0])}</small></div><div className="aud-right"><strong>{euro(add(l))}</strong></div></li>})}</ul>:<p className="aud-none">Nenhuma reserva à espera.</p>}</aside></div>
   :list('other','Não há outras diferenças neste período.')}</div></section>;
}
/** Quantos talões faltam em cada caixa, e de quantos pagamentos com cartão. */
function ByBox({slips,cells,on,onPick}:{slips:PeriodIssue[],cells:Cell[],on:string,onPick:(c:string)=>void}){
 const cards=cells.filter(c=>c.group==='card'),boxes=[...new Set([...slips.map(i=>i.cashbox),...cards.map(c=>c.cashbox)])].map(b=>({b,l:slips.filter(i=>i.cashbox===b),n:cards.filter(c=>c.cashbox===b).reduce((n,c)=>n+c.count,0)})).sort((x,y)=>y.l.length-x.l.length||x.b.localeCompare(y.b,'pt'));
 return <><h3>Por caixa</h3>{boxes.length?<ul className="aud-rows">{boxes.map(({b,l,n})=><li key={b}><div><button type="button" className="aud-linkname" aria-pressed={on===b} onClick={()=>onPick(b)}>{b||'Sem caixa'}</button><small>{plural(n,'pagamento','pagamentos')} com cartão</small></div><div className="aud-right"><strong>{l.length?euro(add(l)):'completa'}</strong>{l.length>0&&<small className="bad">{l.length===1?'falta 1 talão':`faltam ${l.length} talões`}</small>}</div></li>)}</ul>:<p className="aud-none">Não houve pagamentos com cartão.</p>}</>;
}
/** Cada alojamento tem a sua conta na Booking e o seu relatório: mostra os que faltam, do maior valor para o menor. */
function Reports({d,cells}:{d:Period,cells:Cell[]}){
 const [all,setAll]=useState(false),rows=[...new Set([...cells.map(c=>c.house),...Object.keys(d.bookingHouses)])].filter(Boolean).map(h=>({h,until:(d.bookingHouses[h]||[]).map(s=>s.from===s.until?`a ${dayPt(s.from)}`:`de ${dayPt(s.from)} a ${dayPt(s.until)}`).join(', '),c:cells.filter(x=>x.house===h&&x.state!=='confirm').reduce((n,x)=>n+x.cents,0)})).filter(r=>r.c||r.until).sort((a,b)=>+!!a.until-+!!b.until||b.c-a.c),miss=rows.filter(r=>!r.until).length;
 if(!rows.length)return null;
 return <><h3>Relatórios por alojamento{miss>0&&<small>{miss===1?'falta 1':`faltam ${miss}`}</small>}</h3><ul className="aud-rows">{(all?rows:rows.slice(0,8)).map(r=><li key={r.h}><div><strong>{r.h}</strong><small className={r.until?'':'bad'}>{r.until?`pagamentos ${r.until}`:'relatório por importar'}</small></div><div className="aud-right"><strong>{euro(r.c)}</strong><small>por receber</small></div></li>)}</ul>{rows.length>8&&!all&&<button type="button" className="aud-link" onClick={()=>setAll(true)}>Mostrar os {rows.length}</button>}</>;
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
 const data=[...m.values()];if(data.filter(x=>x.count).length<2)return null;
 const open=(key:string)=>{const x=data.find(r=>r.key===key);if(x?.count){if(daily)goDay(key);else setRange({from:key,to:monthEnd(key)})}};
 return <section className="aud-block"><div className="aud-block-head"><h2>Recebido por {daily?'dia':'mês'}</h2><div className="aud-legend">{STATES.map(s=><span key={s}><Dot s={s}/> {STATE_LABEL[s]}</span>)}</div></div>
  <ChartContainer config={chart} className="aud-chart" role="img" aria-label={`Valor recebido por ${daily?'dia':'mês'}, dividido por estado. Os mesmos valores estão na tabela Dia a dia.`}><BarChart data={data} stackOffset="sign" margin={{left:0,right:8,top:14,bottom:0}}>
   <CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="key" tickLine={false} axisLine={false} tickMargin={10} minTickGap={14} tickFormatter={(k:string)=>daily?dayPt(k).slice(0,5):monthOf(k)}/><YAxis width={76} tickLine={false} axisLine={false} tickFormatter={short}/>
   <ChartTooltip cursor={{fill:'#f1f2f8'}} content={({active,payload})=>{const x=active?payload?.[0]?.payload as (Totals&{key:string})|undefined:undefined;return x?<div className="aud-hover"><strong>{daily?dayPt(x.key):monthOf(x.key)}</strong>{x.count?<><b>{euro(x.total)}</b>{STATES.filter(s=>x[s]).map(s=><span key={s}><Dot s={s}/> {STATE_LABEL[s]} <em>{euro(x[s])}</em></span>)}</>:<span>Sem movimentos</span>}</div>:null}}/>
   {STATES.map(s=><Bar key={s} dataKey={s} stackId="a" fill={`var(--color-${s})`} stroke="#fff" strokeWidth={1} maxBarSize={34} isAnimationActive={false} cursor="pointer" onClick={(b:{payload?:{key:string}})=>b.payload&&open(b.payload.key)}/>)}</BarChart></ChartContainer></section>;
}

const Head=({first}:{first:string})=><div className="aud-tr aud-th" aria-hidden="true"><span>{first}</span><span>Recebido</span>{STATES.map(s=><span key={s}>{STATE_LABEL[s]}</span>)}<span/></div>;
const Money=({t}:{t:Totals})=><><span className="aud-num main">{euro(t.total)}</span>{STATES.map(s=><span key={s} className={'aud-num s-'+s+(t[s]?'':' zero')} data-l={STATE_LABEL[s]}>{t[s]?euro(t[s]):'–'}</span>)}</>;
/** O recebido por meio, caixa, utilizador ou alojamento. Carregar numa linha filtra todo o resumo por ela. */
function Split({cells,filter,setFilter}:{cells:Cell[],filter:Filter,setFilter:(f:Partial<Filter>)=>void}){
 const [by,setByState]=useState(kept.by),setBy=(b:By)=>{kept.by=b;setByState(b)},rows=useMemo(()=>{const m=new Map<string,Cell[]>();for(const c of cells){const l=m.get(c[by]);if(l)l.push(c);else m.set(c[by],[c])}return [...m].map(([k,l])=>({k,t:sumUp(l)})).sort((a,b)=>by==='group'?GROUPS.indexOf(a.k as Group)-GROUPS.indexOf(b.k as Group):b.t.total-a.t.total)},[cells,by]);
 return <section className="aud-block"><div className="aud-block-head"><h2>Como foi recebido</h2><div className="aud-tabs" role="group" aria-label="Agrupar por">{BY.map(([k,l])=><button type="button" key={k} aria-pressed={by===k} onClick={()=>setBy(k)}>{l}</button>)}</div></div>
  {rows.length?<div className="aud-table"><Head first={BY.find(b=>b[0]===by)![2]}/>{rows.map(({k,t})=><button type="button" className="aud-tr" key={k} disabled={!k} aria-pressed={!!k&&filter[by]===k} title={filter[by]===k?'Retirar este filtro':'Ver só isto'} onClick={()=>setFilter({[by]:filter[by]===k?'':k})}><span className="aud-name"><strong>{by==='group'?GROUP_LABEL[k as Group]:k||(by==='house'?'Sem fatura ligada':'Sem nome')}</strong><small>{plural(t.count,'pagamento','pagamentos')}{t.count>0&&` · ${share(t)}% provado`}</small></span><Money t={t}/>{filter[by]===k&&k?<X size={16} aria-hidden="true"/>:<ChevronRight size={16} aria-hidden="true"/>}</button>)}
   {rows.length>1&&<div className="aud-tr aud-sumrow"><span className="aud-name"><strong>Total</strong></span><Money t={sumUp(cells)}/><span/></div>}</div>:<p className="aud-none">Não há pagamentos com estes filtros.</p>}</section>;
}

/** Todos os dias do período, incluindo os que ainda não foram importados. */
function DayTable({all,days,issues,goDay}:{all:string[],days:Map<string,PeriodDay>,issues:PeriodIssue[],goDay:(d:string)=>void}){
 const [only,setOnly]=useState<''|'missing'|'open'|'closed'>(''),[limit,setLimit]=useState(31),todo=useMemo(()=>{const m=new Map<string,number>();for(const i of issues)if(i.scope==='day'&&i.level!=='info'&&!i.note)m.set(i.day,(m.get(i.day)||0)+1);return m},[issues]);
 const kind=(x:string)=>{const r=days.get(x);return !r?.files.includes('diary')?'missing' as const:r.status},shown=[...all].reverse().filter(x=>!only||kind(x)===only),n=(k:string)=>all.filter(x=>kind(x)===k).length;
 // Três ou mais dias seguidos por importar ocupam uma só linha; carregar nela mostra-os um a um.
 const rows=useMemo(()=>{const out:{x:string,run:number}[]=[];for(let i=0;i<shown.length;){let j=i;while(!only&&j<shown.length&&!days.get(shown[j])?.files.length)j++;const run=j-i;if(run>2){out.push({x:shown[i],run});i=j}else{out.push({x:shown[i],run:0});i++}}return out},[shown.length,only,days,all]);// eslint-disable-line react-hooks/exhaustive-deps
 return <section className="aud-block"><div className="aud-block-head"><h2>Dia a dia</h2><div className="aud-tabs" role="group" aria-label="Mostrar dias">{([['','Todos',all.length],['missing','Por importar',n('missing')],['open','Abertos',n('open')],['closed','Fechados',n('closed')]] as const).map(([k,l,c])=><button type="button" key={k} aria-pressed={only===k} onClick={()=>{setOnly(k);setLimit(31)}}>{l} {c}</button>)}</div></div>
  {rows.length?<div className="aud-daylist"><div className="aud-dr aud-th" aria-hidden="true"><span>Dia</span><span>Recebido</span><span>Provado</span><span>Por resolver</span><span>Ficheiros</span><span/></div>{rows.slice(0,limit).map(({x,run})=>{if(run)return <button type="button" className="aud-dr off run" key={x} onClick={()=>{setOnly('missing');setLimit(31)}}><strong>{dayPt(addDay(x,1-run)).slice(0,5)} a {dayPt(x)}</strong><small className="aud-missing">{run} dias por importar</small><ChevronRight size={16} aria-hidden="true"/></button>;const r=days.get(x),t=sumUp(r?.cells||[]),k=kind(x),miss=DAILY.filter(f=>!r?.files.includes(f)),left=todo.get(x)||0;
   return <button type="button" className={'aud-dr'+(k==='missing'?' off':'')} key={x} onClick={()=>goDay(x)}><strong>{dayPt(x)}{k==='closed'&&<Lock size={13} aria-label="Fechado"/>}</strong><span className="aud-num main">{k==='missing'?'–':euro(t.total)}</span><span className="aud-prove">{t.count>0&&<><ProofBar small t={t}/><small>{share(t)}%</small></>}</span><span className={'aud-num'+(left?' s-missing':' zero')} data-l="Por resolver">{k==='missing'?'–':left}</span><small className="aud-missing">{miss.length===DAILY.length?'Por importar':miss.length?`Falta ${miss.map(f=>FILE_LABEL[f].toLowerCase()).join(' e ')}`:'Completo'}</small><ChevronRight size={16} aria-hidden="true"/></button>})}</div>:<p className="aud-none">Nenhum dia nesta situação.</p>}
  {rows.length>limit&&<button type="button" className="aud-link aud-all" onClick={()=>setLimit(limit+100)}>Mostrar mais {Math.min(100,rows.length-limit)}</button>}</section>;
}
