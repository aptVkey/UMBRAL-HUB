"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Bar,BarChart,CartesianGrid,Line,LineChart,XAxis,YAxis} from 'recharts';
import {TrendingUp,Plus,Upload,Download,LoaderCircle,Save,Trash2,Euro,ShoppingCart,Target,Repeat,Percent,MousePointerClick,Receipt,Wallet,ArrowUp,ArrowDown,Info,ChartColumnBig,FileSpreadsheet,RefreshCw,Filter,TriangleAlert,ChevronLeft,ChevronRight,CalendarDays,ArrowLeftRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from '@/components/ui/alert-dialog';
import {ChartContainer,ChartTooltip,ChartTooltipContent,ChartLegend,ChartLegendContent,type ChartConfig} from '@/components/ui/chart';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {Skeleton} from '@/components/ui/skeleton';
import {toast} from 'sonner';
import {GA_STEPS,sumDays,type GaDay} from '@/lib/analytics';
import {CHANNELS,SOURCES,PERIODS,CSV_COLUMNS,METRIC_HELP,mediaDaySchema,emptyDay,totals,metrics,periodRange,compareRange,COMPARES,daysBetween,addDays,parseCsv,toCsv,num,type PeriodId,type CompareId,type MediaDay,type SavedMediaDay,type ChannelKey} from '@/lib/ecommerce';

const SUBTABS=[{id:'media',label:'Media Buying Results',icon:TrendingUp}] as const;
const eur=(n:number|null,d=0)=>n===null?'—':new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR',minimumFractionDigits:d,maximumFractionDigits:d}).format(n);
const int=(n:number)=>new Intl.NumberFormat('pt-PT').format(n);
const pct=(n:number|null,d=1)=>n===null?'—':`${(n*100).toFixed(d).replace('.',',')}%`;
const times=(n:number|null)=>n===null?'—':`${n.toFixed(2).replace('.',',')}×`;
const localToday=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const MONTHS=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const dayLabel=(d:string)=>`${Number(d.slice(8))} ${MONTHS[Number(d.slice(5,7))-1]}`;
const fullDate=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'});

export default function Ecommerce(){
 const [tab,setTab]=useState<typeof SUBTABS[number]['id']>('media');
 return <div className="ecom">
  <div className="page-heading"><div><div className="eyebrow">ECOMMERCE</div><h1>Ecommerce</h1><p>Investimento em marketing digital, tráfego e vendas do website e do departamento de reservas.</p></div></div>
  <div className="ecom-subtabs" role="tablist" aria-label="Secções de Ecommerce">{SUBTABS.map(s=><button key={s.id} type="button" role="tab" aria-selected={tab===s.id} className={tab===s.id?'on':''} onClick={()=>setTab(s.id)}><s.icon/> {s.label}</button>)}</div>
  {tab==='media'&&<MediaBuying/>}
 </div>;
}

type Api={error?:string,days?:SavedMediaDay[],range?:{first:string|null,last:string|null,count:number},canEdit?:boolean,day?:SavedMediaDay,imported?:number};
type GaState={property:string,lastRunAt:string|null,lastOkAt:string|null,lastError:string,first:string|null,last:string|null,count:number,connected:boolean,authorized:boolean,authError:string};
type GaApi={error?:string,days?:GaDay[],state?:GaState,canSync?:boolean};
type Form={day:string,version:number,google:string,meta:string,tiktok:string,traffic:string,webSales:string,webRevenue:string,directSales:string,directRevenue:string,notes:string};
const money=(n:number)=>n?String(n).replace('.',','):'';
const toForm=(d:MediaDay):Form=>({day:d.day,version:d.version,google:money(d.spend.google),meta:money(d.spend.meta),tiktok:money(d.spend.tiktok),traffic:d.traffic?String(d.traffic):'',webSales:d.webSales?String(d.webSales):'',webRevenue:money(d.webRevenue),directSales:d.directSales?String(d.directSales):'',directRevenue:money(d.directRevenue),notes:d.notes});
const fromForm=(f:Form)=>({day:f.day,version:f.version,spend:{google:num(f.google),meta:num(f.meta),tiktok:num(f.tiktok)},traffic:num(f.traffic),webSales:num(f.webSales),webRevenue:num(f.webRevenue),directSales:num(f.directSales),directRevenue:num(f.directRevenue),notes:f.notes});

const spendConfig=Object.fromEntries(CHANNELS.map(c=>[c.key,{label:c.label,color:c.color}])) satisfies ChartConfig;
const salesConfig={web:{label:SOURCES.web.label,color:SOURCES.web.color},direct:{label:SOURCES.direct.label,color:SOURCES.direct.color}} satisfies ChartConfig;
const trafficConfig={traffic:{label:'Tráfego',color:'#4a52b0'}} satisfies ChartConfig;

function MediaBuying(){
 const today=localToday();
 const [period,setPeriod]=useState<PeriodId>('month'),[custom,setCustom]=useState({from:addDays(today,-29),to:today});
 const [compare,setCompare]=useState<CompareId>('previous'),[compareYear,setCompareYear]=useState(Number(today.slice(0,4))-1);
 const [days,setDays]=useState<SavedMediaDay[]>([]),[cmpDays,setCmpDays]=useState<SavedMediaDay[]>([]),[info,setInfo]=useState<{first:string|null,last:string|null,count:number}>({first:null,last:null,count:0}),[canEdit,setCanEdit]=useState(false);
 // "Lifetime" vai do primeiro dia registado até hoje; antes de o saber, pede tudo desde 2000.
 const range=period==='custom'?custom:period==='lifetime'&&!info.first?{from:'2000-01-01',to:today}:periodRange(period,today,info.first);
 const cmpMode:CompareId=period==='lifetime'?'none':compare,cmp=compareRange(cmpMode,range,compareYear);
 const firstYear=Number((info.first||today).slice(0,4)),thisYear=Number(today.slice(0,4)),rangeYear=Number(range.from.slice(0,4));
 const yearOptions=Array.from({length:Math.max(0,thisYear-firstYear+1)},(_,i)=>thisYear-i).filter(y=>y!==rangeYear);
 const cmpShort=cmpMode==='previous'?'vs. período anterior':cmpMode==='lastYear'?'vs. ano anterior':`vs. ${compareYear}`;
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 const [form,setForm]=useState<Form|null>(null),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false),[removing,setRemoving]=useState(false);
 const [importing,setImporting]=useState<{rows:MediaDay[],errors:string[],name:string}|null>(null);
 const [ga,setGa]=useState<{days:GaDay[],state:GaState|null,canSync:boolean}>({days:[],state:null,canSync:false}),[syncing,setSyncing]=useState(false);
 const [page,setPage]=useState(1),[pageSize,setPageSize]=useState(20),tableRef=useRef<HTMLDivElement>(null);
 const fileRef=useRef<HTMLInputElement>(null),seq=useRef(0);
 const validRange=range.from<=range.to;
 async function load(){if(!validRange)return;const n=++seq.current;setError('');
  try{
   const get=async(f:string,t:string)=>{const r=await fetch(`/api/ecommerce/media?from=${f}&to=${t}`,{cache:'no-store'});const d=await r.json() as Api;if(!r.ok||!d.days||!d.range)throw Error(d.error);return d};
   // O Google Analytics é complementar: se falhar, o resto da página carrega na mesma.
   const getGa=fetch(`/api/ecommerce/analytics?from=${range.from}&to=${range.to}`,{cache:'no-store'}).then(async r=>{const x=await r.json() as GaApi;return r.ok&&x.days&&x.state?x:null}).catch(()=>null);
   const [d,c,g]=await Promise.all([get(range.from,range.to),cmp?get(cmp.from,cmp.to):null,getGa]);if(n!==seq.current)return;
   setDays(d.days!);setCmpDays(c?.days||[]);setInfo(d.range!);setCanEdit(!!d.canEdit);setGa(g?{days:g.days!,state:g.state!,canSync:!!g.canSync}:{days:[],state:null,canSync:false})}
  catch(e){if(n===seq.current)setError(e instanceof Error&&e.message?e.message:'Não foi possível carregar os resultados.')}finally{if(n===seq.current)setLoading(false)}}
 useEffect(()=>{load()},[range.from,range.to,cmp?.from,cmp?.to]);// eslint-disable-line react-hooks/exhaustive-deps

 const current=useMemo(()=>days.filter(d=>d.day>=range.from&&d.day<=range.to),[days,range.from,range.to]);
 const previous=cmp?cmpDays:[];
 const T=totals(current),M=metrics(T),Tp=totals(previous),Mp=metrics(Tp);
 const hasPrev=previous.length>0;
 // Gráficos: por dia até 92 dias; acima disso, por mês. Dias (ou meses) sem registo ficam vazios, não a zero.
 const series=useMemo(()=>{
  const byDay=new Map(current.map(d=>[d.day,d])),monthly=daysBetween(range.from,range.to)>92,buckets=new Map<string,{label:string,google:number|null,meta:number|null,tiktok:number|null,web:number|null,direct:number|null,traffic:number|null}>();
  for(let d=range.from;d<=range.to;d=addDays(d,1)){const key=monthly?d.slice(0,7):d,label=monthly?`${MONTHS[Number(d.slice(5,7))-1]} ${d.slice(2,4)}`:dayLabel(d);
   const b=buckets.get(key)||{label,google:null,meta:null,tiktok:null,web:null,direct:null,traffic:null};const x=byDay.get(d);
   if(x){const add=(a:number|null,v:number)=>(a??0)+v;b.google=add(b.google,x.spend.google);b.meta=add(b.meta,x.spend.meta);b.tiktok=add(b.tiktok,x.spend.tiktok);b.web=add(b.web,x.webRevenue);b.direct=add(b.direct,x.directRevenue);b.traffic=add(b.traffic,x.traffic)}buckets.set(key,b)}
  return {points:[...buckets.values()],monthly};
 },[current,range.from,range.to]);

 function openNew(){const yesterday=addDays(today,-1),known=new Set(days.map(d=>d.day));const day=!known.has(yesterday)?yesterday:!known.has(today)?today:yesterday;const existing=days.find(d=>d.day===day);setForm(toForm(existing||emptyDay(day)));setFormError('')}
 function changeDay(day:string){if(!form)return;const existing=days.find(d=>d.day===day);setForm(existing?toForm(existing):{...toForm(emptyDay(day)),google:form.google,meta:form.meta,tiktok:form.tiktok,traffic:form.traffic,webSales:form.webSales,webRevenue:form.webRevenue,directSales:form.directSales,directRevenue:form.directRevenue,notes:form.notes,day,version:0})}
 async function save(){if(!form)return;const p=mediaDaySchema.safeParse(fromForm(form));if(!p.success){setFormError(p.error.issues[0].message);return}setBusy(true);setFormError('');
  try{const r=await fetch('/api/ecommerce/media',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(p.data)});const d=await r.json() as Api;if(!r.ok||!d.day)throw Error(d.error);const saved=d.day;setDays(list=>[...list.filter(x=>x.day!==saved.day),saved].sort((a,b)=>a.day.localeCompare(b.day)));setForm(null);toast.success(`Valores de ${fullDate(p.data.day)} guardados.`);load()}
  catch(e){setFormError(e instanceof Error?e.message:'Não foi possível guardar.')}finally{setBusy(false)}}
 async function remove(){if(!form)return;setBusy(true);try{const r=await fetch(`/api/ecommerce/media?day=${form.day}&version=${form.version}`,{method:'DELETE'});const d=await r.json() as Api;if(!r.ok)throw Error(d.error);setDays(list=>list.filter(x=>x.day!==form.day));setRemoving(false);setForm(null);toast.success('Dia eliminado.');load()}catch(e){setRemoving(false);setFormError(e instanceof Error?e.message:'Não foi possível eliminar.')}finally{setBusy(false)}}
 async function pickFile(file:File){if(file.size>2_000_000){toast.error('O ficheiro é demasiado grande (máximo 2 MB).');return}const text=await file.text();setImporting({...parseCsv(text),name:file.name})}
 async function runImport(){if(!importing?.rows.length)return;setBusy(true);try{const r=await fetch('/api/ecommerce/media/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:importing.rows})});const d=await r.json() as Api;if(!r.ok)throw Error(d.error);toast.success(`${d.imported} dias importados.`);setImporting(null);load()}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível importar.')}finally{setBusy(false)}}
 async function syncGa(){setSyncing(true);try{const r=await fetch('/api/ecommerce/analytics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from:range.from,to:range.to})});const d=await r.json() as {error?:string,days?:number};if(!r.ok)throw Error(d.error);toast.success(`Google Analytics sincronizado: ${int(Number(d.days)||0)} dias.`);load()}catch(e){toast.error(e instanceof Error&&e.message?e.message:'Não foi possível sincronizar.');load()}finally{setSyncing(false)}}
 function download(name:string,content:string){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+content],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 const template=()=>download('modelo-media-buying.csv',[CSV_COLUMNS.join(';'),`${addDays(today,-1)};120,50;80;35,90;1450;6;1840,00;4;1320,00;`].join('\n'));

 const kpis=[
  {key:'spend',label:'Investimento',value:eur(T.spendTotal),icon:Wallet,tone:'navy',cur:T.spendTotal,prev:Tp.spendTotal,lowerBetter:false,neutral:true,sub:`${current.length} ${current.length===1?'dia registado':'dias registados'}`},
  {key:'revenue',label:'Receita total',value:eur(T.revenue),icon:Euro,tone:'',cur:T.revenue,prev:Tp.revenue,sub:`Website ${eur(T.webRevenue)} · Reservas ${eur(T.directRevenue)}`},
  {key:'sales',label:'Vendas',value:int(T.sales),icon:ShoppingCart,tone:'coral',cur:T.sales,prev:Tp.sales,sub:`${int(T.webSales)} website · ${int(T.directSales)} reservas`},
  {key:'cvr',label:'CVR (website)',value:pct(M.cvr,2),icon:MousePointerClick,tone:'navy',cur:M.cvr,prev:Mp.cvr,help:METRIC_HELP.cvr,sub:`${int(T.webSales)} vendas · ${int(T.traffic)} sessões`},
  {key:'cac',label:'CAC (total)',value:eur(M.cac,2),icon:Target,tone:'navy',cur:M.cac,prev:Mp.cac,lowerBetter:true,help:METRIC_HELP.cac,sub:'Custo por venda'},
  {key:'cacWeb',label:'CAC (website)',value:eur(M.cacWeb,2),icon:Target,tone:'navy',cur:M.cacWeb,prev:Mp.cacWeb,lowerBetter:true,help:METRIC_HELP.cacWeb,sub:'Custo por venda do website'},
  {key:'aov',label:'AOV (total)',value:eur(M.aov,2),icon:Receipt,tone:'',cur:M.aov,prev:Mp.aov,help:METRIC_HELP.aov,sub:'Valor médio por venda'},
  {key:'aovWeb',label:'AOV (website)',value:eur(M.aovWeb,2),icon:Receipt,tone:'navy',cur:M.aovWeb,prev:Mp.aovWeb,help:METRIC_HELP.aovWeb,sub:'Valor médio por venda do website'},
  {key:'roas',label:'ROAS (total)',value:times(M.roas),icon:Repeat,tone:'',cur:M.roas,prev:Mp.roas,help:METRIC_HELP.roas,sub:'Receita por cada € investido'},
  {key:'roasWeb',label:'ROAS (website)',value:times(M.roasWeb),icon:Repeat,tone:'navy',cur:M.roasWeb,prev:Mp.roasWeb,help:METRIC_HELP.roasWeb,sub:'Só receita do website'},
  {key:'roi',label:'ROI (total)',value:pct(M.roi,0),icon:Percent,tone:'coral',cur:M.roi,prev:Mp.roi,help:METRIC_HELP.roi,sub:'Sobre o investimento'},
  {key:'roiWeb',label:'ROI (website)',value:pct(M.roiWeb,0),icon:Percent,tone:'navy',cur:M.roiWeb,prev:Mp.roiWeb,help:METRIC_HELP.roiWeb,sub:'Só receita do website'},
 ];
 const tableAll=[...current].reverse(),pages=Math.max(1,Math.ceil(tableAll.length/pageSize)),curPage=Math.min(page,pages);
 const tableDays=tableAll.slice((curPage-1)*pageSize,curPage*pageSize);
 useEffect(()=>{setPage(1)},[range.from,range.to,pageSize]);
 const goTo=(p:number)=>{setPage(Math.min(Math.max(1,p),pages));tableRef.current?.scrollIntoView({block:'start',behavior:'smooth'})};

 return <section className="ecom-media">
  <div className="ecom-toolbar">
   <div className="ecom-filters">
    <div className="ecom-seg" role="group" aria-label="Período">{PERIODS.map(p=><button type="button" key={p.id} className={period===p.id?'is-active':''} aria-pressed={period===p.id} onClick={()=>{if(p.id==='custom'&&period!=='custom')setCustom(range);setPeriod(p.id)}}>{p.id==='custom'&&<CalendarDays/>}{p.label}</button>)}</div>
    {period==='custom'&&<div className={`ecom-dates${validRange?'':' is-invalid'}`}><Input type="date" aria-label="De" value={custom.from} max={today} onChange={e=>e.target.value&&setCustom(c=>({...c,from:e.target.value}))}/><span aria-hidden>→</span><Input type="date" aria-label="Até" value={custom.to} max={today} onChange={e=>e.target.value&&setCustom(c=>({...c,to:e.target.value}))}/></div>}
    <div className={`ecom-cmp${cmpMode==='none'?'':' is-on'}`} title={period==='lifetime'?'O Lifetime não tem período de comparação.':undefined}>
     <ArrowLeftRight/><span className="ecom-cmp-label">Comparar com</span>
     <select aria-label="Comparar com" value={cmpMode} disabled={period==='lifetime'} onChange={e=>{const v=e.target.value as CompareId;setCompare(v);if(v==='year'&&!yearOptions.includes(compareYear)&&yearOptions.length)setCompareYear(yearOptions.find(y=>y<rangeYear)??yearOptions[0])}}>{COMPARES.map(c=><option key={c.id} value={c.id} disabled={c.id==='year'&&!yearOptions.length} title={c.id==='lastYear'?'Mesmo período do ano passado':c.id==='year'?'Mesmo período de outro ano':undefined}>{c.label}</option>)}</select>
     {cmpMode==='year'&&<select aria-label="Ano" className="ecom-cmp-year" value={compareYear} onChange={e=>setCompareYear(Number(e.target.value))}>{yearOptions.map(y=><option key={y} value={y}>{y}</option>)}</select>}
    </div>
   </div>
  </div>
  {period==='custom'&&!validRange&&<p className="field-error ecom-range-error">A data inicial tem de ser anterior à final.</p>}
  <div className="ecom-subbar">
   <p className="ecom-range">{range.from===range.to?fullDate(range.from):`${fullDate(range.from)} – ${fullDate(range.to)}`} · {daysBetween(range.from,range.to)} {daysBetween(range.from,range.to)===1?'dia':'dias'}{cmp?` · comparado com ${dayLabel(cmp.from)} ${cmp.from.slice(0,4)} – ${dayLabel(cmp.to)} ${cmp.to.slice(0,4)}${hasPrev?'':' (sem dados nesse período)'}`:''}</p>
   <div className="ecom-actions">
    <Button variant="outline" size="sm" disabled={!current.length} onClick={()=>download(`media-buying_${range.from}_${range.to}.csv`,toCsv(current))}><Download/> Exportar CSV</Button>
    {canEdit&&<><Button variant="outline" size="sm" onClick={()=>fileRef.current?.click()}><Upload/> Importar CSV</Button><input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)pickFile(f)}}/>
     <Button className="primary-btn" size="sm" onClick={openNew}><Plus/> Registar dia</Button></>}
   </div>
  </div>

  {loading?<div className="ecom-loading"><Skeleton className="h-[120px] w-full"/><Skeleton className="h-[300px] w-full"/></div>
  :error?<div className="error-banner">{error}<Button variant="outline" size="sm" onClick={load}>Tentar novamente</Button></div>
  :!info.count?<div className="panel"><Empty className="small-empty"><EmptyHeader><EmptyMedia variant="icon"><ChartColumnBig/></EmptyMedia><EmptyTitle>Ainda não há resultados registados</EmptyTitle><EmptyDescription>{canEdit?'Regista o investimento, o tráfego e as vendas de cada dia, ou importa o histórico a partir de uma folha de cálculo (CSV).':'Quando a equipa registar os resultados diários, os indicadores aparecem aqui.'}</EmptyDescription></EmptyHeader>{canEdit&&<div className="ecom-empty-actions"><Button className="primary-btn" onClick={openNew}><Plus/> Registar dia</Button><Button variant="outline" onClick={template}><FileSpreadsheet/> Descarregar modelo CSV</Button></div>}</Empty></div>
  :<>
   <div className="ecom-kpis">{kpis.map(k=>{const d=k.cur!==null&&k.prev!==null&&hasPrev&&k.prev!==0?(k.cur-k.prev)/Math.abs(k.prev):null;const good=d===null||k.neutral?null:(k.lowerBetter?d<0:d>0);
    return <div className="ecom-kpi" key={k.key}><div className="ecom-kpi-top"><span className={'kpi-icon '+k.tone}><k.icon/></span><span className="ecom-kpi-label">{k.label}{k.help&&<span className="ecom-help" title={k.help} aria-label={k.help}><Info/></span>}</span></div>
     <strong>{k.value}</strong>
     <div className="ecom-kpi-foot">{d!==null&&Math.abs(d)>=0.005?<span className={'ecom-delta '+(good===null?'':good?'up':'down')}>{d>0?<ArrowUp/>:<ArrowDown/>}{pct(Math.abs(d),0)}<em>{cmpShort}</em></span>:hasPrev&&d!==null?<span className="ecom-delta">Sem alteração</span>:null}<small>{k.sub}</small></div>
    </div>})}</div>

   <div className="ecom-grid">
    <div className="chart-card ecom-split"><h3>Website vs Reservas</h3><p>Divisão das vendas entre o website e o departamento de reservas.</p>
     <SplitBar label="Nº de vendas" web={T.webSales} direct={T.directSales} fmt={int}/>
     <SplitBar label="Receita" web={T.webRevenue} direct={T.directRevenue} fmt={v=>eur(v)}/>
     <div className="ecom-legend"><span><i style={{background:SOURCES.web.color}}/>{SOURCES.web.label}</span><span><i style={{background:SOURCES.direct.color}}/>{SOURCES.direct.label}</span></div>
     <dl className="ecom-aov"><div><dt>AOV website</dt><dd>{eur(M.aovWeb,2)}</dd></div><div><dt>AOV reservas</dt><dd>{eur(M.aovDirect,2)}</dd></div></dl>
    </div>
    <div className="chart-card ecom-channels"><h3>Investimento por canal</h3><p>Peso de cada canal no investimento do período.</p>
     <div className="ecom-channel-list">{CHANNELS.map(c=>{const v=T.spend[c.key as ChannelKey],share=T.spendTotal?v/T.spendTotal:0;return <div key={c.key} className="ecom-channel"><div className="ecom-channel-head"><span><i style={{background:c.color}}/>{c.label}</span><strong>{eur(v)}</strong><em>{pct(T.spendTotal?share:null,0)}</em></div><div className="ecom-track"><div style={{width:`${share*100}%`,background:c.color}}/></div></div>})}</div>
     <p className="ecom-note">As vendas não são atribuídas a cada canal: o ROAS e o CAC usam o investimento total.</p>
    </div>
   </div>

   <GaSection days={ga.days.filter(d=>d.day>=range.from&&d.day<=range.to)} state={ga.state} canSync={ga.canSync} syncing={syncing} onSync={syncGa} webSales={T.webSales}/>

   <div className="chart-card"><h3>Investimento {series.monthly?'mensal':'diário'} por canal</h3><p>Google, Meta e TikTok Ads, em euros.</p>
    <ChartContainer config={spendConfig} className="results-chart" role="img" aria-label="Gráfico do investimento por canal"><BarChart data={series.points} margin={{left:4,right:8,top:8}}><CartesianGrid vertical={false}/><XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16}/><YAxis width={64} tickLine={false} axisLine={false} tickFormatter={v=>eur(v)}/><ChartTooltip cursor={{fillOpacity:.4}} content={<StackTooltip config={spendConfig}/>}/><ChartLegend content={<ChartLegendContent/>} itemSorter={null}/>{CHANNELS.map((c,i)=><Bar key={c.key} dataKey={c.key} stackId="s" fill={`var(--color-${c.key})`} maxBarSize={24} radius={i===CHANNELS.length-1?[4,4,0,0]:0} stroke="#fff" strokeWidth={1}/>)}</BarChart></ChartContainer></div>

   <div className="chart-grid">
    <div className="chart-card"><h3>Receita {series.monthly?'mensal':'diária'}</h3><p>Website e departamento de reservas.</p>
     <ChartContainer config={salesConfig} className="results-chart short" role="img" aria-label="Gráfico da receita por origem"><BarChart data={series.points} margin={{left:4,right:8,top:8}}><CartesianGrid vertical={false}/><XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16}/><YAxis width={64} tickLine={false} axisLine={false} tickFormatter={v=>eur(v)}/><ChartTooltip cursor={{fillOpacity:.4}} content={<StackTooltip config={salesConfig}/>}/><ChartLegend content={<ChartLegendContent/>} itemSorter={null}/><Bar dataKey="web" stackId="r" fill="var(--color-web)" maxBarSize={24} stroke="#fff" strokeWidth={1}/><Bar dataKey="direct" stackId="r" fill="var(--color-direct)" maxBarSize={24} radius={[4,4,0,0]} stroke="#fff" strokeWidth={1}/></BarChart></ChartContainer></div>
    <div className="chart-card"><h3>Tráfego {series.monthly?'mensal':'diário'}</h3><p>Sessões no website{ga.state?.count?' · Google Analytics':''}.</p>
     {T.traffic>0?<ChartContainer config={trafficConfig} className="results-chart short" role="img" aria-label="Gráfico do tráfego do website"><LineChart data={series.points} margin={{left:4,right:12,top:8}}><CartesianGrid vertical={false}/><XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16}/><YAxis width={48} allowDecimals={false} tickLine={false} axisLine={false} tickFormatter={v=>int(v)}/><ChartTooltip content={<ChartTooltipContent formatter={v=><><span className="ecom-tip-label">Tráfego</span><strong>{int(Number(v))}</strong></>}/>}/><Line dataKey="traffic" type="monotone" stroke="var(--color-traffic)" strokeWidth={2} dot={series.points.length<=31?{r:4,fill:'var(--color-traffic)',stroke:'#fff',strokeWidth:2}:false} activeDot={{r:5}}/></LineChart></ChartContainer>:<p className="ecom-note">Sem tráfego registado neste período. Sincroniza o Google Analytics (acima) ou preenche o tráfego ao registar cada dia para veres a evolução e a CVR.</p>}</div>
   </div>

   <div className="chart-card ecom-daily" ref={tableRef}><h3>Detalhe diário</h3><p>{canEdit?'Clica num dia para corrigir os valores.':'Valores registados em cada dia.'}</p>
    {!tableDays.length?<p className="ecom-note">Não há dias registados neste período.</p>:
    <div className="table-scroll"><table className="results-table ecom-table"><thead><tr><th>Data</th>{CHANNELS.map(c=><th key={c.key}>{c.label.replace(' Ads','')}</th>)}<th>Investimento</th><th>Tráfego</th><th>Vendas web</th><th>Receita web</th><th>Vendas reservas</th><th>Receita reservas</th><th>CVR</th><th>ROAS</th></tr></thead>
     <tbody>{tableDays.map(d=>{const t=totals([d]),m=metrics(t);return <tr key={d.day} className={canEdit?'clickable':''} onClick={canEdit?()=>{setForm(toForm(d));setFormError('')}:undefined} tabIndex={canEdit?0:undefined} onKeyDown={canEdit?e=>{if(e.key==='Enter'){setForm(toForm(d));setFormError('')}}:undefined} title={d.notes||undefined}>
      <td>{fullDate(d.day)}{d.notes&&<span className="ecom-has-note" aria-label="Tem notas">•</span>}</td>{CHANNELS.map(c=><td key={c.key}>{eur(d.spend[c.key as ChannelKey],2)}</td>)}<td><strong>{eur(t.spendTotal,2)}</strong></td><td>{int(d.traffic)}</td><td>{int(d.webSales)}</td><td>{eur(d.webRevenue,2)}</td><td>{int(d.directSales)}</td><td>{eur(d.directRevenue,2)}</td><td>{pct(m.cvr,2)}</td><td>{times(m.roas)}</td></tr>})}</tbody>
     <tfoot><tr><td>Total</td>{CHANNELS.map(c=><td key={c.key}>{eur(T.spend[c.key as ChannelKey],2)}</td>)}<td>{eur(T.spendTotal,2)}</td><td>{int(T.traffic)}</td><td>{int(T.webSales)}</td><td>{eur(T.webRevenue,2)}</td><td>{int(T.directSales)}</td><td>{eur(T.directRevenue,2)}</td><td>{pct(M.cvr,2)}</td><td>{times(M.roas)}</td></tr></tfoot></table></div>}
    {tableAll.length>20&&<nav className="review-pager ecom-pager" aria-label="Paginação do detalhe diário"><span className="review-pager-info">A mostrar {(curPage-1)*pageSize+1}–{Math.min(curPage*pageSize,tableAll.length)} de {int(tableAll.length)} dias
      <select className="native-select ecom-page-size" aria-label="Dias por página" value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}>{[20,50,100].map(n=><option key={n} value={n}>{n} por página</option>)}</select></span>
     {pages>1&&<div className="review-pager-pages"><Button variant="outline" size="sm" disabled={curPage===1} onClick={()=>goTo(curPage-1)}><ChevronLeft/> Anterior</Button>{pageList(curPage,pages).map((p,i)=>p==='…'?<span key={'gap'+i} className="review-pager-gap">…</span>:<Button key={p} size="sm" variant={p===curPage?'default':'outline'} className={p===curPage?'primary-btn':''} aria-current={p===curPage?'page':undefined} aria-label={'Página '+p} onClick={()=>goTo(p)}>{p}</Button>)}<Button variant="outline" size="sm" disabled={curPage===pages} onClick={()=>goTo(curPage+1)}>Seguinte <ChevronRight/></Button></div>}</nav>}
   </div>
  </>}

  <Dialog open={!!form} onOpenChange={v=>{if(!v&&!busy)setForm(null)}}><DialogContent className="ecom-dialog" aria-describedby="ecom-form-desc">{form&&(()=>{const preview=fromForm(form),t=totals([preview]),m=metrics(t);return <>
   <DialogHeader><DialogTitle>{form.version?'Editar dia':'Registar dia'}</DialogTitle><DialogDescription id="ecom-form-desc">Valores do dia em euros. Usa vírgula ou ponto para os cêntimos.</DialogDescription></DialogHeader>
   <fieldset disabled={busy} className="ecom-form">
    <label className="ecom-field">Data<Input type="date" value={form.day} max={today} disabled={form.version>0} onChange={e=>e.target.value&&changeDay(e.target.value)}/>{form.version>0&&<small>Para mudar a data, elimina este dia e regista outro.</small>}</label>
    <div className="ecom-form-block"><h4>Investimento em anúncios</h4><div className="ecom-form-grid">{CHANNELS.map(c=><label key={c.key} className="ecom-field"><span><i style={{background:c.color}}/>{c.label}</span><Input inputMode="decimal" value={form[c.key as ChannelKey]} placeholder="0,00 €" onChange={e=>setForm({...form,[c.key]:e.target.value})}/></label>)}</div></div>
    <div className="ecom-form-block"><h4>Website</h4><div className="ecom-form-grid">
     <label className="ecom-field">Tráfego (visitas)<Input inputMode="numeric" value={form.traffic} placeholder="0" onChange={e=>setForm({...form,traffic:e.target.value})}/></label>
     <label className="ecom-field">Vendas<Input inputMode="numeric" value={form.webSales} placeholder="0" onChange={e=>setForm({...form,webSales:e.target.value})}/></label>
     <label className="ecom-field">Receita<Input inputMode="decimal" value={form.webRevenue} placeholder="0,00 €" onChange={e=>setForm({...form,webRevenue:e.target.value})}/></label>
    </div></div>
    <div className="ecom-form-block"><h4>Departamento de reservas</h4><div className="ecom-form-grid two">
     <label className="ecom-field">Vendas<Input inputMode="numeric" value={form.directSales} placeholder="0" onChange={e=>setForm({...form,directSales:e.target.value})}/></label>
     <label className="ecom-field">Receita<Input inputMode="decimal" value={form.directRevenue} placeholder="0,00 €" onChange={e=>setForm({...form,directRevenue:e.target.value})}/></label>
    </div></div>
    <label className="ecom-field">Notas<Textarea rows={2} maxLength={500} value={form.notes} placeholder="Ex.: campanha Black Friday, problema no pixel…" onChange={e=>setForm({...form,notes:e.target.value})}/></label>
    <div className="ecom-preview"><div><span>Investimento</span><strong>{eur(t.spendTotal,2)}</strong></div><div><span>Receita</span><strong>{eur(t.revenue,2)}</strong></div><div><span>ROAS</span><strong>{times(m.roas)}</strong></div><div><span>CVR</span><strong>{pct(m.cvr,2)}</strong></div></div>
   </fieldset>
   {formError&&<p className="field-error" role="alert">{formError}</p>}
   <div className="settings-actions">{form.version>0?<Button variant="ghost" className="ecom-remove" disabled={busy} onClick={()=>setRemoving(true)}><Trash2/> Eliminar dia</Button>:<span/>}<div><Button variant="outline" disabled={busy} onClick={()=>setForm(null)}>Cancelar</Button><Button className="primary-btn" disabled={busy} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Save/>} Guardar</Button></div></div>
  </>})()}</DialogContent></Dialog>

  <AlertDialog open={removing} onOpenChange={v=>{if(!v&&!busy)setRemoving(false)}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Eliminar este dia?</AlertDialogTitle><AlertDialogDescription>Os valores de {form?fullDate(form.day):''} são eliminados de forma permanente.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel><AlertDialogAction className="confirm-action" disabled={busy} onClick={e=>{e.preventDefault();remove()}}>Eliminar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>

  <Dialog open={!!importing} onOpenChange={v=>{if(!v&&!busy)setImporting(null)}}><DialogContent className="ecom-dialog" aria-describedby="ecom-import-desc">{importing&&<>
   <DialogHeader><DialogTitle>Importar CSV</DialogTitle><DialogDescription id="ecom-import-desc">{importing.name}</DialogDescription></DialogHeader>
   <p className="ecom-import-summary"><strong>{importing.rows.length}</strong> {importing.rows.length===1?'dia válido':'dias válidos'}{importing.rows.length?` (${importing.rows[0].day} a ${importing.rows[importing.rows.length-1].day})`:''}. Os dias que já existirem são substituídos pelos valores do ficheiro.</p>
   {importing.errors.length>0&&<div className="error-banner"><strong>{importing.errors.length} {importing.errors.length===1?'linha com erro não será importada':'linhas com erro não serão importadas'}:</strong><ul>{importing.errors.slice(0,8).map(e=><li key={e}>{e}</li>)}</ul>{importing.errors.length>8&&<p>… e mais {importing.errors.length-8}.</p>}</div>}
   <p className="ecom-note">Colunas esperadas (separadas por ; ou ,): {CSV_COLUMNS.join(', ')}. Datas em AAAA-MM-DD ou DD/MM/AAAA. <button type="button" className="ecom-link" onClick={template}>Descarregar modelo</button></p>
   <div className="settings-actions"><span/><div><Button variant="outline" disabled={busy} onClick={()=>setImporting(null)}>Cancelar</Button><Button className="primary-btn" disabled={busy||!importing.rows.length} onClick={runImport}>{busy?<LoaderCircle className="spin"/>:<Upload/>} Importar {importing.rows.length} dias</Button></div></div>
  </>}</DialogContent></Dialog>
 </section>;
}

