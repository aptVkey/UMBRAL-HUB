"use client";
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {CalendarDays,Check,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,ExternalLink,FileText,Landmark,LoaderCircle,Trash2,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Textarea} from '@/components/ui/textarea';
import {call} from '@/components/ops-ui';
import {addDay,COINS,dayPt,euro,plural,toCents,type Group,type Issue,type Move,type MoveState,type Payout,type PayoutItem,type Slip,type TerminalName,type Totals} from '@/lib/audit';

export const send=<T,>(url:string,method:string,body:unknown)=>call<T>(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
/** Carrega e recarrega um endereço da Auditoria, mantendo no ecrã o que já lá estava. */
export function useAudit<T>(url:string|null){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),turn=useRef(0);
 const reload=useCallback(async()=>{if(!url)return;const n=++turn.current;setBusy(true);try{const d=await call<T>(url);if(n===turn.current){setData(d);setError('')}}catch(e){if(n===turn.current)setError(e instanceof Error?e.message:'Não foi possível carregar.')}finally{if(n===turn.current)setBusy(false)}},[url]);
 useEffect(()=>{reload()},[reload]);
 return {data,error,busy,reload};
}
/** Uma ação de cada vez, com aviso no fim. Devolve true se correu bem. */
export function useAct(after:()=>unknown){
 const [busy,setBusy]=useState(false);
 return {busy,act:async(job:()=>Promise<unknown>,done?:string)=>{if(busy)return false;setBusy(true);try{await job();if(done)toast.success(done);await after();return true}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível concluir.');return false}finally{setBusy(false)}}};
}
export const yesterday=()=>{const d=new Date();return addDay(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,-1)};
/** O dia de caixa em curso: até às 10h ainda se está a fechar o anterior. */
export const cashDay=()=>new Date().getHours()<10?yesterday():addDay(yesterday(),1);
export const longDay=(d:string)=>{const s=new Date(d+'T12:00:00').toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'});return s[0].toUpperCase()+s.slice(1)};
export const when=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).replace('.','');
export const slipPhoto=(id:string,small=false)=>`/api/audit/slips/photo?id=${encodeURIComponent(id)}${small?'&small=1':''}`;
export const STATES:MoveState[]=['ok','confirm','waiting','missing'];

export function DayBar({day,onDay,children}:{day:string,onDay:(d:string)=>void,children?:ReactNode}){
 return <div className="ops-bar"><div className="ops-day"><button type="button" className="ops-nav" aria-label="Dia anterior" onClick={()=>onDay(addDay(day,-1))}><ChevronLeft size={18}/></button><label><span className="sr-only">Dia</span><Input type="date" value={day} onChange={e=>{if(/^20\d\d-/.test(e.target.value))onDay(e.target.value)}}/></label><button type="button" className="ops-nav" aria-label="Dia seguinte" onClick={()=>onDay(addDay(day,1))}><ChevronRight size={18}/></button><button type="button" className="ops-today" onClick={()=>onDay(yesterday())}><CalendarDays size={16}/> Ontem</button></div>{children}</div>;
}
/** Barra de proporções. A leitura não depende da cor: os valores estão sempre escritos ao lado. */
export function ProofBar({t,small}:{t:Totals,small?:boolean}){
 const sum=STATES.reduce((n,s)=>n+Math.abs(t[s]),0);
 return <span className={'aud-bar'+(small?' small':'')} aria-hidden="true">{sum>0&&STATES.filter(s=>t[s]!==0).map(s=><i key={s} className={'s-'+s} style={{flexGrow:Math.abs(t[s])/sum}}/>)}</span>;
}
export const Dot=({s}:{s:MoveState|'error'|'warn'|'info'})=><i className={'aud-dot s-'+s} aria-hidden="true"/>;
export function Empty({icon,title,children}:{icon?:ReactNode,title:string,children?:ReactNode}){return <div className="aud-empty">{icon}<strong>{title}</strong>{children&&<p>{children}</p>}</div>}
export const ErrorLine=({text,retry}:{text:string,retry:()=>void})=><p className="ops-error aud-error" role="alert"><CircleAlert size={16}/> {text} <button type="button" onClick={retry}>Tentar novamente</button></p>;

/** Janela grande da Auditoria: 80% × 80% no computador, ecrã inteiro no telemóvel. */
export function Sheet({title,desc,onClose,children,foot}:{title:string,desc:string,onClose:()=>void,children:ReactNode,foot?:ReactNode}){
 return <Dialog open onOpenChange={o=>{if(!o)onClose()}}><DialogContent className="aud-sheet" showCloseButton={false}><header><div><DialogTitle>{title}</DialogTitle><DialogDescription>{desc}</DialogDescription></div><button type="button" className="ops-x" aria-label="Fechar" onClick={onClose}><X size={20}/></button></header><div className="aud-sheet-body">{children}</div>{foot&&<footer>{foot}</footer>}</DialogContent></Dialog>;
}
export const Field=({label,children,hint}:{label:string,children:ReactNode,hint?:string})=><label className="aud-field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>;

type Draft={kind:Slip['kind'],day:string,terminal:string,time:string,value:string,resno:string,move:string};
/** Conferir um talão: a fotografia de um lado, o que foi lido do outro. Sem `slip`, regista-o à mão. */
export function SlipSheet({fileId,slip,pdf,hasPhoto=true,day,terminals,cards,readOnly,onClose,onSaved}:{fileId:string,slip:Slip|null,pdf:boolean,hasPhoto?:boolean,day:string,terminals:TerminalName[],/** Pagamentos com cartão do dia, para ligar à mão. */cards?:Move[],readOnly?:boolean,onClose:()=>void,onSaved:()=>unknown}){
 const [f,setF]=useState<Draft>({kind:slip?.kind||'purchase',day:slip?.day||day,terminal:slip?.terminal||'',time:slip?.time||'',value:slip?.cents!=null?(slip.cents/100).toFixed(2).replace('.',','):'',resno:slip?.resno||'',move:slip?.manual?slip.moves[0]||'':''}),[asking,setAsking]=useState(false);
 const {busy,act}=useAct(onSaved),set=(p:Partial<Draft>)=>setF(x=>({...x,...p})),cents=toCents(f.value),known=terminals.some(t=>t.id===f.terminal),ready=!!f.day&&/^\d{4,12}$/.test(f.terminal)&&cents!==null&&cents>=0;
 async function save(){if(!ready)return;if(await act(()=>send('/api/audit/slips','PUT',{id:slip?.id||'',fileId,kind:f.kind,day:f.day,terminal:f.terminal,time:f.time,cents,resno:f.kind==='purchase'?f.resno:'',moves:f.kind==='purchase'&&f.move?[f.move]:[]}),'Talão confirmado.'))onClose()}
 async function remove(){if(await act(()=>call(`/api/audit/slips?id=${encodeURIComponent(fileId)}`,{method:'DELETE'}),'Fotografia apagada.'))onClose()}
 return <Sheet title={slip?slip.status==='review'?'Confirmar talão':'Talão':'Registar talão à mão'} desc={slip?`Enviado por ${slip.sentBy}, ${when(slip.sentAt)}.`:'Escreve o que está no talão. A fotografia serve de prova.'} onClose={onClose} foot={readOnly?undefined:<>
   {asking?<span className="aud-ask">Apagar esta fotografia e tudo o que foi lido dela? <Button variant="outline" size="sm" onClick={()=>setAsking(false)}>Não</Button><Button size="sm" className="ops-danger" disabled={busy} onClick={remove}>Apagar</Button></span>:<Button variant="ghost" className="ops-del" onClick={()=>setAsking(true)}><Trash2/> Apagar</Button>}
   <Button className="primary-btn" disabled={busy||!ready} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Check/>} {slip?.status==='confirmed'?'Guardar':'Confirmar'}</Button></>}>
  <div className="aud-slip">
   <figure>{!hasPhoto?<Empty icon={<FileText/>} title="Fotografia apagada">O prazo de guarda terminou. Os dados lidos ficam.</Empty>:pdf?<Empty icon={<FileText/>} title="Talão em PDF"><a href={slipPhoto(fileId)} target="_blank" rel="noreferrer">Abrir o PDF <ExternalLink size={14}/></a></Empty>:<a href={slipPhoto(fileId)} target="_blank" rel="noreferrer" title="Abrir em grande"><img src={slipPhoto(fileId)} alt="Fotografia do talão"/></a>}</figure>
   <fieldset disabled={readOnly||busy}>
    {slip?.dupOf&&<p className="aud-tip warn">Este talão já tinha sido enviado noutra fotografia. Não conta duas vezes.</p>}
    <div className="aud-seg" role="group" aria-label="Tipo de talão">{([['purchase','Compra'],['closing','Fecho do terminal']] as const).map(([k,l])=><button type="button" key={k} aria-pressed={f.kind===k} onClick={()=>set({kind:k})}>{l}</button>)}</div>
    <Field label={f.kind==='purchase'?'Valor da compra':'Total das compras'} hint={f.kind==='closing'?'O valor bruto, antes da comissão. Se não houve compras, escreve 0.':undefined}><Input inputMode="decimal" className="aud-money" placeholder="0,00" value={f.value} onChange={e=>set({value:e.target.value})}/></Field>
    {f.kind==='purchase'&&<Field label="Número da reserva" hint="O que a receção escreveu à mão. Vários números separados por vírgulas."><Input inputMode="numeric" placeholder="190818" value={f.resno} onChange={e=>set({resno:e.target.value.replace(/[^\d,\s]/g,'')})}/></Field>}
    <div className="aud-two"><Field label="Dia da caixa"><Input type="date" value={f.day} onChange={e=>set({day:e.target.value})}/></Field><Field label="Hora"><Input type="time" value={f.time.slice(0,5)} onChange={e=>set({time:e.target.value})}/></Field></div>
    <Field label="Terminal" hint={f.terminal&&!known?'Este terminal ainda não está na Configuração.':undefined}><Input inputMode="numeric" list="aud-terminals" placeholder="Ident. TPA" value={f.terminal} onChange={e=>set({terminal:e.target.value.replace(/\D/g,'')})}/><datalist id="aud-terminals">{terminals.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</datalist>{known&&<em>{terminals.find(t=>t.id===f.terminal)!.name}</em>}</Field>
    {cards&&f.kind==='purchase'&&<Field label="Pagamento no PMS"><NativeSelect value={f.move} onChange={e=>set({move:e.target.value})}><NativeSelectOption value="">Encontrar sozinho</NativeSelectOption>{cards.map(m=><NativeSelectOption key={m.id} value={m.id}>{euro(m.cents)} · {m.resno||m.guest} · {m.cashbox}</NativeSelectOption>)}</NativeSelect></Field>}
   </fieldset>
  </div>
 </Sheet>;
}

/** Contar o dinheiro de uma caixa: por notas e moedas, ou só o total. Nunca mostra o valor esperado a quem conta. */
export function CountForm({day,boxes,box:fixed,mine,onSaved,submitLabel='Guardar contagem'}:{day:string,boxes:string[],box?:string,mine:{cashbox:string,cents:number,counts:Record<string,number>,note:string}[],onSaved:()=>unknown,submitLabel?:string}){
 const [box,setBox]=useState(fixed||''),[counts,setCounts]=useState<Record<string,string>>({}),[total,setTotal]=useState(''),[note,setNote]=useState(''),{busy,act}=useAct(onSaved);
 useEffect(()=>{const m=mine.find(x=>x.cashbox===box);setCounts(Object.fromEntries(Object.entries(m?.counts||{}).map(([k,v])=>[k,String(v)])));setTotal(m?(m.cents/100).toFixed(2).replace('.',','):'');setNote(m?.note||'')},[box,mine]);
 const used=COINS.filter(c=>Number(counts[c])>0),sum=used.reduce((n,c)=>n+c*Number(counts[c]),0),cents=used.length?sum:toCents(total);
 const coin=(c:number)=><label key={c}><span>{c>=100?`${c/100} €`:`${c} cênt.`}</span><Input inputMode="numeric" aria-label={`Quantidade de ${c>=100?`${c/100} euros`:`${c} cêntimos`}`} placeholder="0" value={counts[c]||''} onChange={e=>setCounts(x=>({...x,[c]:e.target.value.replace(/\D/g,'').slice(0,5)}))}/></label>;
 return <form className="aud-count" onSubmit={e=>{e.preventDefault();if(box&&cents!==null&&cents>=0)act(()=>send('/api/audit/cash','PUT',{day,cashbox:box,cents,counts:Object.fromEntries(used.map(c=>[c,Number(counts[c])])),note}),`Caixa ${box} contada: ${euro(cents)}.`)}}>
  <div className="aud-count-main">{!fixed&&<Field label="Caixa"><NativeSelect value={box} onChange={e=>setBox(e.target.value)}><NativeSelectOption value="">Escolhe a caixa</NativeSelectOption>{boxes.map(b=><NativeSelectOption key={b} value={b}>{b}</NativeSelectOption>)}</NativeSelect></Field>}
   <Field label="Total contado" hint={used.length?'Somado a partir das notas e moedas.':'Escreve o total, ou conta por notas e moedas.'}><Input inputMode="decimal" className="aud-money" placeholder="0,00" value={used.length?(sum/100).toFixed(2).replace('.',','):total} readOnly={used.length>0} onChange={e=>setTotal(e.target.value)}/></Field>
   <Field label="Nota (opcional)"><Textarea rows={2} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></Field>
   <Button type="submit" className="primary-btn" disabled={busy||!box||cents===null||cents<0}>{busy?<LoaderCircle className="spin"/>:<Check/>} {submitLabel}</Button></div>
  <div className="aud-coins"><div><h4>Notas</h4>{COINS.filter(c=>c>=500).map(coin)}</div><div><h4>Moedas</h4>{COINS.filter(c=>c<500).map(coin)}</div></div>
 </form>;
}

export type Filter={group:Group|'',state:MoveState|'',cashbox:string,user:string,q:string};
export const NO_FILTER:Filter={group:'',state:'',cashbox:'',user:'',q:''};
/** O dia escolhido mantém-se ao mudar de separador; `filter` é com que filtros abrem os Diários quando se chega lá pelo Resumo. */
export const nav={day:'',filter:NO_FILTER};
export const WAIT:Record<string,string>={wait_booking:'Reservas Booking por faturar',wait_agency:'Reservas de agências por faturar',wait_guest:'Reservas diretas por faturar'};

/** Lista de diferenças. Justificar pede sempre uma nota; a diferença fica registada com quem a justificou. */
export function IssueList({list,can,reload,onDay,first=40}:{list:Issue[],/** Quantas se veem antes de pedir mais. */first?:number,can:boolean,reload:()=>Promise<unknown>,onDay?:(d:string)=>void}){
 const [edit,setEdit]=useState(''),[note,setNote]=useState(''),[all,setAll]=useState(false),{busy,act}=useAct(reload),shown=all?list:list.slice(0,first);
 const save=async(key:string,text:string)=>{if(await act(()=>send('/api/audit/checks','POST',{kind:'note',key,note:text}),text?'Diferença justificada.':'Justificação retirada.'))setEdit('')};
 return <><ul className="aud-issues">{shown.map(i=><li key={i.key} className={i.note?'done':''}><Dot s={i.note?'ok':i.level}/><div className="aud-issue"><strong>{i.title}</strong>{i.detail&&<p>{i.detail}</p>}{(onDay||i.cashbox||i.user)&&<div className="aud-meta">{onDay&&<button type="button" onClick={()=>onDay(i.day)}>{dayPt(i.day)}</button>}{i.cashbox&&<span>Caixa {i.cashbox}</span>}{i.user&&<span>{i.user}</span>}</div>}
   {i.note&&<p className="aud-note"><b>{i.noteBy}:</b> {i.note}{can&&<button type="button" disabled={busy} onClick={()=>save(i.key,'')}>Retirar</button>}</p>}
   {edit===i.key&&<form onSubmit={e=>{e.preventDefault();save(i.key,note.trim())}}><Textarea autoFocus rows={2} maxLength={500} placeholder="O que aconteceu e porque está certo assim" value={note} onChange={e=>setNote(e.target.value)}/><div><Button type="button" variant="outline" size="sm" onClick={()=>setEdit('')}>Cancelar</Button><Button size="sm" className="primary-btn" disabled={busy||note.trim().length<4}>Guardar</Button></div></form>}</div>
   {can&&!i.note&&edit!==i.key&&<button type="button" className="aud-link" onClick={()=>{setEdit(i.key);setNote('')}}>Justificar</button>}</li>)}</ul>
  {list.length>shown.length&&<button type="button" className="aud-link aud-all" onClick={()=>setAll(true)}>Mostrar as {list.length}</button>}</>;
}

export const bankValue=(p:Payout)=>p.net||p.gross;
/** A reserva está no relatório da Booking: falta só alguém ver o dinheiro no banco. */
export const Match=({text='Match com a Booking'}:{text?:string})=><span className="aud-match"><Check size={13} aria-hidden="true"/> {text}</span>;

function PayoutRow({p,can,busy,flip}:{p:Payout,can:boolean,busy:boolean,flip:(p:Payout,on:boolean)=>void}){
 const [open,setOpen]=useState(false),{data,error,reload}=useAudit<{items:PayoutItem[]}>(open?`/api/audit/payout?id=${encodeURIComponent(p.id)}`:null);
 return <li className={p.matched&&!p.confirmedBy?'hit':''}><div className="aud-pay"><div className="aud-pay-v"><strong>{euro(bankValue(p))}</strong><small>pago a {dayPt(p.paidOn)}</small></div>
   <div className="aud-pay-i"><strong>{p.house||'Alojamento por identificar'}</strong>{p.confirmedBy?<small>Visto no banco por {p.confirmedBy}</small>:p.matched>0?<span><Match text={`Match: ${p.matched} de ${plural(p.lines,'reserva','reservas')}`}/> <em>A aguardar o banco</em></span>:<small>{plural(p.lines,'reserva','reservas')}, ainda nenhuma no PMS importado</small>}</div>
   <div className="aud-pay-b"><button type="button" className="aud-link" aria-expanded={open} onClick={()=>setOpen(!open)}><ChevronDown size={16} className={open?'up':''}/> {open?'Esconder':'Ver reservas'}</button>{can&&(p.confirmedBy?<Button variant="outline" size="sm" disabled={busy} onClick={()=>flip(p,false)}>Retirar visto</Button>:<Button variant="outline" size="sm" disabled={busy} onClick={()=>flip(p,true)}><Landmark/> Está no banco</Button>)}</div></div>
  {open&&(error?<ErrorLine text={error} retry={reload}/>:!data?<p className="aud-none">A carregar…</p>:<ul className="aud-pay-l">{data.items.map((i,k)=><li key={i.ref+k}><div><strong>{i.guest||'Sem nome'}</strong><small>Booking {i.ref}{i.resno&&` · reserva ${i.resno}`}{i.checkout&&` · saída a ${dayPt(i.checkout)}`}</small></div><b>{euro(i.cents)}</b><span>{i.pms===null?<small>Ainda sem pagamento no PMS</small>:i.pms===i.total?<Match text="Valor igual no PMS"/>:<small className="bad">No PMS: {euro(i.pms)}</small>}</span></li>)}</ul>)}</li>;
}
/** O que procurar no banco: uma linha por transferência da Booking, e não por reserva. */
export function BankList({list,can,reload,first=8}:{list:Payout[],can:boolean,reload:()=>Promise<unknown>,first?:number}){
 const [all,setAll]=useState(false),{busy,act}=useAct(reload),todo=list.filter(p=>!p.confirmedBy).sort((a,b)=>+!!b.matched-+!!a.matched||(a.paidOn<b.paidOn?1:-1)),seen=list.filter(p=>p.confirmedBy),shown=all?todo:todo.slice(0,first);
 const flip=(p:Payout,on:boolean)=>{act(()=>send('/api/audit/checks','POST',{kind:'payout',id:p.id,on}),on?'Pagamento visto no banco.':'Visto retirado.')};
 return <>{todo.length>0&&<><p className="aud-none">Procura no banco cada um destes valores, na data indicada ou nos dias a seguir. A Booking junta várias reservas numa só transferência.</p><ul className="aud-pays">{shown.map(p=><PayoutRow key={p.id} p={p} can={can} busy={busy} flip={flip}/>)}</ul></>}
  {todo.length>shown.length&&<button type="button" className="aud-link aud-all" onClick={()=>setAll(true)}>Mostrar os {todo.length}</button>}
  {seen.length>0&&<details className="aud-more"><summary><ChevronDown size={17}/> Já vistos no banco <small>{seen.length}</small></summary><ul className="aud-pays">{seen.map(p=><PayoutRow key={p.id} p={p} can={can} busy={busy} flip={flip}/>)}</ul></details>}</>;
}
