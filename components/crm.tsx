"use client";
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import dynamic from 'next/dynamic';
import {ArrowDown,ArrowUp,Cake,CalendarClock,ChevronLeft,ChevronRight,CircleDollarSign,Copy,Crown,Download,Globe2,Info,LoaderCircle,Mail,MessageCircle,Phone,Plus,Repeat2,Search,ShoppingBag,SlidersHorizontal,TrendingUp,UserPlus,Users,Wallet,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {euro} from '@/lib/collab';
import {waPhone} from '@/lib/messaging';
import {CHANNELS,countryName,guestName} from '@/lib/reservation';
import {describeFilter,EMPTY_FILTER,FIELD_LABEL,FIELD_WHY,FIELDS,isFiltered,profileScore,SEGMENT_COLOR,SEGMENT_LABEL,segmentRule,SEGMENTS,SIGNAL_INFO,type ClientQuery,type ClientRow,type Filter,type Overview,type ProfileField,type SavedSegment,type Segment,type Signal,type Sort} from '@/lib/crm';
import {ago,API,Avatar,call,Failed,fullDay,json,Loading,msg,pct,dec,plural,Ring,SegmentTag,useLoad} from '@/components/crm-ui';
import {ClientSheet,NewClient} from '@/components/crm-client';

const wait=()=><Loading/>;
const Segments=dynamic(()=>import('@/components/crm-segments'),{loading:wait}),Audience=dynamic(()=>import('@/components/crm-audience'),{loading:wait}),Leads=dynamic(()=>import('@/components/crm-leads'),{loading:wait}),Tasks=dynamic(()=>import('@/components/crm-tasks'),{loading:wait});
export type CrmTab='Clientes'|'Audiência'|'Segmentos'|'Leads'|'Tarefas';
const HEAD:Record<CrmTab,string>={Clientes:'Quem são, quanto valem e quando voltam os teus hóspedes.','Audiência':'De onde vêm, como viajam e como reservam.',Segmentos:'Grupos de clientes que se atualizam sozinhos, prontos para uma campanha.',Leads:'Pedidos de reserva e de grupos, do primeiro contacto ao fecho.',Tarefas:'O que ficou combinado com clientes e leads.'};
/** CRM. O filtro dos clientes vive aqui, para os outros separadores poderem abrir a lista já filtrada. */
export default function Crm({tab,onTab}:{tab:CrmTab,onTab:(t:string)=>void}){
 const [filter,setFilter]=useState<Filter>(EMPTY_FILTER),show=(f:Filter)=>{setFilter(f);onTab('Clientes')};
 return tab==='Clientes'?<Clients filter={filter} setFilter={setFilter} onTab={onTab}/>:<><div className="page-heading"><div><div className="eyebrow">CRM</div><h1>{tab}</h1><p>{HEAD[tab]}</p></div></div>
  {tab==='Segmentos'?<Segments onShow={show} onTab={onTab}/>:tab==='Audiência'?<Audience/>:tab==='Leads'?<Leads/>:<Tasks/>}</>;
}

const PAGE=25;
const SIGNAL_ICON:Partial<Record<Signal,typeof Cake>>={birthday:Cake,ota:Globe2,arriving:CalendarClock,duplicate:Copy};
function Clients({filter,setFilter,onTab}:{filter:Filter,setFilter:(f:Filter)=>void,onTab:(t:string)=>void}){
 const {data:o,error,load}=useLoad<Overview>(API+'overview');
 const [text,setText]=useState(''),[query,setQuery]=useState(''),[sort,setSort]=useState<{by:Sort,desc:boolean}>({by:'recent',desc:true}),[page,setPage]=useState(0),[more,setMore]=useState(false);
 const [list,setList]=useState<{clients:ClientRow[],total:number}|null>(null),[listError,setListError]=useState(''),[busy,setBusy]=useState(false),[turn,setTurn]=useState(0),[open,setOpen]=useState(''),[adding,setAdding]=useState(false),[exporting,setExporting]=useState(false);
 const [saved,setSaved]=useState<SavedSegment[]>([]),table=useRef<HTMLElement>(null),key=JSON.stringify([filter,query,sort]);
 useEffect(()=>{const t=setTimeout(()=>setQuery(text.trim()),300);return()=>clearTimeout(t)},[text]);
 useEffect(()=>{setPage(0)},[key]);
 const request=(offset:number,limit=PAGE):Partial<ClientQuery>=>({query,filter,sort:sort.by,desc:sort.desc,offset,limit});
 useEffect(()=>{let live=true;setBusy(true);setListError('');
  call<{clients:ClientRow[],total:number}>(API+'clients',json('POST',request(page*PAGE))).then(d=>{if(live){setList(d);setBusy(false)}}).catch(e=>{if(live){setListError(msg(e));setBusy(false)}});return()=>{live=false}},[key,page,turn]);
 useEffect(()=>{call<{segments:SavedSegment[]}>(API+'segments').then(d=>setSaved(d.segments)).catch(()=>{})},[]);
 const refresh=()=>{load();setTurn(n=>n+1)},apply=(p:Partial<Filter>,scroll=false)=>{setFilter({...filter,...p});if(scroll)table.current?.scrollIntoView({behavior:'smooth',block:'start'})};
 /** Um clique num cartão mostra só esse grupo; o mesmo clique outra vez volta a mostrar todos. */
 const only=(p:Partial<Filter>,on:boolean)=>{setFilter(on?EMPTY_FILTER:{...EMPTY_FILTER,...p});if(!on)table.current?.scrollIntoView({behavior:'smooth',block:'start'})};
 const properties=useMemo(()=>new Map((o?.properties||[]).map(p=>[p.id,p.name])),[o]);
 async function download(){setExporting(true);
  try{const rows:ClientRow[]=[];for(let total=1;rows.length<total;){const d=await call<{clients:ClientRow[],total:number}>(API+'clients',json('PUT',request(rows.length)));total=d.total;if(!d.clients.length)break;rows.push(...d.clients)}
   saveCsv(rows);toast.success(`${plural(rows.length,'cliente exportado','clientes exportados')}. O ficheiro tem dados pessoais: guarda-o num sítio seguro.`)}catch(e){toast.error(msg(e))}finally{setExporting(false)}}
 const head=<div className="page-heading"><div><div className="eyebrow">CRM</div><h1>Clientes</h1><p>{HEAD.Clientes}</p></div>{o?.canEdit&&<div className="heading-actions crm-actions"><Button variant="outline" disabled={exporting||!list?.total} onClick={download}>{exporting?<LoaderCircle className="spin"/>:<Download/>} Exportar</Button><Button className="primary-btn" onClick={()=>setAdding(true)}><UserPlus/> Adicionar cliente</Button></div>}</div>;
 if(error&&!o)return <>{head}<Failed error={error} retry={load}/></>;if(!o)return <>{head}<Loading/></>;
 const rule=segmentRule(o.rules),pages=Math.max(1,Math.ceil((list?.total||0)/PAGE)),hints=(['birthday','ota','arriving','duplicate'] as const).filter(s=>o.signals[s]>0);
 const chips=describeChips(filter,setFilter,{property:id=>properties.get(id)||'Alojamento',country:countryName});
 return <>{head}<div className="crm">
  <div className="crm-kpis">
   <Kpi icon={<Users/>} label="Clientes" value={o.clients.toLocaleString('pt-PT')} note={`${o.withStays.toLocaleString('pt-PT')} com estadias${o.recent?` · ${plural(o.recent,'novo','novos')} em 30 dias`:''}`}/>
   <Kpi icon={<Wallet/>} label="LTV médio" value={o.ltvCents===null?'—':euro(o.ltvCents)} note="Valor total por cliente" help="Soma das reservas de cada cliente que têm valor indicado, incluindo as que ainda estão por vir. As canceladas e as que não compareceram não contam."/>
   <Kpi icon={<ShoppingBag/>} label="AOV" value={o.aovCents===null?'—':euro(o.aovCents)} note="Valor médio por reserva" help={o.unpriced?`${plural(o.unpriced,'reserva não tem','reservas não têm')} valor indicado e não ${o.unpriced===1?'entra':'entram'} nesta conta.`:undefined}/>
   <Kpi icon={<TrendingUp/>} label="Frequência de compra" value={dec(o.frequency)} note="Reservas por cliente"/>
   <Kpi icon={<Repeat2/>} label="Taxa de repetição" value={pct(o.repeat)} note={`${plural(o.returning,'cliente voltou','clientes voltaram')}`} help="Clientes com 2 ou mais estadias, entre os que já ficaram connosco."/>
   <Kpi icon={<CircleDollarSign/>} label="Reservas diretas" value={pct(o.direct)} note="Sem comissão de plataforma" help={`Direto, Telefone, Email e Website, em ${plural(o.known,'reserva','reservas')} com origem indicada.`}/>
  </div>
  <div className="crm-two">
   <section className="panel crm-card"><header><div><h2>Segmentos de clientes</h2><p>Clica num segmento para veres só esses clientes.</p></div><Button variant="ghost" size="sm" onClick={()=>onTab('Segmentos')}>Ver segmentos</Button></header>
    <div className="crm-stack" aria-hidden="true">{SEGMENTS.filter(s=>o.segments[s].n).map(s=><i key={s} title={`${SEGMENT_LABEL[s]}: ${o.segments[s].n}`} style={{flexGrow:o.segments[s].n,background:SEGMENT_COLOR[s]}}/>)}{!o.clients&&<i style={{flexGrow:1,background:'#eceef3'}}/>}</div>
    <ul className="crm-segs">{SEGMENTS.map(s=>{const on=filter.segments.length===1&&filter.segments[0]===s;return <li key={s}><button type="button" aria-pressed={on} onClick={()=>only({segments:[s]},on)}><i style={{background:SEGMENT_COLOR[s]}}/><span><strong>{SEGMENT_LABEL[s]}</strong><small>{rule[s]}</small></span><b>{o.segments[s].n.toLocaleString('pt-PT')}<em>{o.clients?pct(o.segments[s].n/o.clients):''}</em></b></button></li>})}</ul></section>
   <section className="panel crm-card"><header><div><h2>Qualidade da base de dados</h2><p>O que está preenchido nas fichas. Clica para veres a quem falta.</p></div>{o.profile!==null&&<Ring value={o.profile} size={52}/>}</header>
    <ul className="crm-quality">{FIELDS.map(f=>{const have=o.clients-o.missing[f],share=o.clients?have/o.clients:0,on=filter.missing===f;return <li key={f}><button type="button" title={FIELD_WHY[f]} disabled={!o.missing[f]} aria-pressed={on} onClick={()=>only({missing:f},on)}><span>{FIELD_LABEL[f]}</span><i><i className={share>=.85?'ok':share>=.5?'mid':'low'} style={{width:`${share*100}%`}}/></i><b>{pct(o.clients?share:null)}</b><small>{o.missing[f]?`falta a ${o.missing[f].toLocaleString('pt-PT')}`:o.clients?'completo':''}</small></button></li>})}</ul></section>
  </div>
  {hints.length>0&&<section className="crm-hints" aria-label="Oportunidades">{hints.map(s=>{const Icon=SIGNAL_ICON[s]!,on=filter.signal===s;return <button key={s} type="button" aria-pressed={on} onClick={()=>only({signal:s},on)}><Icon/><span><strong>{SIGNAL_INFO[s].label}</strong><small>{SIGNAL_INFO[s].help}</small></span><b>{o.signals[s].toLocaleString('pt-PT')}</b></button>})}</section>}
  <section className="panel crm-table" ref={table}>
   <div className="crm-tools"><div className="bar-search"><Search size={16}/><Input value={text} onChange={e=>setText(e.target.value)} placeholder="Procurar por nome, email ou telefone" aria-label="Procurar clientes"/></div>
    {saved.length>0&&<Pick label="Segmento guardado" value={saved.find(s=>JSON.stringify(s.filter)===JSON.stringify(filter))?.id||''} all="Segmentos" options={saved.map(s=>[s.id,`${s.name} (${s.count})`])} onChange={v=>setFilter(saved.find(s=>s.id===v)?.filter||EMPTY_FILTER)}/>}
    <Pick label="Alojamento" value={filter.propertyIds.length===1?filter.propertyIds[0]:''} all="Alojamentos" options={o.properties.map(p=>[p.id,p.name])} onChange={v=>apply({propertyIds:v?[v]:[]})}/>
    <Pick label="País" value={filter.countries.length===1?filter.countries[0]:''} all="Países" options={o.countries.map(c=>[c,countryName(c)])} onChange={v=>apply({countries:v?[v]:[]})}/>
    {o.tags.length>0&&<Pick label="Etiqueta" value={filter.tags.length===1?filter.tags[0]:''} all="Etiquetas" options={o.tags.map(t=>[t.tag,`${t.tag} (${t.n})`])} onChange={v=>apply({tags:v?[v]:[]})}/>}
    <Button variant="outline" aria-expanded={more} onClick={()=>setMore(!more)}><SlidersHorizontal/> Mais filtros</Button></div>
   {more&&<FilterFields filter={filter} onChange={setFilter} compact/>}
   <div className="crm-active" aria-live="polite"><strong>{list?plural(list.total,'cliente','clientes'):'A procurar…'}</strong>{busy&&list&&<LoaderCircle size={15} className="spin"/>}{chips}{isFiltered(filter)&&<button type="button" className="rsv-link" onClick={()=>setFilter(EMPTY_FILTER)}>Limpar filtros</button>}</div>
   {listError?<Failed error={listError} retry={()=>setTurn(n=>n+1)}/>:!list?<Skeleton className="h-64"/>:!list.total?<div className="crm-empty"><Users/><p><strong>{o.clients?'Nenhum cliente cumpre estes filtros.':'Ainda não há clientes.'}</strong> {o.clients?'Experimenta retirar um deles.':'Cada nova reserva cria a ficha do cliente. Também os podes adicionar à mão.'}</p></div>
   :<div className="crm-scroll" aria-busy={busy}><table><thead><tr><Th by="name" sort={sort} set={setSort}>Cliente</Th><Th by="n" sort={sort} set={setSort} num>Reservas</Th><Th by="ltv" sort={sort} set={setSort} num>LTV</Th><Th by="aov" sort={sort} set={setSort} num>AOV</Th><Th by="frequency" sort={sort} set={setSort} num>Frequência</Th><th>Alojamentos</th><Th by="last" sort={sort} set={setSort}>Estadia</Th><Th by="profile" sort={sort} set={setSort} num>Perfil</Th></tr></thead>
     <tbody>{list.clients.map(c=><Row key={c.id} c={c} onOpen={()=>setOpen(c.id)}/>)}</tbody></table></div>}
   {list&&list.total>PAGE&&<nav className="crm-pages" aria-label="Páginas"><Button variant="outline" size="icon" disabled={!page} aria-label="Página anterior" onClick={()=>setPage(page-1)}><ChevronLeft/></Button><span>{page*PAGE+1} a {Math.min(list.total,(page+1)*PAGE)} de {list.total.toLocaleString('pt-PT')}</span><Button variant="outline" size="icon" disabled={page+1>=pages} aria-label="Página seguinte" onClick={()=>setPage(page+1)}><ChevronRight/></Button></nav>}
  </section></div>
  {open&&<ClientSheet key={open} id={open} tags={o.tags.map(t=>t.tag)} onOpen={setOpen} onClose={()=>setOpen('')} onChanged={refresh}/>}
  {adding&&<NewClient onClose={()=>setAdding(false)} onOpen={id=>{setAdding(false);refresh();setOpen(id)}}/>}</>;
}
function Kpi({icon,label,value,note,help}:{icon:ReactNode,label:string,value:string,note:string,help?:string}){
 return <div className="crm-kpi"><header>{icon}<h2>{label}</h2>{help&&<button type="button" className="crm-help" aria-label={`Como se calcula: ${help}`}><Info size={14}/><span role="tooltip">{help}</span></button>}</header><strong>{value}</strong><small>{note}</small></div>;
}
const Pick=({label,value,all,options,onChange}:{label:string,value:string,all:string,options:[string,string][],onChange:(v:string)=>void})=><select className={'native-select crm-pick'+(value?' on':'')} aria-label={label} value={value} onChange={e=>onChange(e.target.value)}><option value="">{all}</option>{options.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>;
function Th({by,sort,set,num,children}:{by:Sort,sort:{by:Sort,desc:boolean},set:(s:{by:Sort,desc:boolean})=>void,num?:boolean,children:ReactNode}){
 const on=sort.by===by,Icon=sort.desc?ArrowDown:ArrowUp;
 return <th className={num?'num':undefined} aria-sort={on?(sort.desc?'descending':'ascending'):undefined}><button type="button" onClick={()=>set({by,desc:on?!sort.desc:by!=='name'})}>{children}{on&&<Icon size={13}/>}</button></th>;
}
export function ContactIcons({c}:{c:Pick<ClientRow,'email'|'phone'|'firstName'|'relay'>}){
 const wa=waPhone(c.phone);
 return <span className="crm-contact" onClick={e=>e.stopPropagation()}>{wa&&<a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" title="Abrir WhatsApp" aria-label={`WhatsApp de ${c.firstName}`}><MessageCircle/></a>}{c.phone&&<a href={`tel:${c.phone.replace(/[^\d+]/g,'')}`} title={c.phone} aria-label={`Telefonar a ${c.firstName}`}><Phone/></a>}{c.email&&<a href={`mailto:${c.email}`} className={c.relay?'relay':undefined} title={c.relay?`${c.email} (endereço temporário da plataforma)`:c.email} aria-label={`Email de ${c.firstName}`}><Mail/></a>}</span>;
}
function Row({c,onOpen}:{c:ClientRow,onOpen:()=>void}){
 const name=guestName(c),origin=countryName(c.country||c.nationality),shown=c.places.slice(0,2),day=c.next||c.last;
 return <tr onClick={onOpen}><td className="crm-who"><div><Avatar name={name}/><div><button type="button" onClick={e=>{e.stopPropagation();onOpen()}}>{name}{c.vip&&<Crown size={15} aria-label="VIP"/>}</button><p><SegmentTag s={c.segment}/>{origin&&<span>{origin}</span>}{c.duplicate&&<span className="crm-warn">Possível duplicado</span>}{c.tags.slice(0,2).map(t=><span key={t} className="crm-tag">{t}</span>)}</p></div><ContactIcons c={c}/></div></td>
  <td className="num" data-label="Reservas">{c.n||'—'}</td><td className="num strong" data-label="LTV">{c.priced?euro(c.ltvCents):'—'}</td><td className="num" data-label="AOV">{c.aovCents===null?'—':<span title={c.above?'Acima da média':undefined}>{euro(c.aovCents)}{c.above&&<TrendingUp size={14} className="crm-up" aria-label="Acima da média"/>}</span>}</td><td className="num" data-label="Frequência">{c.n?`${dec(c.frequency)}×/ano`:'—'}</td>
  <td data-label="Alojamentos" className="crm-places">{shown.map(p=><span key={p.id}>{p.name.replace(/ by Umbral$/i,'')}{p.n>1&&<b>{p.n}×</b>}</span>)}{c.places.length>2&&<span title={c.places.slice(2).map(p=>p.name).join(', ')}>+{c.places.length-2}</span>}{!c.places.length&&'—'}</td>
  <td data-label="Estadia" className="crm-when">{c.segment==='active'&&!c.next?<><strong>Hospedado agora</strong>{c.last&&<small>anterior em {fullDay(c.last)}</small>}</>:day?<><strong>{c.next?`Chega ${fullDay(day)}`:fullDay(day)}</strong><small>{ago(day)}</small></>:'—'}</td><td className="num" data-label="Perfil"><Ring value={profileScore(c.missing)}/></td></tr>;
}
/** Um chip por condição, com um botão para a retirar. */
function describeChips(f:Filter,set:(f:Filter)=>void,name:{property:(id:string)=>string,country:(c:string)=>string}){
 return (Object.keys(EMPTY_FILTER) as (keyof Filter)[]).flatMap(k=>{const one={...EMPTY_FILTER,[k]:f[k]} as Filter,[text]=describeFilter(one,name);return text?[<button key={k} type="button" className="crm-chip" aria-label={`Retirar filtro: ${text}`} onClick={()=>set({...f,[k]:EMPTY_FILTER[k]})}>{text}<X size={13}/></button>]:[]});
}
const AWAY=[[0,'Em qualquer altura'],[3,'3 meses'],[6,'6 meses'],[12,'1 ano'],[18,'18 meses'],[24,'2 anos'],[36,'3 anos']] as const;
/** Condições partilhadas pela tabela e pelos segmentos guardados. */
export function FilterFields({filter:f,onChange,compact,lists}:{filter:Filter,onChange:(f:Filter)=>void,compact?:boolean,lists?:{properties:{id:string,name:string}[],countries:string[],tags:string[]}}){
 const set=(p:Partial<Filter>)=>onChange({...f,...p}),flip=<T,>(a:T[],v:T)=>a.includes(v)?a.filter(x=>x!==v):[...a,v],num=(v:string)=>Number(v);
 const many=<T extends string>(label:string,all:readonly (readonly [T,string])[],value:T[],put:(v:T[])=>void)=>all.length>0&&<div className="em-field wide"><span>{label}</span><div className="em-pills multi" role="group" aria-label={label}>{all.map(([k,l])=><button key={k} type="button" aria-pressed={value.includes(k)} onClick={()=>put(flip(value,k))}>{l}</button>)}</div></div>;
 return <div className={'em-grid crm-filters'+(compact?' compact':'')}>
  {many<Segment>('Segmento',SEGMENTS.map(s=>[s,SEGMENT_LABEL[s]] as const),f.segments,v=>set({segments:v}))}
  {many('Reservou por',CHANNELS.map(c=>[c,c] as const),f.channels,v=>set({channels:v}))}
  <label className="em-field"><span>Reservas</span><select className="native-select" value={f.minStays} onChange={e=>set({minStays:num(e.target.value)})}><option value={0}>Qualquer número</option>{[1,2,3,5,10].map(n=><option key={n} value={n}>{n} ou mais</option>)}</select></label>
  <label className="em-field"><span>Valor total</span><select className="native-select" value={f.minLtvCents} onChange={e=>set({minLtvCents:num(e.target.value)})}><option value={0}>Qualquer valor</option>{[250,500,1000,2500,5000].map(n=><option key={n} value={n*100}>Desde {n.toLocaleString('pt-PT')} €</option>)}</select></label>
  <label className="em-field"><span>Última estadia há menos de</span><select className="native-select" value={f.withinMonths} onChange={e=>set({withinMonths:num(e.target.value)})}>{AWAY.map(([n,l])=><option key={n} value={n}>{l}</option>)}</select></label>
  <label className="em-field"><span>Sem voltar há mais de</span><select className="native-select" value={f.awayMonths} onChange={e=>set({awayMonths:num(e.target.value)})}>{AWAY.map(([n,l])=><option key={n} value={n}>{l}</option>)}</select></label>
  <label className="em-field"><span>Sinal</span><select className="native-select" value={f.signal} onChange={e=>set({signal:e.target.value as Filter['signal']})}><option value="">Nenhum em especial</option>{Object.entries(SIGNAL_INFO).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></label>
  <label className="em-field"><span>Falta na ficha</span><select className="native-select" value={f.missing} onChange={e=>set({missing:e.target.value as ''|ProfileField})}><option value="">Não interessa</option>{FIELDS.map(k=><option key={k} value={k}>{FIELD_LABEL[k]}</option>)}</select></label>
  {lists&&many('Alojamento',lists.properties.map(p=>[p.id,p.name.replace(/ by Umbral$/i,'')] as const),f.propertyIds,v=>set({propertyIds:v}))}
  {lists&&many('País',lists.countries.slice(0,24).map(c=>[c,countryName(c)] as const),f.countries,v=>set({countries:v}))}
  {lists&&many('Etiquetas',lists.tags.map(t=>[t,t] as const),f.tags,v=>set({tags:v}))}
  <label className="crm-check wide"><input type="checkbox" checked={f.reachable} onChange={e=>set({reachable:e.target.checked})}/>Só quem pode receber campanhas (tem email pessoal e não pediu para sair)</label></div>;
}
function saveCsv(rows:ClientRow[]){
 const head=['Nome','Email','Telefone','País','Nacionalidade','Segmento','VIP','Reservas','Estadias','LTV (€)','AOV (€)','Reservas por ano','Primeira estadia','Última estadia','Próxima chegada','Alojamentos','Etiquetas','Perfil completo (%)','Aceita campanhas'];
 const money=(c:number|null)=>c===null?'':(c/100).toFixed(2).replace('.',',');
 // Um texto que comece por =, + ou @ seria lido pelo Excel como fórmula.
 const cell=(v:string|number)=>{const s=String(v);return `"${(/^[=@\t\r]/.test(s)||/^[+-](?![\d\s().-]+$)/.test(s)?"'"+s:s).replace(/"/g,'""')}"`};
 const lines=rows.map(c=>[guestName(c),c.email,c.phone,countryName(c.country),countryName(c.nationality),SEGMENT_LABEL[c.segment],c.vip?'Sim':'',c.n,c.stays,c.priced?money(c.ltvCents):'',money(c.aovCents),c.n?dec(c.frequency):'',c.first||'',c.last||'',c.next||'',c.places.map(p=>p.name).join(' | '),c.tags.join(' | '),profileScore(c.missing),c.missing.includes('email')||c.optout?'Não':'Sim'].map(cell).join(';'));
 const url=URL.createObjectURL(new Blob(['\ufeff'+[head.map(cell).join(';'),...lines].join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`clientes-umbral-${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
