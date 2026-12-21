'use client';
import {useEffect,useRef,useState} from 'react';
import {GoIcon} from './go-icon';

export type ApplyLabels={name:string,email:string,phone:string,message:string,cv:string,cvHint:string,cvChoose:string,cvChange:string,consent:string,consentLink:string,
 send:string,sending:string,sent:string,error:string,invalid:string,cvError:string,closed:string,rate:string};
const MAX=4*1024*1024,OK=/\.(pdf|docx?|jpe?g|png)$/i;
const size=(n:number)=>n<1024*1024?`${Math.max(1,Math.round(n/1024))} KB`:`${(n/1024/1024).toFixed(1)} MB`;

/** Candidatura a uma vaga (ou espontânea): dados, CV e autorização. Envia para /api/site/apply; a candidatura cai no RH do hub. */
export function ApplyForm({labels,lang,openingId,privacyUrl}:{labels:ApplyLabels,lang:string,openingId:string,privacyUrl:string}){
 const [state,setState]=useState<'idle'|'sending'|'sent'|'error'>('idle'),[msg,setMsg]=useState(''),[bad,setBad]=useState<string[]>([]),[file,setFile]=useState<File|null>(null);
 const started=useRef(0),input=useRef<HTMLInputElement>(null);
 useEffect(()=>{started.current=Date.now()},[]);
 function pick(f:File|null){
  setBad(b=>b.filter(x=>x!=='cv'));setMsg('');
  if(f&&(f.size>MAX||!OK.test(f.name))){setFile(null);if(input.current)input.current.value='';setBad(b=>[...b,'cv']);setMsg(labels.cvError);setState('error');return}
  setFile(f);if(state==='error')setState('idle');
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(state==='sending')return;
  if(!file){setBad(['cv']);setMsg(labels.cvError);setState('error');return}
  const f=new FormData(e.currentTarget);f.set('cv',file);f.set('lang',lang);f.set('openingId',openingId);f.set('t',String(started.current));
  setState('sending');setMsg('');setBad([]);
  try{
   const r=await fetch('/api/site/apply',{method:'POST',body:f});
   const d=await r.json().catch(()=>({})) as {ok?:boolean,error?:string,fields?:string[]};
   if(r.ok&&d.ok){setState('sent');requestAnimationFrame(()=>document.getElementById('candidatura')?.scrollIntoView({block:'start',behavior:'smooth'}));return}
   setBad(d.fields||(d.error==='cv'?['cv']:[]));
   setMsg(d.error==='fields'?labels.invalid:d.error==='cv'?labels.cvError:d.error==='closed'?labels.closed:d.error==='rate'?labels.rate:d.error==='too_large'?labels.cvError:labels.error);setState('error');
  }catch{setMsg(labels.error);setState('error')}
 }
 if(state==='sent')return <div className="ws-cf-done ws-ap-done" role="status"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg><p>{labels.sent}</p></div>;
 const inv=(k:string)=>bad.includes(k)||undefined;
 const [before,after]=labels.consent.split(labels.consentLink);
 return <form className="ws-cf ws-ap" onSubmit={submit}>
  <label className="ws-sr" htmlFor="ap-name">{labels.name}</label><input id="ap-name" name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder={labels.name} aria-invalid={inv('name')}/>
  <div className="ws-cf-row">
   <span><label className="ws-sr" htmlFor="ap-email">{labels.email}</label><input id="ap-email" name="email" type="email" required maxLength={180} autoComplete="email" placeholder={labels.email} aria-invalid={inv('email')}/></span>
   <span><label className="ws-sr" htmlFor="ap-phone">{labels.phone}</label><input id="ap-phone" name="phone" type="tel" required minLength={6} maxLength={40} autoComplete="tel" placeholder={labels.phone} aria-invalid={inv('phone')}/></span>
  </div>
  <div className={'ws-ap-cv'+(file?' has':'')} data-invalid={inv('cv')}>
   <input ref={input} id="ap-cv" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" className="ws-sr" onChange={e=>pick(e.target.files?.[0]||null)}/>
   <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><path d="M14 3v5h5M9 13h6M9 17h4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
   <span className="ws-ap-cv-text">{file?<><strong>{file.name}</strong><small>{size(file.size)}</small></>:<><strong>{labels.cv}</strong><small>{labels.cvHint}</small></>}</span>
   <label htmlFor="ap-cv" className="ws-ap-cv-btn">{file?labels.cvChange:labels.cvChoose}</label>
  </div>
  <label className="ws-sr" htmlFor="ap-message">{labels.message}</label><textarea id="ap-message" name="message" maxLength={3000} rows={4} placeholder={labels.message}/>
  <div className="ws-cf-hp" aria-hidden="true"><label htmlFor="ap-website">Website</label><input id="ap-website" name="website" tabIndex={-1} autoComplete="off"/></div>
  <label className="ws-cf-terms ws-ap-consent"><input type="checkbox" name="consent" required aria-invalid={inv('consent')}/><span>{privacyUrl&&after!==undefined?<>{before}<a href={privacyUrl} target="_blank" rel="noopener noreferrer">{labels.consentLink}</a>{after}</>:labels.consent}</span></label>
  {msg&&<p className="ws-cf-error" role="alert">{msg}</p>}
  <button type="submit" className="ws-footer-btn ws-cf-btn" disabled={state==='sending'}>{state==='sending'?labels.sending:labels.send}<GoIcon/></button>
 </form>;
}
