'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
type Line={id:string,dir:'in'|'out',body:string,author:string,at:string};
type Lang='pt'|'en'|'es'|'fr';
const T:Record<Lang,Record<'open'|'title'|'on'|'off'|'name'|'email'|'message'|'send'|'close'|'hello'|'error'|'busy'|'contact'|'privacy'|'you',string>>={
 pt:{open:'Falar connosco',title:'Fala connosco',on:'Estamos disponíveis agora',off:'Respondemos por email logo que possível',name:'Nome',email:'Email',message:'Escreve a tua mensagem',send:'Enviar',close:'Fechar',hello:'Olá! Como podemos ajudar? Deixa o teu contacto: se saíres desta página, respondemos por email.',error:'Não foi possível enviar. Tenta novamente.',busy:'Recebemos muitas mensagens seguidas. Tenta daqui a pouco.',contact:'Indica o teu nome e um email válido.',privacy:'Política de privacidade',you:'Tu'},
 en:{open:'Chat with us',title:'Chat with us',on:'We are available now',off:'We will reply by email as soon as possible',name:'Name',email:'Email',message:'Write your message',send:'Send',close:'Close',hello:'Hello! How can we help? Leave your contact details: if you leave this page, we will reply by email.',error:'Your message could not be sent. Please try again.',busy:'Too many messages in a row. Please try again shortly.',contact:'Please enter your name and a valid email.',privacy:'Privacy policy',you:'You'},
 es:{open:'Hable con nosotros',title:'Hable con nosotros',on:'Estamos disponibles ahora',off:'Respondemos por email lo antes posible',name:'Nombre',email:'Email',message:'Escriba su mensaje',send:'Enviar',close:'Cerrar',hello:'¡Hola! ¿Cómo podemos ayudarle? Déjenos su contacto: si sale de esta página, le respondemos por email.',error:'No se ha podido enviar. Inténtelo de nuevo.',busy:'Hemos recibido muchos mensajes seguidos. Inténtelo en unos minutos.',contact:'Indique su nombre y un email válido.',privacy:'Política de privacidad',you:'Usted'},
 fr:{open:'Discuter avec nous',title:'Discutez avec nous',on:'Nous sommes disponibles',off:'Nous répondons par email dès que possible',name:'Nom',email:'Email',message:'Écrivez votre message',send:'Envoyer',close:'Fermer',hello:'Bonjour ! Comment pouvons-nous vous aider ? Laissez-nous vos coordonnées : si vous quittez cette page, nous répondrons par email.',error:'Envoi impossible. Veuillez réessayer.',busy:'Trop de messages à la suite. Réessayez dans un instant.',contact:'Indiquez votre nom et un email valide.',privacy:'Politique de confidentialité',you:'Vous'},
};
const KEY='umbral-chat',SEEN='umbral-chat-seen',get=(k:string)=>{try{return localStorage.getItem(k)||''}catch{return ''}},set=(k:string,v:string)=>{try{localStorage.setItem(k,v)}catch{}};
const makeKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
/** Chat do site. Só aparece se estiver ligado no Hub, e só guarda alguma coisa no browser depois de o visitante escrever. */
export function SiteChat({lang,privacyUrl}:{lang:string,privacyUrl:string}){
 const t=T[(lang in T?lang:'pt') as Lang],[on,setOn]=useState(false),[staffed,setStaffed]=useState(true),[open,setOpen]=useState(false),[lines,setLines]=useState<Line[]>([]),[text,setText]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[seen,setSeen]=useState('');
 const token=useRef(''),end=useRef<HTMLDivElement>(null),pending=useRef({text:'',id:''}),field=useRef<HTMLTextAreaElement>(null),fab=useRef<HTMLButtonElement>(null);
 const pull=useCallback(async()=>{try{const r=await fetch('/api/site/chat',{headers:token.current?{'x-chat':token.current}:{},cache:'no-store'}),d=await r.json() as {enabled?:boolean,staffed?:boolean,messages?:Line[]};if(!r.ok)return;setOn(!!d.enabled);setStaffed(!!d.staffed);if(d.messages)setLines(d.messages)}catch{}},[]);
 useEffect(()=>{token.current=get(KEY);setSeen(get(SEEN));pull()},[pull]);
 const talking=lines.length>0;
 useEffect(()=>{if(!on||(!open&&!talking))return;const i=setInterval(()=>{if(document.visibilityState==='visible'&&token.current)pull()},open?5000:30000);return()=>clearInterval(i)},[on,open,talking,pull]);
 const last=[...lines].reverse().find(l=>l.dir==='out')?.id||'';
 useEffect(()=>{if(!open)return;end.current?.scrollIntoView({block:'nearest'});if(last&&last!==seen){setSeen(last);set(SEEN,last)}},[open,lines.length,last,seen]);
 useEffect(()=>{if(open)field.current?.focus()},[open]);
 if(!on)return null;
 const close=()=>{setOpen(false);setTimeout(()=>fab.current?.focus())};
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const body=text.trim();if(!body||busy)return;const f=new FormData(e.currentTarget),name=String(f.get('name')||'').trim(),email=String(f.get('email')||'').trim();
  if(!talking&&(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))){setError(t.contact);return}
  if(!token.current)token.current=makeKey();if(pending.current.text!==body)pending.current={text:body,id:crypto.randomUUID()};
  setBusy(true);setError('');
  try{const r=await fetch('/api/site/chat',{method:'POST',headers:{'Content-Type':'application/json','x-chat':token.current},body:JSON.stringify({id:pending.current.id,name,email,message:body,lang,website:f.get('website')||''})}),d=await r.json().catch(()=>({})) as {messages?:Line[],error?:string};
   if(!r.ok){setError(r.status===429?t.busy:d.error==='contact'?t.contact:t.error);if(r.status===409)pull();return}set(KEY,token.current);pending.current={text:'',id:''};setText('');if(d.messages)setLines(d.messages)}catch{setError(t.error)}finally{setBusy(false)}
 }
 const fresh=!!last&&last!==seen;
 return <div className="ws-chat">{open&&<section role="dialog" aria-label={t.title} onKeyDown={e=>{if(e.key==='Escape')close()}}>
   <header><div><strong>{t.title}</strong><span className={staffed?'on':''}>{staffed?t.on:t.off}</span></div><button type="button" aria-label={t.close} onClick={close}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
   <div className="ws-chat-log" role="log" aria-live="polite"><p className="out">{t.hello}</p>{lines.map(l=><p key={l.id} className={l.dir==='in'?'in':'out'}><span className="ws-sr">{l.dir==='in'?t.you:l.author}: </span>{l.dir==='out'&&l.author&&<b aria-hidden="true">{l.author}</b>}{l.body}</p>)}<div ref={end}/></div>
   <form onSubmit={submit} noValidate>{!talking&&<div className="ws-chat-who"><input name="name" autoComplete="name" maxLength={120} placeholder={t.name} aria-label={t.name}/><input name="email" type="email" autoComplete="email" maxLength={180} placeholder={t.email} aria-label={t.email}/></div>}
    <input className="ws-chat-hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"/>
    <div className="ws-chat-box"><textarea ref={field} rows={2} maxLength={4000} value={text} placeholder={t.message} aria-label={t.message} onChange={e=>{setText(e.target.value);setError('')}} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}/><button type="submit" disabled={busy||!text.trim()} aria-label={t.send}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.400 20.400 21 12 3.400 3.600 3.400 10l12 2-12 2z"/></svg></button></div>
    {error&&<p className="ws-chat-error" role="alert">{error}</p>}{!talking&&privacyUrl&&<a href={privacyUrl} target="_blank" rel="noopener noreferrer">{t.privacy}</a>}</form></section>}
  <button ref={fab} type="button" className="ws-chat-fab" aria-expanded={open} onClick={()=>open?close():setOpen(true)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-4.500 3.500V16H4z"/></svg><span>{t.open}</span>{fresh&&!open&&<i aria-hidden="true"/>}</button></div>;
}
