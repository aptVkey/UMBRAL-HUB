"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Check,ChevronDown,ChevronRight,CircleCheck,FileUp,Landmark,LoaderCircle,Lock,LockOpen,Search,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Input} from '@/components/ui/input';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Skeleton} from '@/components/ui/skeleton';
import {Textarea} from '@/components/ui/textarea';
import {call} from '@/components/ops-ui';
import AuditConfig from '@/components/audit-config';
import {SendSlips,SlipsTab} from '@/components/audit-slips';
import {CountForm,DayBar,Dot,Empty,ErrorLine,longDay,ProofBar,send,Sheet,STATES,useAct,useAudit,when,yesterday} from '@/components/audit-ui';
import {closeBlockers,DAILY,dayPt,euro,FILE_LABEL,GROUP_LABEL,GROUP_PROOF,GROUPS,plural,STATE_LABEL,type AuditDay,type DayRow,type Group,type Issue,type Move,type MoveState,type Totals} from '@/lib/audit';

export type AuditTab='Fecho de Caixa'|'Diários'|'Talões'|'Enviar Talões'|'Configuração';
type Open={issues:Issue[],days:DayRow[],waiting:{type:string,n:number,cents:number,due:string}[],canEdit:boolean};
type Filter={group:Group|'',state:MoveState|'',cashbox:string,user:string,q:string};
const NO_FILTER:Filter={group:'',state:'',cashbox:'',user:'',q:''};
/** O dia escolhido mantém-se ao mudar de separador. */
let lastDay='';

export default function AuditArea({tab,desc,onTab}:{tab:AuditTab,desc:string,onTab:(t:string)=>void}){
 return <div className="ops aud">{tab==='Enviar Talões'?<SendSlips desc={desc}/>:tab==='Configuração'?<AuditConfig desc={desc}/>:<Daily tab={tab} desc={desc} onTab={onTab}/>}</div>;
}

function Daily({tab,desc,onTab}:{tab:'Fecho de Caixa'|'Diários'|'Talões',desc:string,onTab:(t:string)=>void}){
 const [day,setDayState]=useState(lastDay),[view,setView]=useState<'day'|'open'>('day'),[filter,setFilter]=useState<Filter>(NO_FILTER);
 const open=useAudit<Open>('/api/audit/open'),cur=useAudit<AuditDay>(day?`/api/audit/day?day=${day}`:null),setDay=(d:string)=>{lastDay=d;setDayState(d)};
 // Abre no último dia com dados; sem nenhum, em ontem.
 useEffect(()=>{if(!day&&(open.data||open.error))setDay(open.data?.days.find(d=>d.files.some(f=>f==='diary'||f==='invoices'))?.day||yesterday())},[day,open.data,open.error]);
 const reload=()=>Promise.all([cur.reload(),open.reload()]),d=cur.data?.day===day?cur.data:null,n=open.data?.issues.filter(i=>!i.note).length||0;
 const goto=(x:string)=>{setDay(x);setView('day')},see=(f:Partial<Filter>)=>{setFilter({...NO_FILTER,...f});onTab('Diários')};
 return <><div className="page-heading ops-heading"><div><div className="eyebrow">AUDITORIA</div><h1>{tab}</h1><p>{desc}</p></div>{tab==='Fecho de Caixa'&&<div className="ops-switch" role="group" aria-label="Vista"><button type="button" aria-pressed={view==='day'} onClick={()=>setView('day')}>Dia</button><button type="button" aria-pressed={view==='open'} onClick={()=>setView('open')}>Em aberto{n>0&&<b className="aud-n">{n}</b>}</button></div>}</div>
  {tab==='Fecho de Caixa'&&view==='open'?open.error&&!open.data?<ErrorLine text={open.error} retry={open.reload}/>:open.data?<OpenView data={open.data} onDay={goto} reload={reload}/>:<Loading/>:<>
   <DayBar day={day||yesterday()} onDay={setDay}>{d&&<DayStatus d={d}/>}</DayBar>
   {cur.error?<ErrorLine text={cur.error} retry={cur.reload}/>:!d?<Loading/>:tab==='Fecho de Caixa'?<Overview key={day} d={d} reload={reload} onDay={goto} see={see} onTab={onTab}/>:tab==='Diários'?<Ledger key={day} d={d} filter={filter} setFilter={setFilter} reload={reload}/>:<SlipsTab key={day} d={d} reload={reload}/>}
  </>}</>;
}
const Loading=()=><div className="loading-list" role="status" aria-label="A carregar"><Skeleton className="h-28"/><Skeleton className="h-64"/></div>;
const DayStatus=({d}:{d:AuditDay})=>d.status==='closed'?<span className="aud-status closed"><Lock size={15}/> Fechado por {d.closedBy}{d.closedAt?`, ${when(d.closedAt)}`:''}</span>:<span className="aud-status">{longDay(d.day)}</span>;

