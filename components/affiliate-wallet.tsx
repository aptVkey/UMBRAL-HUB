"use client";
/**
 * Wallet dos afiliados: saldo, movimentos e pedidos de troca (ficha do afiliado), e o catálogo de prémios
 * e a fila de pedidos de todos os afiliados (tab Afiliados). Os blocos de apresentação são partilhados com o link público.
 */
import {useEffect,useState} from 'react';
import {Wallet as WalletIcon,Clock,Hourglass,Gift,Plus,PencilLine,Trash2,LoaderCircle,Check,X,PackageCheck,Ban,Palmtree,Ticket,Package,ChevronRight,ArrowDownLeft,ArrowUpRight,SlidersHorizontal} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '@/components/ui/dialog';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from '@/components/ui/alert-dialog';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription,EmptyMedia} from '@/components/ui/empty';
import {Skeleton} from '@/components/ui/skeleton';
import {toast} from 'sonner';
import {euro,dateLabel,integer,parseEuroToCents} from '@/lib/collab';
import {newId} from '@/lib/property';
import {REWARD_CATEGORIES,REDEMPTION_STATUS,TRANSITIONS,ACTION_LABEL,categoryLabel,type Reward,type Redemption,type RedemptionStatus,type Wallet,type WalletBalance,type RewardCategory} from '@/lib/wallet';

const CAT_ICON:Record<string,typeof Gift>={ferias:Palmtree,voucher:Ticket,produto:Package};
export const CategoryIcon=({id,size=18}:{id:string,size?:number})=>{const I=CAT_ICON[id]||Gift;return <I size={size}/>};
export const StatusPill=({status}:{status:RedemptionStatus})=><span className={`wallet-status ${status}`} title={REDEMPTION_STATUS[status].hint}>{REDEMPTION_STATUS[status].label}</span>;
const when=(iso:string)=>dateLabel(iso.slice(0,10));

/** Os quatro números da wallet. */
export function WalletBalanceCards({balance}:{balance:WalletBalance}){
 return <div className="wallet-balance">
  <div className="wallet-balance-main"><span><WalletIcon size={16}/> Saldo disponível</span><strong>{euro(balance.availableCents,2)}</strong><small>Pode ser trocado por prémios</small></div>
  <div><span><Hourglass size={15}/> A aguardar check-in</span><strong>{euro(balance.pendingCents,2)}</strong><small>{balance.nextCheckin?`Próximo crédito a ${dateLabel(balance.nextCheckin)}`:'Sem créditos pendentes'}</small></div>
  <div><span><Clock size={15}/> Em pedidos pendentes</span><strong>{euro(balance.reservedCents,2)}</strong><small>Reservado até a equipa decidir</small></div>
  <div><span><Gift size={15}/> Já trocado</span><strong>{euro(balance.spentCents,2)}</strong><small>Pedidos aprovados e entregues</small></div>
 </div>;
}

