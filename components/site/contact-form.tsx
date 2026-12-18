'use client';
import {useEffect,useRef,useState} from 'react';
import {GoIcon} from './go-icon';
export type ContactLabels={name:string,email:string,phone:string,subject:string,region:string,message:string,terms:string,termsLink:string,send:string,sending:string,sent:string,error:string,invalid:string};
/** Formulário de Contactos (réplica do byumbral.com). Envia para /api/site/contact; a mensagem fica no hub e segue por email. */
export function ContactForm({labels,regions,lang,termsUrl}:{labels:ContactLabels,regions:{key:string,label:string}[],lang:string,termsUrl:string}){
 const [state,setState]=useState<'idle'|'sending'|'sent'|'error'>('idle'),[msg,setMsg]=useState(''),[bad,setBad]=useState<string[]>([]);
 const started=useRef(0);
 useEffect(()=>{started.current=Date.now()},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(state==='sending')return;
  const f=new FormData(e.currentTarget);
  const body={name:f.get('name'),email:f.get('email'),phone:f.get('phone'),subject:f.get('subject'),region:f.get('region'),message:f.get('message'),terms:f.get('terms')==='on',website:f.get('website'),lang,t:started.current};
  setState('sending');setMsg('');setBad([]);
  try{
   const r=await fetch('/api/site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({})) as {ok?:boolean,error?:string,fields?:string[]};
   if(r.ok&&d.ok){setState('sent');e.currentTarget?.reset?.();return}
   setBad(d.fields||[]);setMsg(d.fields?.length?labels.invalid:(d.error||labels.error));setState('error');
  }catch{setMsg(labels.error);setState('error')}
 }
 if(state==='sent')return <div className="ws-cf-done" role="status"><p>{labels.sent}</p></div>;
 const inv=(k:string)=>bad.includes(k)||undefined;
 return <form className="ws-cf" onSubmit={submit} noValidate={false}>
  <label className="ws-sr" htmlFor="cf-name">{labels.name}</label><input id="cf-name" name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder={labels.name} aria-invalid={inv('name')}/>
  <div className="ws-cf-row">
   <span><label className="ws-sr" htmlFor="cf-email">{labels.email}</label><input id="cf-email" name="email" type="email" required maxLength={180} autoComplete="email" placeholder={labels.email} aria-invalid={inv('email')}/></span>
   <span><label className="ws-sr" htmlFor="cf-phone">{labels.phone}</label><input id="cf-phone" name="phone" type="tel" maxLength={40} autoComplete="tel" placeholder={labels.phone}/></span>
  </div>
  <label className="ws-sr" htmlFor="cf-subject">{labels.subject}</label><input id="cf-subject" name="subject" maxLength={160} placeholder={labels.subject}/>
  <label className="ws-sr" htmlFor="cf-region">{labels.region}</label><select id="cf-region" name="region" defaultValue={regions[0]?.key}>{regions.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}</select>
  <label className="ws-sr" htmlFor="cf-message">{labels.message}</label><textarea id="cf-message" name="message" required minLength={5} maxLength={5000} rows={4} placeholder={labels.message} aria-invalid={inv('message')}/>
  <div className="ws-cf-hp" aria-hidden="true"><label htmlFor="cf-website">Website</label><input id="cf-website" name="website" tabIndex={-1} autoComplete="off"/></div>
  <label className="ws-cf-terms"><input type="checkbox" name="terms" required aria-invalid={inv('terms')}/><span>{termsUrl?<>{labels.terms.replace(labels.termsLink,'')}<a href={termsUrl} target="_blank" rel="noopener noreferrer">{labels.termsLink}</a></>:labels.terms}</span></label>
  {msg&&<p className="ws-cf-error" role="alert">{msg}</p>}
  <button type="submit" className="ws-footer-btn ws-cf-btn" disabled={state==='sending'}>{state==='sending'?labels.sending:labels.send}<GoIcon/></button>
 </form>;
}
