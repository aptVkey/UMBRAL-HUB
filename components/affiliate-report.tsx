"use client";
/**
 * Página pública do afiliado (link pessoal): pontos, prémios, histórico e resultados do código.
 * Visual alinhado com o byumbral.com: cabeçalho coral, títulos Montserrat em maiúsculas, pílulas e cartões brancos.
 */
import {useCallback,useEffect,useState} from 'react';
import {LoaderCircle,LinkIcon,Gift,Check,Copy,Share2,BadgePercent,CalendarCheck2,Sparkles,Hourglass,Clock,PackageCheck,History,BarChart3} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Textarea} from '@/components/ui/textarea';
import {Toaster} from '@/components/ui/sonner';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from '@/components/ui/alert-dialog';
import {toast} from 'sonner';
import ResultsDashboard from '@/components/results-dashboard';
import {WalletMoves,CategoryIcon,StatusPill} from '@/components/affiliate-wallet';
import {percentLabel,euro,dateLabel,type ResultRow} from '@/lib/collab';
import {REWARD_CATEGORIES,MAX_PENDING,points,pointsNumber,categoryLabel,groupRewards,type Reward,type RewardGroup,type Wallet} from '@/lib/wallet';
type Report={affiliate:{name:string,promoCode:string,discount:string,status:string},results:ResultRow[],wallet:Wallet,rewards:Reward[]};
type View='premios'|'historico'|'resultados';
const VIEWS:{id:View,label:string,icon:typeof Gift}[]=[{id:'premios',label:'Prémios',icon:Gift},{id:'historico',label:'Histórico',icon:History},{id:'resultados',label:'Resultados',icon:BarChart3}];
const firstName=(n:string)=>n.trim().split(/\s+/)[0]||n;