/** Largar ou escolher os ficheiros do dia. Cada um é reconhecido pelo conteúdo. */
function Files({d,reload,onDay}:{d:AuditDay,reload:()=>Promise<unknown>,onDay:(x:string)=>void}){
 const input=useRef<HTMLInputElement>(null),[busy,setBusy]=useState(''),[errors,setErrors]=useState<string[]>([]),[over,setOver]=useState(false);
 async function take(list:FileList|File[]|null){const files=[...(list||[])];if(!files.length||busy)return;const bad:string[]=[],days:string[]=[];setErrors([]);
  for(const [i,file] of files.entries()){setBusy(`A importar ${i+1} de ${files.length}…`);
   if(file.size>4_300_000){bad.push(`${file.name}: o ficheiro é demasiado grande.`);continue}
   try{const form=new FormData();form.set('file',file);const r=await call<{kind:string,day:string,message:string}>('/api/audit/import',{method:'POST',body:form});toast.success(r.message);if(r.kind==='diary'||r.kind==='invoices')days.push(r.day)}catch(e){bad.push(`${file.name}: ${e instanceof Error?e.message:'não foi possível importar.'}`)}}
  setBusy('');setErrors(bad);if(input.current)input.current.value='';const other=days.sort().pop();await reload();if(other&&other!==d.day)onDay(other)}
 const have=new Map(d.files.map(f=>[f.kind,f])),kinds=[...DAILY,...d.files.map(f=>f.kind).filter(k=>!DAILY.includes(k)&&k!=='booking')];
 return <section className={'aud-files'+(over?' over':'')} aria-label="Ficheiros do dia" onDragOver={e=>{if(d.canEdit){e.preventDefault();setOver(true)}}} onDragLeave={()=>setOver(false)} onDrop={e=>{e.preventDefault();setOver(false);if(d.canEdit)take(e.dataTransfer.files)}}>
  <ul>{kinds.map(k=>{const f=have.get(k);return <li key={k} className={f?'on':''} title={f?`${f.name}, por ${f.by}, ${when(f.at)}`:undefined}>{f?<Check size={15}/>:<i/>}<span>{FILE_LABEL[k]}</span><small>{f?plural(f.rows,'linha','linhas'):'por importar'}</small></li>})}<li className={d.bookingUntil?'on':''}>{d.bookingUntil?<Check size={15}/>:<i/>}<span>{FILE_LABEL.booking}</span><small>{d.bookingUntil?`até ${dayPt(d.bookingUntil)}`:'por importar'}</small></li></ul>
  {d.canEdit&&<><Button variant="outline" disabled={!!busy} onClick={()=>input.current?.click()}>{busy?<LoaderCircle className="spin"/>:<FileUp/>} {busy||'Importar ficheiros'}</Button><input ref={input} type="file" multiple hidden accept=".csv,.xls,.xlsx,.txt,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e=>take(e.target.files)}/></>}
  {errors.length>0&&<div className="ops-error" role="alert">{errors.map(e=><p key={e}>{e}</p>)}</div>}
 </section>;
}

const blank=():Totals=>({total:0,ok:0,confirm:0,waiting:0,missing:0,count:0});
const sumUp=(l:Move[])=>l.reduce((t,m)=>{t.total+=m.cents;t[m.state]+=m.cents;t.count++;return t},blank());
type By='group'|'cashbox'|'user';
function Overview({d,reload,onDay,see,onTab}:{d:AuditDay,reload:()=>Promise<unknown>,onDay:(x:string)=>void,see:(f:Partial<Filter>)=>void,onTab:(t:string)=>void}){
 const [by,setBy]=useState<By>('group'),[count,setCount]=useState<{box:string,mine:{cashbox:string,cents:number,counts:Record<string,number>,note:string}[]}|null>(null),{busy,act}=useAct(reload),s=d.summary,closed=d.status==='closed',can=d.canEdit&&!closed;
 const rows=useMemo(()=>{const m=new Map<string,Move[]>();for(const x of d.moves){const l=m.get(x[by]);if(l)l.push(x);else m.set(x[by],[x])}const r=[...m].map(([k,l])=>({k,t:sumUp(l),l}));return by==='group'?r.sort((a,b)=>GROUPS.indexOf(a.k as Group)-GROUPS.indexOf(b.k as Group)):r.sort((a,b)=>b.t.missing-a.t.missing||b.t.total-a.t.total)},[d,by]);
 const issues=d.issues.filter(i=>i.level!=='info'),info=d.issues.filter(i=>i.level==='info'),left=issues.filter(i=>!i.note),payouts=d.payouts.filter(p=>!p.confirmedBy);
 return <><Files d={d} reload={reload} onDay={onDay}/>
  {!d.moves.length?<Empty icon={<FileUp/>} title="Ainda não há movimentos neste dia">Exporta do PMS o diário de caixa, as faturas do dia e a lista de saídas, e larga aqui os três ficheiros. O Hub reconhece cada um sozinho.</Empty>:<>
   <section className="aud-head"><div className="aud-total"><span>Recebido no PMS</span><strong>{euro(s.total)}</strong><small>{plural(s.count,'pagamento','pagamentos')}</small></div>
    <div className="aud-proof"><ProofBar t={s}/><ul>{STATES.map(x=><li key={x}><button type="button" onClick={()=>see({state:x})}><span><Dot s={x}/> {STATE_LABEL[x]}</span><strong>{euro(s[x])}</strong></button></li>)}</ul></div></section>
   <section className="aud-block"><div className="aud-block-head"><h2>Como foi pago</h2><div className="aud-tabs" role="group" aria-label="Agrupar por">{([['group','Meio'],['cashbox','Caixa'],['user','Utilizador']] as const).map(([k,l])=><button type="button" key={k} aria-pressed={by===k} onClick={()=>setBy(k)}>{l}</button>)}</div></div>
    <div className="aud-table"><div className="aud-tr aud-th" aria-hidden="true"><span>{by==='group'?'Meio de pagamento':by==='cashbox'?'Caixa':'Utilizador'}</span><span>Recebido</span>{STATES.map(x=><span key={x}>{STATE_LABEL[x]}</span>)}<span/></div>
     {rows.map(({k,t,l})=>{const g=k as Group,sub=by==='group'?g==='card'?`${s.slipsHave} de ${plural(s.slipsNeeded,'talão','talões')}`:GROUP_PROOF[g]:by==='cashbox'?[...new Set(l.map(m=>m.user))].join(', '):[...new Set(l.map(m=>m.cashbox))].join(', ');
      return <button type="button" className="aud-tr" key={k} onClick={()=>by==='group'&&g==='card'?onTab('Talões'):see({[by]:k})}><span className="aud-name"><strong>{by==='group'?GROUP_LABEL[g]:k||'Sem nome'}</strong><small>{sub}</small></span><span className="aud-num main">{euro(t.total)}</span>{STATES.map(x=><span key={x} className={'aud-num s-'+x+(t[x]?'':' zero')} data-l={STATE_LABEL[x]}>{t[x]?euro(t[x]):'–'}</span>)}<ChevronRight size={16} aria-hidden="true"/></button>})}</div></section>
   <section className="aud-block"><div className="aud-block-head"><h2>Por resolver {left.length>0&&<small>{left.length}</small>}</h2></div>{issues.length?<IssueList list={issues} can={d.canEdit} reload={reload}/>:<p className="aud-good"><CircleCheck size={18}/> Não há diferenças neste dia.</p>}</section>
   <div className="aud-cols">
    <section className="aud-block"><div className="aud-block-head"><h2>Dinheiro nas caixas</h2></div>{d.cash.length?<ul className="aud-rows">{d.cash.map(c=>{const diff=c.counted===null?null:c.counted-c.expected;return <li key={c.cashbox}><div><strong>{c.cashbox}</strong><small>{c.counted===null?'Por contar':`Contado por ${c.by}`}{c.note&&` · ${c.note}`}</small></div><div className="aud-right"><strong>{euro(c.counted??c.expected)}</strong><small className={diff?'bad':''}>{c.counted===null?'no PMS':diff?`${diff>0?'sobram':'faltam'} ${euro(Math.abs(diff))}`:'certo'}</small></div>{can&&<Button variant="outline" size="sm" onClick={()=>setCount({box:c.cashbox,mine:c.counted===null?[]:[{cashbox:c.cashbox,cents:c.counted,counts:{},note:c.note}]})}>{c.counted===null?'Contar':'Corrigir'}</Button>}</li>})}</ul>:<p className="aud-none">Não entrou dinheiro neste dia.</p>}</section>
    <section className="aud-block"><div className="aud-block-head"><h2>Pagamentos da Booking</h2></div>{payouts.length?<ul className="aud-rows">{payouts.map(p=><li key={p.id}><div><strong>{dayPt(p.paidOn)}</strong><small>{plural(p.lines,'reserva','reservas')} · {p.id}</small></div><div className="aud-right"><strong>{euro(p.net||p.gross)}</strong><small>por ver no banco</small></div>{d.canEdit&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>act(()=>send('/api/audit/checks','POST',{kind:'payout',id:p.id,on:true}),'Pagamento confirmado.')}><Check/> Confirmar</Button>}</li>)}</ul>:<p className="aud-none">{d.bookingUntil?'Todos os pagamentos importados estão confirmados.':'Importa o relatório de pagamentos da Booking para ligar cada reserva ao seu pagamento.'}</p>}</section>
   </div>
   {d.waiting.length>0&&<More title="Reservas com saída neste dia, ainda dentro do prazo" n={d.waiting.length}><IssueList list={d.waiting} can={false} reload={reload}/></More>}
   {info.length>0&&<More title="Só para saber" n={info.length}><IssueList list={info} can={false} reload={reload}/></More>}
   {d.log.length>0&&<More title="Histórico do dia" n={d.log.length}><ul className="aud-log">{d.log.map((l,i)=><li key={i}><time>{when(l.at)}</time><span>{l.body}</span><small>{l.by}</small></li>)}</ul></More>}
   {d.canEdit&&<CloseBar d={d} reload={reload}/>}</>}
  {count!==null&&<Sheet title={`Contar a caixa ${count.box}`} desc={`Dinheiro de ${dayPt(d.day)}.`} onClose={()=>setCount(null)}><CountForm day={d.day} boxes={[]} box={count.box} mine={count.mine} onSaved={async()=>{setCount(null);await reload()}}/></Sheet>}
 </>;
}
function CloseBar({d,reload}:{d:AuditDay,reload:()=>Promise<unknown>}){
 const {busy,act}=useAct(reload),[reason,setReason]=useState<string|null>(null),left=closeBlockers(d),go=(close:boolean)=>act(()=>send('/api/audit/day','PUT',{day:d.day,close,reason:reason||''}),close?'Dia fechado.':'Dia reaberto.');
 if(d.status==='closed')return d.isAdmin?<div className="aud-close">{reason===null?<><p>O dia está fechado. Só um administrador o pode reabrir.</p><Button variant="outline" onClick={()=>setReason('')}><LockOpen/> Reabrir</Button></>:<form onSubmit={e=>{e.preventDefault();go(false)}}><Input autoFocus maxLength={300} placeholder="Motivo da reabertura" value={reason} onChange={e=>setReason(e.target.value)}/><Button variant="outline" type="button" onClick={()=>setReason(null)}>Cancelar</Button><Button className="primary-btn" disabled={busy||reason.trim().length<4}>Reabrir o dia</Button></form>}</div>:null;
 return <div className="aud-close"><p>{left.length?<>Para fechar o dia falta {left.join('; ')}.</>:'Está tudo resolvido. O dia pode ser fechado; o que ainda está no prazo continua a ser seguido.'}</p><Button className="primary-btn" disabled={busy||left.length>0} onClick={()=>go(true)}><Lock/> Fechar o dia</Button></div>;
}
function More({title,n,children}:{title:string,n:number,children:React.ReactNode}){return <details className="aud-more"><summary><ChevronDown size={17}/> {title} <small>{n}</small></summary>{children}</details>}