type Move={key:string,date:string,kind:'credit'|'adjust'|'redeem',title:string,detail:string,amountCents:number,state:React.ReactNode,muted?:boolean};
function moves(w:Wallet):Move[]{
 const out:Move[]=[];
 for(const c of w.credits)if(c.creditCents>0)out.push({key:'c'+c.resultId,date:c.checkin,kind:'credit',title:`Crédito de ${integer(c.bookings)} ${c.bookings===1?'reserva':'reservas'}`,detail:`Reserva a ${dateLabel(c.date)} · check-in a ${dateLabel(c.checkin)} · ${euro(c.revenueCents,2)} com ${c.discountPct?.toLocaleString('pt-PT')}% de desconto`,amountCents:c.creditCents,state:c.available?<span className="wallet-status entregue">Disponível</span>:<span className="wallet-status pendente">Disponível a {dateLabel(c.checkin)}</span>});
 for(const a of w.adjustments)out.push({key:'a'+a.id,date:a.createdAt.slice(0,10),kind:'adjust',title:a.amountCents>0?'Bónus':'Correção',detail:a.reason,amountCents:a.amountCents,state:<span className="wallet-status aprovado">Ajuste</span>});
 for(const r of w.redemptions){const back=r.status==='recusado'||r.status==='cancelado';out.push({key:'r'+r.id,date:r.createdAt.slice(0,10),kind:'redeem',title:r.rewardName,detail:[categoryLabel(r.category),r.teamNote&&`Nota da equipa: ${r.teamNote}`].filter(Boolean).join(' · '),amountCents:-r.costCents,state:<StatusPill status={r.status}/>,muted:back})}
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
/** Histórico de movimentos da wallet. */
export function WalletMoves({wallet,empty}:{wallet:Wallet,empty:string}){
 const list=moves(wallet);
 if(!list.length)return <p className="wallet-empty-line">{empty}</p>;
 return <ul className="wallet-moves">{list.map(m=><li key={m.key} className={m.muted?'is-muted':''}>
  <span className={`wallet-move-icon ${m.kind}`}>{m.kind==='redeem'?<ArrowUpRight size={15}/>:m.kind==='adjust'?<SlidersHorizontal size={15}/>:<ArrowDownLeft size={15}/>}</span>
  <div><strong>{m.title}</strong><small>{dateLabel(m.date)}{m.detail&&` · ${m.detail}`}</small></div>
  <div className="wallet-move-end"><b className={m.amountCents<0?'neg':'pos'}>{m.amountCents>0?'+':m.amountCents<0?'−':''}{euro(Math.abs(m.amountCents),2)}</b>{m.state}</div>
 </li>)}</ul>;
}

/* ------------------------------------------------------------------ Ficha do afiliado → separador Wallet */
export function WalletPanel({ownerId,discount}:{ownerId:string,discount:string}){
 const [wallet,setWallet]=useState<Wallet|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState('');
 const [decide,setDecide]=useState<{r:Redemption,to:RedemptionStatus}|null>(null),[teamNote,setTeamNote]=useState('');
 const [adj,setAdj]=useState({sign:'+',amount:'',reason:''}),[adjError,setAdjError]=useState('');
 async function load(){setError('');try{const r=await fetch(`/api/collaborators/wallet?ownerId=${ownerId}`,{cache:'no-store'});const d:any=await r.json();if(!r.ok)throw Error(d.error);setWallet(d.wallet)}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar a wallet.')}}
 useEffect(()=>{setWallet(null);load()},[ownerId]);// eslint-disable-line react-hooks/exhaustive-deps
 async function post(body:object,ok:string){const r=await fetch('/api/collaborators/wallet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d:any=await r.json();if(!r.ok)throw Error(d.error);toast.success(ok);await load()}
 async function runDecide(){if(!decide)return;setBusy(decide.r.id);try{await post({action:'decide',id:decide.r.id,to:decide.to,teamNote},`Pedido ${REDEMPTION_STATUS[decide.to].label.toLowerCase()}.`);setDecide(null)}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível atualizar o pedido.')}finally{setBusy('')}}
 async function runAdjust(){setAdjError('');const cents=parseEuroToCents(adj.amount);if(!cents||Number.isNaN(cents)){setAdjError('Indica o valor em euros, com até duas casas decimais.');return}if(adj.reason.trim().length<3){setAdjError('Indica o motivo do ajuste.');return}
  setBusy('adjust');try{await post({action:'adjust',ownerId,amountCents:adj.sign==='-'?-cents:cents,reason:adj.reason},'Ajuste lançado.');setAdj({sign:'+',amount:'',reason:''})}catch(e){setAdjError(e instanceof Error?e.message:'Não foi possível lançar o ajuste.')}finally{setBusy('')}}
 if(error)return <div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>;
 if(!wallet)return <div className="loading-list" aria-label="A carregar a wallet"><Skeleton className="h-24"/><Skeleton className="h-48"/></div>;
 const open=wallet.redemptions.filter(r=>r.status==='pendente'||r.status==='aprovado');
 return <div className="wallet-panel">
  <WalletBalanceCards balance={wallet.balance}/>
  {!discount&&<div className="info-strip">Este afiliado ainda não tem percentagem de desconto, por isso os novos resultados não geram crédito.</div>}
  <div className="corporate-subsection"><h3 className="sub-title">Pedidos de troca por tratar ({open.length})</h3>
   {open.length?<div className="wallet-requests">{open.map(r=><div key={r.id} className="wallet-request">
    <span className="wallet-reward-icon"><CategoryIcon id={r.category}/></span>
    <div className="wallet-request-info"><strong>{r.rewardName}</strong><small>{euro(r.costCents,2)} · pedido a {when(r.createdAt)} · <StatusPill status={r.status}/></small>{r.affiliateNote&&<p>“{r.affiliateNote}”</p>}</div>
    <div className="wallet-request-actions">{TRANSITIONS[r.status].map(to=><Button key={to} size="sm" variant={to==='aprovado'||to==='entregue'?'default':'outline'} disabled={!!busy} onClick={()=>{setTeamNote('');setDecide({r,to})}}>{busy===r.id?<LoaderCircle className="spin"/>:to==='aprovado'?<Check/>:to==='entregue'?<PackageCheck/>:to==='recusado'?<X/>:<Ban/>} {ACTION_LABEL[to]}</Button>)}</div>
   </div>)}</div>:<p className="wallet-empty-line">Não há pedidos à espera. Quando o afiliado pedir um prémio no seu link, o pedido aparece aqui.</p>}
  </div>
  <div className="corporate-subsection"><h3 className="sub-title">Ajuste manual</h3><p className="muted wallet-help">Para bónus ou correções (por exemplo, uma reserva cancelada depois do check-in). O motivo fica visível para o afiliado.</p>
   <div className="wallet-adjust"><div className="wallet-sign" role="group" aria-label="Tipo de ajuste">{(['+','-'] as const).map(s=><button type="button" key={s} className={adj.sign===s?'is-active':''} aria-pressed={adj.sign===s} onClick={()=>setAdj(a=>({...a,sign:s}))}>{s==='+'?'Adicionar':'Retirar'}</button>)}</div>
    <Input aria-label="Valor (€)" inputMode="decimal" placeholder="0,00 €" value={adj.amount} onChange={e=>setAdj(a=>({...a,amount:e.target.value}))}/>
    <Input aria-label="Motivo" maxLength={300} placeholder="Motivo (ex.: reserva cancelada)" value={adj.reason} onChange={e=>setAdj(a=>({...a,reason:e.target.value}))}/>
    <Button onClick={runAdjust} disabled={busy==='adjust'}>{busy==='adjust'?<LoaderCircle className="spin"/>:<Plus/>} Lançar ajuste</Button></div>
   {adjError&&<div className="error-banner" role="alert">{adjError}</div>}
  </div>
  <div className="corporate-subsection"><h3 className="sub-title">Movimentos</h3><WalletMoves wallet={wallet} empty="Ainda não há movimentos. Cada resultado registado gera um crédito igual ao desconto dado aos clientes."/></div>
  <AlertDialog open={!!decide} onOpenChange={o=>!o&&setDecide(null)}><AlertDialogContent>
   <AlertDialogHeader><AlertDialogTitle>{decide&&`${ACTION_LABEL[decide.to]} “${decide.r.rewardName}”?`}</AlertDialogTitle><AlertDialogDescription>{decide?.to==='aprovado'?`O valor de ${euro(decide.r.costCents,2)} sai do saldo do afiliado. Depois combina a entrega e marca o pedido como entregue.`:decide?.to==='entregue'?'O pedido fica concluído.':`O valor de ${decide?euro(decide.r.costCents,2):''} volta ao saldo disponível do afiliado.`}</AlertDialogDescription></AlertDialogHeader>
   <Textarea className="wallet-note-input" maxLength={500} placeholder="Nota para o afiliado (opcional)" value={teamNote} onChange={e=>setTeamNote(e.target.value)}/>
   <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction className={decide?.to==='recusado'||decide?.to==='cancelado'?'confirm-action':''} onClick={e=>{e.preventDefault();runDecide()}}>{decide&&ACTION_LABEL[decide.to]}</AlertDialogAction></AlertDialogFooter>
  </AlertDialogContent></AlertDialog>
 </div>;
}

/* ------------------------------------------------------------------ Tab Afiliados → pedidos e catálogo */
type RewardForm={id:string,name:string,category:RewardCategory,cost:string,description:string,active:boolean,isNew:boolean};
const blankReward=():RewardForm=>({id:newId(),name:'',category:'ferias',cost:'',description:'',active:true,isNew:true});
export function AffiliateRewardsAdmin({onOpenAffiliate}:{onOpenAffiliate:(ownerId:string)=>void}){
 const [rewards,setRewards]=useState<Reward[]|null>(null),[open,setOpen]=useState<Redemption[]>([]),[error,setError]=useState('');
 const [form,setForm]=useState<RewardForm|null>(null),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false),[removing,setRemoving]=useState<Reward|null>(null);
 async function load(){setError('');try{const [a,b]=await Promise.all([fetch('/api/collaborators/rewards',{cache:'no-store'}),fetch('/api/collaborators/wallet',{cache:'no-store'})]);const [x,y]:any[]=await Promise.all([a.json(),b.json()]);if(!a.ok)throw Error(x.error);if(!b.ok)throw Error(y.error);setRewards(x.rewards);setOpen(y.open)}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar o catálogo.')}}
 useEffect(()=>{load()},[]);
 async function save(){if(!form)return;setFormError('');const cents=parseEuroToCents(form.cost);if(Number.isNaN(cents)||cents<100){setFormError('Indica o custo em euros (mínimo 1 €).');return}
  setBusy(true);try{const r=await fetch('/api/collaborators/rewards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:form.id,name:form.name,category:form.category,costCents:cents,description:form.description,active:form.active})});const d:any=await r.json();if(!r.ok)throw Error(d.error);toast.success(form.isNew?'Prémio adicionado ao catálogo.':'Prémio atualizado.');setForm(null);load()}catch(e){setFormError(e instanceof Error?e.message:'Não foi possível guardar o prémio.')}finally{setBusy(false)}}
 async function remove(){if(!removing)return;const id=removing.id;setRemoving(null);try{const r=await fetch(`/api/collaborators/rewards?id=${id}`,{method:'DELETE'});const d:any=await r.json();if(!r.ok)throw Error(d.error);toast.success('Prémio eliminado.');load()}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível eliminar o prémio.')}}
 const edit=(r:Reward)=>{setFormError('');setForm({id:r.id,name:r.name,category:r.category,cost:(r.costCents/100).toFixed(2).replace('.',','),description:r.description,active:r.active,isNew:false})};
 const pending=open.filter(r=>r.status==='pendente').length;
 return <>
  <section className="panel wallet-admin"><div className="panel-heading"><h2>Pedidos de troca {pending>0&&<span className="wallet-badge">{pending} por aprovar</span>}</h2><span className="muted">Pedidos feitos pelos afiliados no seu link</span></div>
   {error?<div className="wallet-admin-body"><div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div></div>
   :!rewards?<div className="loading-list"><Skeleton className="h-16"/></div>
   :open.length?<div className="corporate-rows">{open.map(r=><button key={r.id} className="corporate-row wallet-queue-row" onClick={()=>onOpenAffiliate(r.ownerId)}><span className="wallet-reward-icon"><CategoryIcon id={r.category}/></span><span className="corporate-row-identity"><strong>{r.rewardName}</strong><span>{r.ownerName} · pedido a {when(r.createdAt)}</span>{r.affiliateNote&&<small>“{r.affiliateNote}”</small>}</span><span className="corporate-row-benefit"><strong>{euro(r.costCents,2)}</strong></span><StatusPill status={r.status}/><ChevronRight size={18}/></button>)}</div>
   :<p className="wallet-empty-line wallet-admin-body">Não há pedidos por tratar.</p>}
  </section>
  <section className="panel wallet-admin"><div className="panel-heading"><h2>Catálogo de prémios</h2><Button size="sm" onClick={()=>{setFormError('');setForm(blankReward())}}><Plus/> Novo prémio</Button></div>
   <div className="wallet-admin-body"><p className="muted wallet-help">Cada afiliado ganha em crédito o mesmo valor de desconto que os clientes recebem com o seu código. O crédito fica disponível no dia do check-in e pode ser trocado por estes prémios.</p>
   {!rewards?<Skeleton className="h-24"/>:rewards.length?<div className="wallet-catalog">{rewards.map(r=><div key={r.id} className={`wallet-reward${r.active?'':' is-off'}`}>
    <div className="wallet-reward-top"><span className="wallet-reward-icon"><CategoryIcon id={r.category}/></span><span className="wallet-reward-cat">{categoryLabel(r.category)}</span>{!r.active&&<span className="wallet-status cancelado">Oculto</span>}</div>
    <strong>{r.name}</strong>{r.description&&<p>{r.description}</p>}
    <div className="wallet-reward-bottom"><b>{euro(r.costCents,2)}</b><span><Button variant="ghost" size="icon" aria-label={`Editar ${r.name}`} onClick={()=>edit(r)}><PencilLine/></Button><Button variant="ghost" size="icon" aria-label={`Eliminar ${r.name}`} onClick={()=>setRemoving(r)}><Trash2/></Button></span></div>
   </div>)}</div>
   :<Empty className="small-empty"><EmptyHeader><EmptyMedia variant="icon"><Gift/></EmptyMedia><EmptyTitle>Ainda não há prémios</EmptyTitle><EmptyDescription>Adiciona semanas de férias, vouchers ou produtos. Os afiliados veem o catálogo no seu link e pedem a troca com o saldo da wallet.</EmptyDescription></EmptyHeader><Button onClick={()=>setForm(blankReward())}><Plus/> Adicionar prémio</Button></Empty>}
  </div></section>
  <Dialog open={!!form} onOpenChange={o=>!o&&!busy&&setForm(null)}><DialogContent className="wallet-dialog">
   <DialogHeader><DialogTitle>{form?.isNew?'Novo prémio':'Editar prémio'}</DialogTitle><DialogDescription>O custo é o valor em euros que sai da wallet do afiliado.</DialogDescription></DialogHeader>
   {form&&<div className="form-grid wallet-form">
    <div className="field wide"><label htmlFor="rw-name">Nome</label><Input id="rw-name" maxLength={120} value={form.name} placeholder="Ex.: Semana no Algarve para 4 pessoas" onChange={e=>setForm({...form,name:e.target.value})}/></div>
    <div className="field"><label htmlFor="rw-cat">Tipo</label><select id="rw-cat" className="native-select" value={form.category} onChange={e=>setForm({...form,category:e.target.value as RewardCategory})}>{REWARD_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
    <div className="field"><label htmlFor="rw-cost">Custo (€)</label><Input id="rw-cost" inputMode="decimal" value={form.cost} placeholder="0,00" onChange={e=>setForm({...form,cost:e.target.value})}/></div>
    <div className="field wide"><label htmlFor="rw-desc">Descrição (opcional)</label><Textarea id="rw-desc" maxLength={600} value={form.description} placeholder="Condições, datas, modelo do produto…" onChange={e=>setForm({...form,description:e.target.value})}/></div>
    <label className="check-line wallet-visible"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Visível no catálogo dos afiliados</label>
   </div>}
   {formError&&<div className="error-banner" role="alert">{formError}</div>}
   <DialogFooter><Button variant="outline" disabled={busy} onClick={()=>setForm(null)}>Cancelar</Button><Button className="primary-btn" disabled={busy} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Check/>} Guardar prémio</Button></DialogFooter>
  </DialogContent></Dialog>
  <AlertDialog open={!!removing} onOpenChange={o=>!o&&setRemoving(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Eliminar “{removing?.name}”?</AlertDialogTitle><AlertDialogDescription>O prémio sai do catálogo. Os pedidos já feitos mantêm-se. Para o esconder só temporariamente, edita-o e desmarca “Visível”.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="confirm-action" onClick={remove}>Eliminar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </>;
}