function SplitBar({label,web,direct,fmt}:{label:string,web:number,direct:number,fmt:(v:number)=>string}){
 const total=web+direct,ws=total?web/total:0;
 return <div className="ecom-splitbar"><div className="ecom-splitbar-head"><span>{label}</span><span>{total?`${pct(ws,0)} website · ${pct(1-ws,0)} reservas`:'Sem vendas'}</span></div>
  <div className="ecom-split-track" role="img" aria-label={`${label}: website ${fmt(web)}, reservas ${fmt(direct)}`}>{total>0&&<>{web>0&&<div style={{flexGrow:web,background:SOURCES.web.color}}/>}{direct>0&&<div style={{flexGrow:direct,background:SOURCES.direct.color}}/>}</>}</div>
  <div className="ecom-splitbar-values"><span>{fmt(web)}</span><span>{fmt(direct)}</span></div></div>;
}


/** Tooltip dos gráficos empilhados: cada parte (pela ordem da pilha, de cima para baixo) e o total. */
function StackTooltip({active,payload,label,config}:{active?:boolean,payload?:{dataKey?:string|number,value?:number|string|null,color?:string}[],label?:string,config:Record<string,{label:string,color:string}>}){
 if(!active||!payload?.length)return null;
 const items=payload.filter(p=>p.dataKey!==undefined&&config[String(p.dataKey)]).map(p=>({key:String(p.dataKey),value:Number(p.value)||0}));
 if(!items.length)return null;
 const total=items.reduce((n,i)=>n+i.value,0);
 return <div className="ecom-tip">
  <div className="ecom-tip-title">{label}</div>
  {[...items].reverse().map(i=><div key={i.key} className="ecom-tip-row"><i style={{background:config[i.key].color}}/><span>{config[i.key].label}</span><strong>{eur(i.value,2)}</strong></div>)}
  <div className="ecom-tip-row ecom-tip-total"><span>Total</span><strong>{eur(total,2)}</strong></div>
 </div>;
}

