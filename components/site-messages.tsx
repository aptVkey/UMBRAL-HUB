"use client";
import {useEffect,useState} from 'react';
import {Mail,LoaderCircle,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {toast} from 'sonner';
import type {SiteMessage} from '@/app/api/site/messages/route';

const when=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
/** Área Website: mensagens do formulário de Contactos do site (as mais recentes primeiro). */
export default function SiteMessages({onUnread}:{onUnread?:(n:number)=>void}){
 const [items,setItems]=useState<SiteMessage[]|null>(null),[error,setError]=useState(''),[open,setOpen]=useState(''),[busy,setBusy]=useState('');
 const load=async()=>{setError('');try{const r=await fetch('/api/site/messages',{cache:'no-store'});const d=await r.json() as {messages?:SiteMessage[],error?:string};if(!r.ok||!d.messages)throw Error(d.error||'Não foi possível carregar.');setItems(d.messages)}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar.')}};
 useEffect(()=>{load()},[]);
 async function mark(m:SiteMessage,read:boolean){setBusy(m.id);try{const r=await fetch('/api/site/messages',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,read})});if(!r.ok)throw Error();setItems(l=>l?.map(x=>x.id===m.id?{...x,read_at:read?new Date().toISOString():''}:x)||null)}catch{toast.error('Não foi possível atualizar.')}finally{setBusy('')}}
 const unread=items?.filter(m=>!m.read_at).length||0;
 useEffect(()=>{onUnread?.(unread)},[unread,onUnread]);
 return <section className="panel site-messages">
  <div className="panel-heading"><h2><Mail size={18}/> Mensagens do site</h2><span className="muted">{items?`${items.length} ${items.length===1?'mensagem':'mensagens'}${unread?` · ${unread} por ler`:''}`:''}</span><Button variant="ghost" size="sm" onClick={load} aria-label="Atualizar"><RefreshCw/></Button></div>
  {error?<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>
   :!items?<div className="loading-list"><Skeleton className="h-16"/><Skeleton className="h-16"/></div>
   :!items.length?<p className="site-messages-empty">Ainda não chegaram mensagens pelo formulário de Contactos do site.</p>
   :<ul className="site-messages-list">{items.map(m=>{const isOpen=open===m.id;return <li key={m.id} className={m.read_at?'':'unread'}>
    <button type="button" className="site-message-head" aria-expanded={isOpen} onClick={()=>{setOpen(isOpen?'':m.id);if(!isOpen&&!m.read_at)mark(m,true)}}>
     <span className="site-message-who"><strong>{m.name}</strong><span>{m.subject||m.message.slice(0,80)}</span></span>
     <span className="site-message-meta">{m.region&&<span>{m.region}</span>}<time dateTime={m.created_at}>{when(m.created_at)}</time></span>
    </button>
    {isOpen&&<div className="site-message-body">
     <dl><div><dt>Email</dt><dd><a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject||'A sua mensagem'}`)}`}>{m.email}</a></dd></div>{m.phone&&<div><dt>Telemóvel</dt><dd><a href={`tel:${m.phone.replace(/\s/g,'')}`}>{m.phone}</a></dd></div>}<div><dt>Língua</dt><dd>{m.lang.toUpperCase()}</dd></div><div><dt>Email para a equipa</dt><dd>{m.email_status==='sent'?'Enviado':m.email_status?'Não enviado':'—'}</dd></div></dl>
     <p>{m.message}</p>
     <div className="site-message-actions"><Button asChild size="sm"><a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject||'A sua mensagem'}`)}`}><Mail/> Responder</a></Button>
      <Button variant="outline" size="sm" disabled={busy===m.id} onClick={()=>mark(m,!m.read_at)}>{busy===m.id&&<LoaderCircle className="spin"/>}{m.read_at?'Marcar como por ler':'Marcar como lida'}</Button></div>
    </div>}
   </li>})}</ul>}
 </section>;
}
