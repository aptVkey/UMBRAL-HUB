"use client";
import {useEffect,useRef,useState} from 'react';
import {Camera,Check,CircleAlert,FileText,ImagePlus,LoaderCircle,ReceiptText,RotateCcw,Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {call,shrink} from '@/components/ops-ui';
import {CountForm,DayBar,Dot,Empty,ErrorLine,SlipSheet,slipPhoto,useAct,useAudit,when,cashDay} from '@/components/audit-ui';
import {euro,plural,STATE_LABEL,type AuditDay,type SentFile,type Slip,type TerminalName} from '@/lib/audit';

/** Reduz a fotografia no telemóvel e envia-a. A resposta só chega depois de a IA ler o talão. */
async function uploadSlip(file:File){
 const form=new FormData();
 if(/\.pdf$/i.test(file.name)||file.type==='application/pdf'){if(file.size>4_200_000)throw Error('O PDF é demasiado grande. Envia uma fotografia.');form.set('file',file)}
 else{const big=await shrink(file,2200,.85),small=await shrink(file,480,.72);if(!big&&!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error('Este formato não é suportado. Tira a foto com a câmara ou escolhe um JPG ou PDF.');
  form.set('file',big?new File([big],'talao.jpg',{type:'image/jpeg'}):file);if(small)form.set('thumb',new File([small],'mini.jpg',{type:'image/jpeg'}))}
 return call<{id:string}>('/api/audit/slips',{method:'POST',body:form});
}
type Pending={key:string,url:string,name:string};
/** Envia vários talões, dois de cada vez. */
function useSlipUpload(after:()=>unknown){
 const [pending,setPending]=useState<Pending[]>([]);
 async function take(list:FileList|null){const files=[...(list||[])];if(!files.length)return;const queue=files.map((file,i)=>({file,key:`${Date.now()}-${i}`,url:file.type.startsWith('image/')?URL.createObjectURL(file):'',name:file.name}));setPending(p=>[...queue,...p]);
  let next=0;const work=async()=>{while(next<queue.length){const q=queue[next++];try{await uploadSlip(q.file)}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível enviar.')}finally{await after();setPending(p=>p.filter(x=>x.key!==q.key));if(q.url)URL.revokeObjectURL(q.url)}}};await Promise.all([work(),work()])}
 return {pending,take};
}
function Pick({take,big}:{take:(f:FileList|null)=>void,big?:boolean}){
 const cam=useRef<HTMLInputElement>(null),gal=useRef<HTMLInputElement>(null),on=(e:React.ChangeEvent<HTMLInputElement>)=>{const f=e.target.files;take(f);setTimeout(()=>{e.target.value=''},0)};
 return <div className={'aud-pick'+(big?' big':'')}>{big&&<Button className="primary-btn aud-cam" onClick={()=>cam.current?.click()}><Camera/> Fotografar talão</Button>}<Button variant="outline" onClick={()=>gal.current?.click()}><ImagePlus/> {big?'Escolher ficheiros':'Juntar talões'}</Button><input ref={cam} type="file" hidden accept="image/*" capture="environment" onChange={on}/><input ref={gal} type="file" hidden multiple accept="image/*,application/pdf,.pdf" onChange={on}/></div>;
}
const Thumb=({id,pdf,has=true}:{id:string,pdf:boolean,has?:boolean})=>has&&!pdf?<img className="aud-thumb" src={slipPhoto(id,true)} alt="" loading="lazy"/>:<span className="aud-thumb"><FileText size={20}/></span>;
const slipLine=(s:Slip)=>[s.kind==='closing'?'Fecho':null,s.terminalName||(s.terminal?`TPA ${s.terminal}`:'Terminal por ler'),s.kind==='purchase'?(s.resno?`reserva ${s.resno}`:'sem número de reserva'):null].filter(Boolean).join(' · ');

export function SlipsTab({d,reload}:{d:AuditDay,reload:()=>Promise<unknown>}){
 const review=useAudit<{slips:Slip[],failed:{id:string,at:string,by:string,error:string,pdf:boolean}[]}>('/api/audit/slips?review=1'),all=async()=>{await Promise.all([reload(),review.reload()])},up=useSlipUpload(all);
 const [open,setOpen]=useState<{slip:Slip|null,fileId:string,pdf:boolean}|null>(null),{busy,act}=useAct(all),s=d.summary,cards=d.moves.filter(m=>m.group==='card'),byId=new Map(d.slips.map(x=>[x.id,x])),missing=cards.filter(m=>m.state==='missing'),lost=missing.reduce((n,m)=>n+m.cents,0),can=d.canEdit&&d.status==='open';
 const loose=d.slips.filter(x=>x.kind==='purchase'&&!x.dupOf&&!x.moves.length),dups=d.slips.filter(x=>x.dupOf),order={missing:0,confirm:1,waiting:2,ok:3},todo=(review.data?.slips.length||0)+(review.data?.failed.length||0);
 return <><section className="aud-head slips"><div className="aud-total"><span>Talões necessários</span><strong>{s.slipsHave} de {s.slipsNeeded}</strong><small>{missing.length?`Faltam ${plural(missing.length,'talão','talões')}, ${euro(lost)}`:s.slipsNeeded?'Todos os pagamentos com cartão têm talão':'Não houve pagamentos com cartão'}</small></div>
   <div className="aud-proof"><span className="aud-steps" aria-hidden="true">{Array.from({length:Math.min(60,s.slipsNeeded)},(_,i)=><i key={i} className={i<s.slipsHave?'on':''}/>)}</span><p>{euro(cards.reduce((n,m)=>n+m.cents,0)-lost)} já descontados de {euro(cards.reduce((n,m)=>n+m.cents,0))} recebidos em cartão.</p></div>{can&&<Pick take={up.take}/>}</section>
  {up.pending.length>0&&<PendingList list={up.pending}/>}
  {todo>0&&<section className="aud-block"><div className="aud-block-head"><h2>Por confirmar <small>{todo}</small></h2></div><ul className="aud-rows">{review.data!.slips.map(x=><li key={x.id}><Thumb id={x.fileId} pdf={x.pdf} has={x.hasPhoto}/><div><strong>{x.cents===null?'Valor por ler':euro(x.cents)}</strong><small>{slipLine(x)}</small><small>{x.sentBy}, {when(x.sentAt)}</small></div>{d.canEdit&&<Button variant="outline" size="sm" onClick={()=>setOpen({slip:x,fileId:x.fileId,pdf:x.pdf})}>Confirmar</Button>}</li>)}
    {review.data!.failed.map(f=><li key={f.id}><Thumb id={f.id} pdf={f.pdf}/><div><strong>Não foi possível ler</strong><small>{f.error}</small><small>{f.by}, {when(f.at)}</small></div>{d.canEdit&&<><Button variant="outline" size="sm" disabled={busy} onClick={()=>act(()=>call(`/api/audit/slips?id=${f.id}`,{method:'POST'}),'Talão lido.')}><RotateCcw/> Ler outra vez</Button><Button variant="outline" size="sm" onClick={()=>setOpen({slip:null,fileId:f.id,pdf:f.pdf})}>Escrever à mão</Button></>}</li>)}</ul></section>}
  <div className="aud-cols wide"><section className="aud-block"><div className="aud-block-head"><h2>Pagamentos com cartão</h2></div>{cards.length?<ul className="aud-rows">{[...cards].sort((a,b)=>order[a.state]-order[b.state]||b.cents-a.cents).map(m=>{const x=m.slips.map(i=>byId.get(i)).find(Boolean);return <li key={m.id}>{x?<button type="button" className="aud-thumb-btn" aria-label="Ver talão" onClick={()=>setOpen({slip:x,fileId:x.fileId,pdf:x.pdf})}><Thumb id={x.fileId} pdf={x.pdf} has={x.hasPhoto}/></button>:<span className={'aud-thumb none'+(m.state==='missing'?' miss':'')}><ReceiptText size={20}/></span>}<div><strong>{m.guest||'Sem nome'}</strong><small>{[m.resno&&`reserva ${m.resno}`,m.method,m.cashbox,m.time.slice(0,5)].filter(Boolean).join(' · ')}</small></div><div className="aud-right"><strong>{euro(m.cents)}</strong><small><Dot s={m.state}/> {m.state==='ok'||m.state==='missing'?m.why:STATE_LABEL[m.state]}</small></div></li>})}</ul>:<p className="aud-none">Não houve pagamentos com cartão neste dia.</p>}</section>
   <div><section className="aud-block"><div className="aud-block-head"><h2>Terminais</h2></div>{d.tpa.length?<ul className="aud-rows">{d.tpa.map(t=>{const diff=t.closing===null?null:t.closing-t.cents;return <li key={t.terminal}><div><strong>{t.name||`TPA ${t.terminal}`}</strong><small>{plural(t.slips,'talão','talões')} · {euro(t.cents)}</small></div><div className="aud-right"><strong>{t.closing===null?'–':euro(t.closing)}</strong><small className={diff!==0?'bad':''}>{t.closing===null?t.slips?'falta o fecho':'sem fecho':diff?'o fecho não bate':'fecho certo'}</small></div></li>})}</ul>:<p className="aud-none">Ainda não chegaram talões deste dia.</p>}</section>
    {(loose.length>0||dups.length>0)&&<section className="aud-block"><div className="aud-block-head"><h2>Outros talões</h2></div><ul className="aud-rows">{[...loose,...dups].map(x=><li key={x.id}><button type="button" className="aud-thumb-btn" aria-label="Ver talão" onClick={()=>setOpen({slip:x,fileId:x.fileId,pdf:x.pdf})}><Thumb id={x.fileId} pdf={x.pdf} has={x.hasPhoto}/></button><div><strong>{euro(x.cents||0)}</strong><small>{slipLine(x)}</small></div><small className="aud-tag">{x.dupOf?'Repetido':'Sem pagamento no PMS'}</small></li>)}</ul></section>}</div></div>
  {open&&<SlipSheet key={open.slip?.id||open.fileId} fileId={open.fileId} slip={open.slip} pdf={open.pdf} hasPhoto={open.slip?.hasPhoto??true} day={d.day} terminals={d.terminals} cards={cards.filter(m=>m.cents>0)} readOnly={!d.canEdit||(!!open.slip&&open.slip.day===d.day&&d.status==='closed')} onClose={()=>setOpen(null)} onSaved={all}/>}</>;
}
const PendingList=({list}:{list:Pending[]})=><ul className="aud-sent">{list.map(p=><li key={p.key} className="wait">{p.url?<img className="aud-thumb" src={p.url} alt=""/>:<span className="aud-thumb"><FileText size={20}/></span>}<div><strong>A ler o talão…</strong><small>{p.name}</small></div><LoaderCircle className="spin" size={20}/></li>)}</ul>;

/** Página da receção, feita para o telemóvel: fotografar, conferir o que foi lido e contar a caixa. */
export function SendSlips({desc}:{desc:string}){
 const [mode,setMode]=useState<'slips'|'cash'>('slips'),sent=useAudit<{files:SentFile[],terminals:TerminalName[]}>('/api/audit/slips'),up=useSlipUpload(sent.reload),[open,setOpen]=useState<{file:SentFile,slip:Slip|null}|null>(null),{busy,act}=useAct(sent.reload);
 const files=sent.data?.files||[],reading=files.some(f=>f.status==='reading')&&!up.pending.length;
 // Se a página foi fechada a meio de uma leitura, vai vendo se já acabou.
 useEffect(()=>{if(!reading)return;const t=setInterval(sent.reload,5000);return()=>clearInterval(t)},[reading,sent.reload]);
 const check=files.filter(f=>f.status==='failed'||f.slips.some(s=>s.status==='review'&&!s.dupOf)).length;
 return <><div className="page-heading ops-heading"><div><div className="eyebrow">AUDITORIA</div><h1>Enviar Talões</h1><p>{desc}</p></div><div className="ops-switch" role="group" aria-label="O que queres fazer"><button type="button" aria-pressed={mode==='slips'} onClick={()=>setMode('slips')}>Talões</button><button type="button" aria-pressed={mode==='cash'} onClick={()=>setMode('cash')}>Contar caixa</button></div></div>
  {mode==='cash'?<CashPage/>:<><section className="aud-send"><Pick take={up.take} big/><p>Escreve o número da reserva no talão antes de o fotografar. Envia também o fecho de cada terminal no fim do dia. Podes fotografar vários talões juntos.</p></section>
   {sent.error&&<ErrorLine text={sent.error} retry={sent.reload}/>}{up.pending.length>0&&<PendingList list={up.pending}/>}
   {!sent.data&&!sent.error?<Skeleton className="h-28"/>:files.length?<section className="aud-block"><div className="aud-block-head"><h2>Enviados por ti nos últimos 3 dias</h2>{check>0&&<span className="aud-sum warn"><CircleAlert size={15}/> {plural(check,'precisa','precisam')} de ti</span>}</div>
    <ul className="aud-sent">{files.filter(f=>f.status!=='reading'||!up.pending.length).map(f=><li key={f.id}><Thumb id={f.id} pdf={f.pdf}/><div>{f.status==='reading'?<><strong>A ler o talão…</strong><small>{when(f.at)}</small></>:f.status==='failed'?<><strong>Não foi possível ler</strong><small>{f.error}</small><span className="aud-acts"><Button variant="outline" size="sm" disabled={busy} onClick={()=>act(()=>call(`/api/audit/slips?id=${f.id}`,{method:'POST'}),'Talão lido.')}><RotateCcw/> Ler outra vez</Button><Button variant="outline" size="sm" onClick={()=>setOpen({file:f,slip:null})}>Escrever à mão</Button><Button variant="ghost" size="sm" className="ops-del" disabled={busy} onClick={()=>act(()=>call(`/api/audit/slips?id=${f.id}`,{method:'DELETE'}),'Fotografia apagada.')}><Trash2/> Apagar</Button></span></>:
      <ul>{f.slips.map(s=><li key={s.id}><button type="button" onClick={()=>setOpen({file:f,slip:s})}><span><strong>{s.cents===null?'Valor por ler':euro(s.cents)}</strong><small>{slipLine(s)}</small></span>{s.dupOf?<em className="aud-tag">Repetido</em>:s.status==='review'?<em className="aud-tag warn">Confirmar</em>:<em className="aud-tag ok"><Check size={13}/> Lido</em>}</button></li>)}</ul>}</div></li>)}</ul></section>:!up.pending.length&&!sent.error&&<Empty icon={<ReceiptText/>} title="Ainda não enviaste talões">Os que enviares aparecem aqui, com o que foi lido de cada um.</Empty>}</>}
  {open&&<SlipSheet key={open.slip?.id||open.file.id} fileId={open.file.id} slip={open.slip} pdf={open.file.pdf} day={cashDay()} terminals={sent.data?.terminals||[]} onClose={()=>setOpen(null)} onSaved={sent.reload}/>}</>;
}
function CashPage(){
 const [day,setDay]=useState(cashDay),r=useAudit<{cashboxes:string[],mine:{cashbox:string,cents:number,counts:Record<string,number>,note:string}[]}>(`/api/audit/cash?day=${day}`);
 return <><DayBar day={day} onDay={setDay}/>{r.error?<ErrorLine text={r.error} retry={r.reload}/>:!r.data?<Skeleton className="h-64"/>:<><CountForm day={day} boxes={r.data.cashboxes} mine={r.data.mine} onSaved={r.reload}/>
  {r.data.mine.length>0&&<section className="aud-block"><div className="aud-block-head"><h2>Contadas por ti neste dia</h2></div><ul className="aud-rows">{r.data.mine.map(m=><li key={m.cashbox}><div><strong>{m.cashbox}</strong>{m.note&&<small>{m.note}</small>}</div><div className="aud-right"><strong>{euro(m.cents)}</strong></div></li>)}</ul></section>}</>}</>;
}