/** Lista de diferenças. Justificar pede sempre uma nota; a diferença fica registada com quem a justificou. */
function IssueList({list,can,reload,onDay}:{list:Issue[],can:boolean,reload:()=>Promise<unknown>,onDay?:(d:string)=>void}){
 const [edit,setEdit]=useState(''),[note,setNote]=useState(''),[all,setAll]=useState(false),{busy,act}=useAct(reload),shown=all?list:list.slice(0,40);
 const save=async(key:string,text:string)=>{if(await act(()=>send('/api/audit/checks','POST',{kind:'note',key,note:text}),text?'Diferença justificada.':'Justificação retirada.'))setEdit('')};
 return <><ul className="aud-issues">{shown.map(i=><li key={i.key} className={i.note?'done':''}><Dot s={i.note?'ok':i.level}/><div className="aud-issue"><strong>{i.title}</strong>{i.detail&&<p>{i.detail}</p>}{(onDay||i.cashbox||i.user)&&<div className="aud-meta">{onDay&&<button type="button" onClick={()=>onDay(i.day)}>{dayPt(i.day)}</button>}{i.cashbox&&<span>Caixa {i.cashbox}</span>}{i.user&&<span>{i.user}</span>}</div>}
   {i.note&&<p className="aud-note"><b>{i.noteBy}:</b> {i.note}{can&&<button type="button" disabled={busy} onClick={()=>save(i.key,'')}>Retirar</button>}</p>}
   {edit===i.key&&<form onSubmit={e=>{e.preventDefault();save(i.key,note.trim())}}><Textarea autoFocus rows={2} maxLength={500} placeholder="O que aconteceu e porque está certo assim" value={note} onChange={e=>setNote(e.target.value)}/><div><Button type="button" variant="outline" size="sm" onClick={()=>setEdit('')}>Cancelar</Button><Button size="sm" className="primary-btn" disabled={busy||note.trim().length<4}>Guardar</Button></div></form>}</div>
   {can&&!i.note&&edit!==i.key&&<button type="button" className="aud-link" onClick={()=>{setEdit(i.key);setNote('')}}>Justificar</button>}</li>)}</ul>
  {list.length>shown.length&&<button type="button" className="aud-link aud-all" onClick={()=>setAll(true)}>Mostrar as {list.length}</button>}</>;
}

