"use client";
import {useCallback,useEffect,useState} from 'react';
import {LoaderCircle,Percent,Tag,LinkIcon,Gift,Wallet as WalletIcon,Check} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Textarea} from '@/components/ui/textarea';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from '@/components/ui/alert-dialog';
import {toast} from 'sonner';
import ResultsDashboard from '@/components/results-dashboard';
import {WalletBalanceCards,WalletMoves,CategoryIcon} from '@/components/affiliate-wallet';
import {percentLabel,euro,type ResultRow} from '@/lib/collab';
import {REWARD_CATEGORIES,MAX_PENDING,points,type Reward,type Wallet} from '@/lib/wallet';
type Report={affiliate:{name:string,promoCode:string,discount:string,status:string},results:ResultRow[],wallet:Wallet,rewards:Reward[]};
export default function AffiliateReport({token}:{token:string}){
 const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [pick,setPick]=useState<Reward|null>(null),[note,setNote]=useState(''),[sending,setSending]=useState(false),[cat,setCat]=useState<string>('all');
 const load=useCallback(async(quiet=false)=>{if(!quiet)setLoading(true);setError('');try{const r=await fetch(`/api/afiliado?token=${encodeURIComponent(token)}`,{cache:'no-store'});const data:any=await r.json();if(!r.ok)throw Error(data.error);setReport(data)}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar os resultados.')}finally{setLoading(false)}},[token]);
 useEffect(()=>{load()},[load]);
 async function redeem(){if(!pick)return;setSending(true);try{const r=await fetch('/api/afiliado/redeem',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,rewardId:pick.id,note})});const d:any=await r.json();if(!r.ok)throw Error(d.error);toast.success('Pedido enviado. A equipa Umbral vai analisá-lo e entrar em contacto contigo.');setPick(null);setNote('');load(true)}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível enviar o pedido.')}finally{setSending(false)}}
 const w=report?.wallet,available=w?.balance.availableCents??0,pendingCount=w?.redemptions.filter(r=>r.status==='pendente').length??0;
 const cats=REWARD_CATEGORIES.filter(c=>report?.rewards.some(r=>r.category===c.id)),shown=(report?.rewards||[]).filter(r=>cat==='all'||r.category===cat);
 return <div className="public-report">
  <header className="public-masthead"><img className="brand-logo" src="/umbral-logo-white.png" alt="Umbral" width="640" height="125"/></header>
  <main className="public-page">
   {loading?<div className="loading-list" aria-label="A carregar resultados"><Skeleton className="h-24"/><Skeleton className="h-64"/></div>
   :error||!report?<div className="panel public-error"><LinkIcon size={26}/><h1>Link indisponível</h1><p>{error}</p><Button variant="outline" onClick={()=>load()}>{loading?<LoaderCircle className="spin"/>:null} Tentar novamente</Button></div>
   :<>
    <div className="page-heading"><div><div className="eyebrow">PROGRAMA DE AFILIADOS UMBRAL</div><h1>{report.affiliate.name}</h1><p>Acompanha os resultados do teu código promocional e troca os teus pontos por prémios.</p></div></div>
    <div className="affiliate-code-strip"><div><span><Tag size={14}/> Código promocional</span><strong>{report.affiliate.promoCode||'Por definir'}</strong></div><div><span><Percent size={14}/> Desconto para o cliente</span><strong>{percentLabel(report.affiliate.discount)}</strong></div></div>
    {w&&<section className="panel form-panel wallet-public"><div className="section-heading"><div><h2><WalletIcon size={19}/> Os teus pontos</h2><p>{report.affiliate.discount?`Por cada 1 € de desconto que os teus clientes recebem com o código, ganhas 1 ponto. Numa reserva de 100 €, o cliente recebe ${euro(Number(report.affiliate.discount)*100,2)} de desconto (${percentLabel(report.affiliate.discount)}) e tu ganhas ${points(Number(report.affiliate.discount)*100)}.`:'Por cada 1 € de desconto que os teus clientes recebem com o código, ganhas 1 ponto.'} Os pontos ficam disponíveis no dia do check-in e podem ser trocados por prémios.</p></div></div>
     <WalletBalanceCards balance={w.balance}/>
     <div className="corporate-subsection"><div className="wallet-catalog-head"><h3 className="sub-title"><Gift size={17}/> Troca os teus pontos</h3>{cats.length>1&&<div className="ecom-seg" role="group" aria-label="Tipo de prémio"><button type="button" className={cat==='all'?'is-active':''} aria-pressed={cat==='all'} onClick={()=>setCat('all')}>Todos</button>{cats.map(c=><button type="button" key={c.id} className={cat===c.id?'is-active':''} aria-pressed={cat===c.id} onClick={()=>setCat(c.id)}>{c.label}</button>)}</div>}</div>
      {shown.length?<div className="wallet-catalog">{shown.map(r=>{const missing=r.costCents-available;return <div key={r.id} className="wallet-reward">
       <div className="wallet-reward-top"><span className="wallet-reward-icon"><CategoryIcon id={r.category}/></span><span className="wallet-reward-cat">{REWARD_CATEGORIES.find(c=>c.id===r.category)?.label}</span></div>
       <strong>{r.name}</strong>{r.description&&<p>{r.description}</p>}
       <div className="wallet-reward-bottom"><b>{points(r.costCents)}</b>{missing>0?<span className="wallet-missing">Faltam {points(missing)}</span>:<Button size="sm" disabled={pendingCount>=MAX_PENDING} onClick={()=>{setNote('');setPick(r)}}>Pedir troca</Button>}</div>
       {missing>0&&<div className="wallet-progress" aria-hidden><span style={{width:`${Math.max(2,Math.min(100,available/r.costCents*100))}%`}}/></div>}
      </div>})}</div>:<p className="wallet-empty-line">O catálogo de prémios vai estar disponível em breve.</p>}
      {pendingCount>=MAX_PENDING&&<p className="wallet-empty-line">Tens {MAX_PENDING} pedidos à espera de resposta. Aguarda a decisão da equipa antes de pedir outro prémio.</p>}
     </div>
     <div className="corporate-subsection"><h3 className="sub-title">Movimentos e pedidos</h3><WalletMoves wallet={w} empty="Ainda não há movimentos. Assim que existirem reservas com o teu código, os pontos aparecem aqui."/></div>
    </section>}
    <section className="panel form-panel"><div className="section-heading"><div><h2>Os teus resultados</h2><p>Dados atualizados pela equipa Umbral.</p></div></div>
     <ResultsDashboard rows={report.results} discount={report.affiliate.discount} emptyText="Assim que existirem reservas com o teu código, os resultados aparecem aqui."/></section>
    <p className="form-footnote">Este link é pessoal e mostra apenas os resultados e a wallet do teu código. Não o partilhes com terceiros.</p>
    <AlertDialog open={!!pick} onOpenChange={o=>!o&&!sending&&setPick(null)}><AlertDialogContent>
     <AlertDialogHeader><AlertDialogTitle>Trocar {pick?points(pick.costCents):''} por “{pick?.name}”?</AlertDialogTitle><AlertDialogDescription>Os pontos ficam reservados até a equipa Umbral aprovar o pedido. Se for recusado, voltam aos teus pontos disponíveis.</AlertDialogDescription></AlertDialogHeader>
     <Textarea className="wallet-note-input" maxLength={500} placeholder={pick?.category==='ferias'?'Datas preferidas, número de pessoas… (opcional)':'Mensagem para a equipa (opcional)'} value={note} onChange={e=>setNote(e.target.value)}/>
     <AlertDialogFooter><AlertDialogCancel disabled={sending}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={sending} onClick={e=>{e.preventDefault();redeem()}}>{sending?<LoaderCircle className="spin"/>:<Check/>} Confirmar pedido</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
   </>}
  </main></div>
}