const pageList=(current:number,pages:number)=>{const set=new Set([1,pages,current-1,current,current+1].filter(p=>p>=1&&p<=pages));const out:(number|'…')[]=[];let last=0;for(const p of [...set].sort((a,b)=>a-b)){if(p-last>1)out.push('…');out.push(p);last=p}return out};
const when=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
/** Funil de reserva do website: sessões em cada passo (GA4) e, no fim, as vendas reais registadas no hub. */
function GaSection({days,state,canSync,syncing,onSync,webSales}:{days:GaDay[],state:GaState|null,canSync:boolean,syncing:boolean,onSync:()=>void,webSales:number}){
 const F=sumDays(days),top=F.sessions;
 // Passos 1–4 do GA4; o passo final são as vendas do website do hub (o GA4 perde compras por causa dos cookies / Consent Mode).
 const steps=[...GA_STEPS.filter(s=>s.key!=='step3').map(s=>({key:s.key,label:s.label,hint:s.hint,value:F[s.key]})),{key:'sales',label:'Purchase',hint:'Vendas do website registadas no hub (byumbral.com/bookingstep3/)',value:webSales}];
 const coverage=webSales?F.step3/webSales:null;
 const ready=!!state?.connected&&state.authorized;
 const status=!state?'Não foi possível ler o estado do Google Analytics.'
  :!state.connected?'A conta Google não está ligada. Um administrador tem de a ligar em Definições → Integrações.'
  :state.authError?state.authError
  :!state.authorized?'A conta Google está ligada, mas ainda não autorizou o Google Analytics. Um administrador tem de a desligar e voltar a ligar em Definições → Integrações.'
  :state.lastOkAt?`Propriedade ${state.property} · última sincronização ${when(state.lastOkAt)} · atualiza sozinho todos os dias`:`Propriedade ${state.property} · ainda não sincronizado`;
 return <div className="ecom-ga">
  <div className="ecom-ga-head"><div><h3>Funil de reserva do website <span className="ecom-ga-badge">Google Analytics + hub</span></h3><p>{status}</p>{state?.lastError&&ready&&<p className="ecom-ga-error"><TriangleAlert/>Última tentativa falhou: {state.lastError}</p>}</div>
   {canSync&&ready&&<Button variant="outline" size="sm" disabled={syncing} onClick={onSync}>{syncing?<LoaderCircle className="spin"/>:<RefreshCw/>} Sincronizar período</Button>}</div>
  {!ready?null:!days.length?<p className="ecom-note">Sem dados do Google Analytics neste período.{canSync?' Clica em “Sincronizar período” para os ir buscar.':''}</p>
  :<div className="chart-card ecom-funnel"><h3><Filter className="ecom-h-icon"/> Sessões em cada etapa da reserva</h3><p>Total de sessões: <strong>{int(top)}</strong> · etapas 1 a 3 medidas no Google Analytics; a etapa 4 (Purchase) são as vendas do website registadas no hub.</p>
   <ol className="ecom-funnel-steps">{steps.map((st,i)=>{const v=st.value,share=top?v/top:0,prev=i>0?steps[i-1].value:0;
    return <li key={st.key} className={'ecom-funnel-step'+(st.key==='sales'?' is-sales':'')}>
     <div className="ecom-funnel-label"><span className="ecom-funnel-n">{i+1}</span><div><strong><span className="ecom-funnel-stage">Etapa {i+1}</span>{st.label}</strong><small>{st.hint}</small></div></div>
     <div className="ecom-funnel-bar"><div className="ecom-track"><div style={{width:`${Math.min(1,share)*100}%`,background:st.key==='sales'?'#00939b':'#4a52b0'}}/></div></div>
     <div className="ecom-funnel-value"><strong>{int(v)}</strong><em>{i===0?'100%':pct(top?share:null,share<0.1?2:1)}</em>{i>0&&<small>{prev?`${pct(v/prev,1)} da etapa anterior${st.key==='sales'?' · CVR real':''}`:'—'}</small>}</div>
    </li>})}</ol>
   <p className="ecom-note">Percentagens sobre as sessões no website. O GA4 só registou {int(F.step3)} sessões no bookingstep3 para {int(webSales)} vendas reais{coverage!==null?` (mede ${pct(Math.min(coverage,9.99),0)} das compras)`:''}: as restantes perdem-se nos cookies recusados / Consent Mode, por isso as etapas 1 a 3 também estão abaixo do real.</p>
  </div>}
 </div>;
}