const WAIT:Record<string,string>={wait_booking:'Reservas Booking por faturar',wait_agency:'Reservas de agências por faturar',wait_guest:'Reservas diretas por faturar'};
const KINDS:[string,string,(i:Issue)=>boolean][]=[['','Tudo',()=>true],['stay','Reservas',i=>i.scope==='stay'],['card','Cartões e talões',i=>/^(card|slip|closing)/.test(i.type)],['bank','Banco e Booking',i=>/^(transfer|booking)/.test(i.type)],['cash','Dinheiro',i=>i.type==='cash_diff'],['doc','Documentos',i=>/^(diary|user|no_|doc|invoice)/.test(i.type)]];
function OpenView({data,onDay,reload}:{data:Open,onDay:(d:string)=>void,reload:()=>Promise<unknown>}){
 const [kind,setKind]=useState(''),[done,setDone]=useState(false),pool=data.issues.filter(i=>done||!i.note),list=pool.filter(KINDS.find(k=>k[0]===kind)![2]),sum=list.reduce((n,i)=>n+Math.abs(i.cents),0);
 if(!data.days.length)return <Empty icon={<FileUp/>} title="Ainda não há dias importados">Começa por importar os ficheiros de um dia.</Empty>;
 return <div className="aud-openview"><section className="aud-block"><div className="aud-block-head"><h2>Por resolver <small>{list.length}</small></h2><span className="aud-sum">{euro(sum)} em diferenças</span></div>
   <div className="ops-filters">{KINDS.map(([k,l,f])=>{const n=pool.filter(f).length;return k&&!n?null:<button type="button" key={k} className="ops-toggle" aria-pressed={kind===k} onClick={()=>setKind(k)}>{l} <small>{n}</small></button>})}<label className="aud-tick"><Checkbox checked={done} onCheckedChange={v=>setDone(v===true)}/> Mostrar justificadas</label></div>
   {list.length?<IssueList list={list} can={data.canEdit} reload={reload} onDay={onDay}/>:<p className="aud-good"><CircleCheck size={18}/> Nada por resolver.</p>}</section>
  <aside>{data.waiting.length>0&&<section className="aud-block"><div className="aud-block-head"><h2>Dentro do prazo</h2></div><ul className="aud-rows">{data.waiting.map(w=><li key={w.type}><div><strong>{WAIT[w.type]||w.type}</strong><small>{plural(w.n,'reserva','reservas')} · a primeira vence a {dayPt(w.due)}</small></div><div className="aud-right"><strong>{euro(w.cents)}</strong></div></li>)}</ul></section>}
   <section className="aud-block"><div className="aud-block-head"><h2>Dias</h2></div><ul className="aud-days">{data.days.map(d=><li key={d.day}><button type="button" onClick={()=>onDay(d.day)}><span>{dayPt(d.day)}{d.status==='closed'&&<Lock size={13} aria-label="Fechado"/>}</span>{d.summary&&d.summary.count>0?<><ProofBar small t={d.summary}/><small>{d.summary.total?Math.floor(d.summary.ok/d.summary.total*100):100}% provado</small></>:<small className="aud-wide">Sem movimentos</small>}</button></li>)}</ul></section></aside></div>;
}