/** Quanto falta para um prémio: o que já tem conta como progresso; os pontos à espera do check-in aparecem a seguir, mais claros. */
function RewardGoal({cost,available,pending}:{cost:number,available:number,pending:number}){
 const have=Math.max(0,available),missing=cost-available,after=missing-pending,share=have/cost*100,coming=Math.min(100-share,Math.max(0,pending)/cost*100);
 const pct=share>0&&share<1?'<1%':`${Math.floor(share)}%`;
 return <div className="aff-goal"><div className="aff-goal-top"><div className="aff-price"><b>{pointsNumber(cost)}</b><span>pontos</span></div><strong>{pct}</strong></div>
  <div className="aff-progress" aria-hidden>{have>0&&<i style={{width:`${share}%`}}/>}{coming>0&&<i className="coming" style={{width:`${coming}%`}}/>}</div>
  <div className="aff-goal-line"><span>Já tens {pointsNumber(have)}</span><b>{missing===100?'Falta':'Faltam'} {points(missing)}</b></div>
  {pending>0&&<p className="aff-goal-next"><Hourglass size={14}/><span>{after<=0?<>Com os <b>{points(pending)}</b> a caminho, já vais poder trocar!</>:<>Tens <b>{points(pending)}</b> a caminho. Depois faltam <b>{pointsNumber(after)}</b>.</>}</span></p>}
 </div>;
}
/** Cartão da loja. Com vários valores (gift cards), o afiliado escolhe um e os pontos, o texto e o progresso acompanham a escolha. */
function RewardCard({group,available,pending,full,onRedeem}:{group:RewardGroup,available:number,pending:number,full:boolean,onRedeem:(r:Reward)=>void}){
 const [chosen,setChosen]=useState('');
 const list=group.options,many=list.length>1,affordable=list.filter(o=>available>=o.reward.costCents);
 const r=(list.find(o=>o.reward.id===chosen)||affordable[affordable.length-1]||list[0]).reward,ready=available>=r.costCents;
 return <article className={`aff-reward${ready?' is-ready':''}`}>
  <div className={`aff-reward-art ${r.category}`}><CategoryIcon id={r.category} size={34}/><span>{categoryLabel(r.category)}</span>{ready&&<em><Sparkles size={13}/> Já podes trocar</em>}</div>
  <div className="aff-reward-body"><h3>{group.title}</h3>
   {many&&<div className="aff-values" role="group" aria-label={`Valor: ${group.title}`}>{list.map(o=><button type="button" key={o.reward.id} className={o.reward.id===r.id?'is-active':''} aria-pressed={o.reward.id===r.id} onClick={()=>setChosen(o.reward.id)}>{o.label}</button>)}</div>}
   {r.description&&<p className={many?'aff-value-text':undefined}>{r.description}</p>}
   {ready?<div className="aff-goal"><div className="aff-goal-top"><div className="aff-price"><b>{pointsNumber(r.costCents)}</b><span>pontos</span></div><strong>100%</strong></div>
    <div className="aff-progress" aria-hidden><i style={{width:'100%'}}/></div>
    <div className="aff-goal-line"><span>Já tens {pointsNumber(available)}</span></div>
    <button type="button" className="aff-redeem" disabled={full} onClick={()=>onRedeem(r)}><Gift size={17}/> Trocar por este prémio</button></div>
   :<RewardGoal cost={r.costCents} available={available} pending={pending}/>}
  </div>
 </article>;
}
export default function AffiliateReport({token}:{token:string}){
 const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [pick,setPick]=useState<Reward|null>(null),[note,setNote]=useState(''),[sending,setSending]=useState(false),[cat,setCat]=useState<string>('all'),[view,setView]=useState<View>('premios');
 const load=useCallback(async(quiet=false)=>{if(!quiet)setLoading(true);setError('');try{const r=await fetch(`/api/afiliado?token=${encodeURIComponent(token)}`,{cache:'no-store'});const data:any=await r.json();if(!r.ok)throw Error(data.error);setReport(data)}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar a tua página.')}finally{setLoading(false)}},[token]);
 useEffect(()=>{load()},[load]);
 async function redeem(){if(!pick)return;setSending(true);try{const r=await fetch('/api/afiliado/redeem',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,rewardId:pick.id,note})});const d:any=await r.json();if(!r.ok)throw Error(d.error);toast.success('Pedido enviado! A equipa Umbral vai analisá-lo e entrar em contacto contigo.');setPick(null);setNote('');load(true)}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível enviar o pedido.')}finally{setSending(false)}}
 async function copyCode(code:string){try{await navigator.clipboard.writeText(code);toast.success('Código copiado. Agora é só partilhar!')}catch{toast.error('Não foi possível copiar. Seleciona o código e copia-o manualmente.')}}

 const w=report?.wallet,b=w?.balance,available=b?.availableCents??0,pendingCount=w?.redemptions.filter(r=>r.status==='pendente').length??0;
 const cats=REWARD_CATEGORIES.filter(c=>report?.rewards.some(r=>r.category===c.id)),shown=(report?.rewards||[]).filter(r=>cat==='all'||r.category===cat);
 const requests=(w?.redemptions||[]).filter(r=>r.status==='pendente'||r.status==='aprovado');
 const pct=report?.affiliate.discount||'',example=pct?Number(pct)*100:0;

 return <div className="aff">
  <header className="aff-hero">
   <div className="aff-hero-inner">
    <img className="aff-logo" src="/umbral-logo-white.png" alt="Umbral" width="640" height="125"/>
    {report&&<div className="aff-hero-copy"><span className="aff-kicker">Programa de afiliados</span><h1>Olá, {firstName(report.affiliate.name)}.<span>Partilha e ganha.</span></h1><p>Quem reserva com o teu código poupa {pct?percentLabel(pct):'um desconto'}. Tu ganhas 1 ponto por cada 1 € que eles poupam, para trocar por férias e prémios.</p></div>}
   </div>
  </header>
  <main className="aff-main">
   {loading?<div className="aff-card aff-loading" aria-label="A carregar"><Skeleton className="h-28"/><Skeleton className="h-48"/></div>
   :error||!report||!w||!b?<div className="aff-card aff-error"><LinkIcon size={26}/><h2>Link indisponível</h2><p>{error}</p><Button variant="outline" onClick={()=>load()}>Tentar novamente</Button></div>
   :<>
    {/* Pontos + código */}
    <section className="aff-summary">
     <div className="aff-points">
      <span className="aff-label">Os teus pontos</span>
      <strong className="aff-points-value">{pointsNumber(available)}<small>pontos</small></strong>
      <p>Prontos a trocar por prémios · 1 € poupado pelos teus clientes = 1 ponto</p>
      <div className="aff-points-meta">
       <div><Hourglass size={15}/><span><b>{points(b.pendingCents)}</b>{b.nextCheckin?`a chegar a ${dateLabel(b.nextCheckin)}`:'a aguardar check-in'}</span></div>
       <div><Clock size={15}/><span><b>{points(b.reservedCents)}</b>em pedidos por aprovar</span></div>
       <div><PackageCheck size={15}/><span><b>{points(b.spentCents)}</b>já trocados</span></div>
      </div>
     </div>
     <div className="aff-code">
      <span className="aff-label">O teu código</span>
      <button type="button" className="aff-code-chip" onClick={()=>report.affiliate.promoCode&&copyCode(report.affiliate.promoCode)} disabled={!report.affiliate.promoCode} aria-label={`Copiar o código ${report.affiliate.promoCode}`}><span>{report.affiliate.promoCode||'Por definir'}</span>{report.affiliate.promoCode&&<Copy size={18}/>}</button>
      <div className="aff-code-discount"><BadgePercent size={18}/><span><b>{percentLabel(pct)}</b> de desconto para quem reservar em byumbral.com</span></div>
     </div>
    </section>

    {requests.length>0&&<section className="aff-card aff-requests"><h2 className="aff-h2">Os teus pedidos</h2>{requests.map(r=><div key={r.id} className="aff-request"><span className={`aff-cat-icon ${r.category}`}><CategoryIcon id={r.category}/></span><div><strong>{r.rewardName}</strong><small>{points(r.costCents)} · pedido a {dateLabel(r.createdAt.slice(0,10))}{r.teamNote&&` · ${r.teamNote}`}</small></div><StatusPill status={r.status}/></div>)}</section>}
    {/* Como funciona */}
    <section className="aff-steps" aria-label="Como funciona">
     <div><span className="aff-step-n">1</span><Share2 size={20}/><h3>Partilha o código</h3><p>Nas redes, com amigos, onde quiseres.</p></div>
     <div><span className="aff-step-n">2</span><BadgePercent size={20}/><h3>Eles poupam</h3><p>{pct?`Numa reserva de 100\u00a0€, poupam ${euro(example,0)}.`:'Recebem desconto na reserva.'}</p></div>
     <div><span className="aff-step-n">3</span><CalendarCheck2 size={20}/><h3>Tu ganhas</h3><p>{pct?`${points(example)} na tua wallet no dia do check-in.`:'Pontos na tua wallet no dia do check-in.'}</p></div>
     <div><span className="aff-step-n">4</span><Gift size={20}/><h3>Trocas por prémios</h3><p>Férias, vouchers e produtos.</p></div>
    </section>


    {/* Navegação */}
    <nav className="aff-tabs" aria-label="Secções">{VIEWS.map(v=><button key={v.id} type="button" className={view===v.id?'is-active':''} aria-pressed={view===v.id} onClick={()=>setView(v.id)}><v.icon size={16}/>{v.label}</button>)}</nav>

    {view==='premios'&&<section className="aff-section">
     <div className="aff-section-head"><div><span className="aff-kicker dark">Loja de pontos</span><h2 className="aff-h1">Troca os teus pontos</h2></div>
      {cats.length>1&&<div className="aff-filters" role="group" aria-label="Tipo de prémio"><button type="button" className={cat==='all'?'is-active':''} aria-pressed={cat==='all'} onClick={()=>setCat('all')}>Todos</button>{cats.map(c=><button type="button" key={c.id} className={cat===c.id?'is-active':''} aria-pressed={cat===c.id} onClick={()=>setCat(c.id)}>{c.label}</button>)}</div>}</div>
     {shown.length?<div className="aff-rewards">{groupRewards(shown).map(g=><RewardCard key={g.key} group={g} available={available} pending={b.pendingCents} full={pendingCount>=MAX_PENDING} onRedeem={r=>{setNote('');setPick(r)}}/>)}</div>
     :<div className="aff-card aff-empty"><Gift size={28}/><h3>A loja está a ser preparada</h3><p>Em breve vais poder trocar os teus pontos por semanas de férias, vouchers e produtos. Entretanto, continua a partilhar o teu código.</p></div>}
     {pendingCount>=MAX_PENDING&&<p className="aff-note">Tens {MAX_PENDING} pedidos à espera de resposta. Aguarda a decisão da equipa antes de pedir outro prémio.</p>}
    </section>}

    {view==='historico'&&<section className="aff-section"><div className="aff-section-head"><div><span className="aff-kicker dark">Wallet</span><h2 className="aff-h1">Histórico de pontos</h2></div></div>
     <div className="aff-card"><WalletMoves wallet={w} empty="Ainda não há movimentos. Assim que alguém reservar com o teu código, os pontos aparecem aqui."/></div></section>}

    {view==='resultados'&&<section className="aff-section"><div className="aff-section-head"><div><span className="aff-kicker dark">O teu código</span><h2 className="aff-h1">Resultados</h2></div></div>
     <div className="aff-card"><ResultsDashboard rows={report.results} discount={report.affiliate.discount} emptyText="Assim que existirem reservas com o teu código, os resultados aparecem aqui."/></div></section>}
   </>}
  </main>
  <footer className="aff-footer"><div><strong>Já que estás aqui, não pares.</strong><span>Este link é pessoal: mostra apenas os teus pontos e resultados. Não o partilhes, partilha o código.</span></div></footer>

  <AlertDialog open={!!pick} onOpenChange={o=>!o&&!sending&&setPick(null)}><AlertDialogContent className="aff-dialog">
   <AlertDialogHeader><AlertDialogTitle>Trocar {pick?points(pick.costCents):''} por “{pick?.name}”?</AlertDialogTitle><AlertDialogDescription>Os pontos ficam reservados até a equipa Umbral aprovar o pedido. Se for recusado, voltam para ti.</AlertDialogDescription></AlertDialogHeader>
   <Textarea className="wallet-note-input" maxLength={500} placeholder={pick?.category==='ferias'?'Datas preferidas, número de pessoas… (opcional)':'Mensagem para a equipa (opcional)'} value={note} onChange={e=>setNote(e.target.value)}/>
   <AlertDialogFooter><AlertDialogCancel disabled={sending}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={sending} className="aff-confirm" onClick={e=>{e.preventDefault();redeem()}}>{sending?<LoaderCircle className="spin"/>:<Check/>} Confirmar troca</AlertDialogAction></AlertDialogFooter>
  </AlertDialogContent></AlertDialog>
  <Toaster position="bottom-center"/>
 </div>;
}