/** O que precisa de alguém vem primeiro; dentro de cada estado, por hora. */
const FIRST:MoveState[]=['missing','confirm','waiting','ok'];
/** Todos os movimentos do dia, com confirmação em conjunto do que foi visto no banco. */
function Ledger({d,filter,setFilter,reload}:{d:AuditDay,filter:Filter,setFilter:(f:Filter)=>void,reload:()=>Promise<unknown>}){
 const [sel,setSel]=useState<Set<string>>(new Set()),[limit,setLimit]=useState(100),{busy,act}=useAct(async()=>{setSel(new Set());await reload()}),set=(p:Partial<Filter>)=>{setSel(new Set());setLimit(100);setFilter({...filter,...p})};
 const q=filter.q.trim().toLowerCase(),list=useMemo(()=>d.moves.filter(m=>(!filter.group||m.group===filter.group)&&(!filter.state||m.state===filter.state)&&(!filter.cashbox||m.cashbox===filter.cashbox)&&(!filter.user||m.user===filter.user)&&(!q||[m.guest,m.room,m.resno,m.doc,m.house,euro(m.cents)].join(' ').toLowerCase().includes(q))).sort((a,b)=>FIRST.indexOf(a.state)-FIRST.indexOf(b.state)),[d,filter,q]);
 // Só se confirma à mão o que depende de alguém ver o banco; cartões, dinheiro e Booking têm a sua própria prova.
 const tickable=(m:Move)=>d.canEdit&&(m.checkedBy!==''||(['transfer','online','other'].includes(m.group)&&m.state!=='ok')||(m.group==='booking'&&(m.state==='waiting'||m.state==='missing'))),options=(k:'cashbox'|'user')=>[...new Set(d.moves.map(m=>m[k]))].filter(Boolean).sort();
 const ticks=list.filter(m=>tickable(m)&&!m.checkedBy&&m.group!=='booking'),chosen=d.moves.filter(m=>sel.has(m.id)),undo=chosen.length>0&&chosen.every(m=>m.checkedBy),any=Object.values(filter).some(Boolean),total=list.reduce((n,m)=>n+m.cents,0);
 const flip=(id:string)=>setSel(s=>{const n=new Set(s);if(!n.delete(id))n.add(id);return n});
 if(!d.moves.length)return <Empty icon={<FileUp/>} title="Ainda não há movimentos neste dia">Importa o diário de caixa em Fecho de Caixa.</Empty>;
 return <><div className="ops-filters"><div className="bar-search"><Search size={17}/><Input aria-label="Procurar" placeholder="Hóspede, reserva, documento ou valor" value={filter.q} onChange={e=>set({q:e.target.value})}/></div>
   <NativeSelect aria-label="Meio de pagamento" value={filter.group} onChange={e=>set({group:e.target.value as Group})}><NativeSelectOption value="">Todos os meios</NativeSelectOption>{d.summary.methods.map(m=><NativeSelectOption key={m.group} value={m.group}>{m.label}</NativeSelectOption>)}</NativeSelect>
   <NativeSelect aria-label="Estado" value={filter.state} onChange={e=>set({state:e.target.value as MoveState})}><NativeSelectOption value="">Todos os estados</NativeSelectOption>{STATES.map(s=><NativeSelectOption key={s} value={s}>{STATE_LABEL[s]}</NativeSelectOption>)}</NativeSelect>
   <NativeSelect aria-label="Caixa" value={filter.cashbox} onChange={e=>set({cashbox:e.target.value})}><NativeSelectOption value="">Todas as caixas</NativeSelectOption>{options('cashbox').map(c=><NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}</NativeSelect>
   <NativeSelect aria-label="Utilizador" value={filter.user} onChange={e=>set({user:e.target.value})}><NativeSelectOption value="">Todos os utilizadores</NativeSelectOption>{options('user').map(c=><NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}</NativeSelect>
   {any&&<button type="button" className="aud-link" onClick={()=>set(NO_FILTER)}><X size={15}/> Limpar</button>}</div>
  <div className="aud-count-line"><span>{plural(list.length,'pagamento','pagamentos')} · <b>{euro(total)}</b></span>{ticks.length>0&&<button type="button" className="aud-link" onClick={()=>setSel(sel.size?new Set():new Set(ticks.map(m=>m.id)))}>{sel.size?'Limpar seleção':`Selecionar ${ticks.length===1?'o que falta':`os ${ticks.length} que faltam`} confirmar`}</button>}</div>
  {list.length?<ul className="aud-ledger">{list.slice(0,limit).map(m=>{const t=tickable(m);return <li key={m.id} className={sel.has(m.id)?'sel':''}>{t?<Checkbox checked={sel.has(m.id)} onCheckedChange={()=>flip(m.id)} aria-label={`Selecionar ${euro(m.cents)} de ${m.guest}`}/>:<span className="aud-nocheck"/>}
    <div className="aud-who"><strong>{m.guest||'Sem nome'}</strong><small>{[m.house,m.room&&`quarto ${m.room}`,m.resno&&`reserva ${m.resno}`].filter(Boolean).join(' · ')}</small></div>
    <div className="aud-doc"><span>{m.doc||'Sem documento'}</span><small>{m.time.slice(0,5)} · {m.user}</small></div>
    <div className="aud-how"><span>{m.group==='card'?m.method:GROUP_LABEL[m.group]}</span><small>{m.cashbox}</small></div>
    <strong className={'aud-num'+(m.cents<0?' neg':'')}>{euro(m.cents)}</strong>
    <div className="aud-state"><span><Dot s={m.state}/> {STATE_LABEL[m.state]}</span><small>{m.why}</small></div></li>})}</ul>:<Empty icon={<Search/>} title="Nenhum pagamento com estes filtros"/>}
  {list.length>limit&&<button type="button" className="aud-link aud-all" onClick={()=>setLimit(limit+200)}>Mostrar mais {Math.min(200,list.length-limit)}</button>}
  {chosen.length>0&&<div className="aud-bulk" role="status"><span><b>{chosen.length}</b> {chosen.length===1?'selecionado':'selecionados'} · <b>{euro(chosen.reduce((n,m)=>n+m.cents,0))}</b></span><Button variant="outline" onClick={()=>setSel(new Set())}>Cancelar</Button><Button className="primary-btn" disabled={busy} onClick={()=>act(()=>send('/api/audit/checks','POST',{kind:'moves',ids:[...sel],on:!undo}),undo?'Confirmação retirada.':'Pagamentos confirmados.')}>{busy?<LoaderCircle className="spin"/>:<Landmark/>} {undo?'Retirar confirmação':'Confirmei no banco'}</Button></div>}</>;
}
