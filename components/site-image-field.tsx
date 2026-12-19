"use client";
import {useRef,useState} from 'react';
import {LoaderCircle,Trash2,Upload} from 'lucide-react';
import {toast} from 'sonner';
import {siteMediaUrl} from '@/lib/site';
import {prepareSiteImage} from '@/lib/image-optimize';

const TYPES=['image/jpeg','image/png','image/webp'];
/** Imagem do site: clicar ou largar um ficheiro para carregar/substituir. `fit="contain"` mostra-a inteira (logótipos, PNG); `compact` esconde a legenda e o botão de remover. */
export function ImageField({label,value,onChange,help,fit='cover',ratio='16/9',error,compact=false}:{label:string,value:string,onChange:(v:string)=>void,help?:string,fit?:'cover'|'contain',ratio?:string,error?:string,compact?:boolean}){
 const [busy,setBusy]=useState(false),[over,setOver]=useState(false),input=useRef<HTMLInputElement>(null);
 async function upload(original:File){
  if(busy)return;if(!TYPES.includes(original.type)){toast.error('Usa uma imagem JPG, PNG ou WebP.');return}
  setBusy(true);
  try{const f=new FormData();f.append('file',await prepareSiteImage(original));const r=await fetch('/api/site/media',{method:'POST',body:f});const d=await r.json().catch(()=>({})) as {key?:string,error?:string};
   if(!r.ok||!d.key)throw Error(d.error||(r.status===413?'A imagem é demasiado grande.':'Não foi possível carregar a imagem.'));onChange(d.key)}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível carregar a imagem.')}
  finally{setBusy(false);if(input.current)input.current.value=''}
 }
 const src=siteMediaUrl(value);
 return <div className="se-image">
  {!compact&&<span className="field-label">{label}</span>}
  <div className={`se-drop${over?' over':''}${src?' filled':''}`} style={{aspectRatio:ratio}} onDragOver={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();setOver(true)}}} onDragLeave={()=>setOver(false)} onDrop={e=>{e.preventDefault();setOver(false);const f=e.dataTransfer.files[0];if(f)upload(f)}}>
   <button type="button" className="se-drop-main" disabled={busy} aria-label={`${src?'Substituir':'Carregar'}: ${label}`} onClick={()=>input.current?.click()}>
    {src&&<img src={src} alt="" style={{objectFit:fit}}/>}
    <span className="se-drop-hint">{busy?<><LoaderCircle className="spin"/> A carregar…</>:<><Upload/> {src?'Substituir':'Clica ou larga aqui'}</>}</span>
   </button>
   {src&&!busy&&!compact&&<button type="button" className="se-drop-remove" aria-label={`Remover: ${label}`} title="Remover" onClick={()=>onChange('')}><Trash2/></button>}
  </div>
  <input ref={input} type="file" accept={TYPES.join(',')} hidden onChange={e=>{const f=e.target.files?.[0];if(f)upload(f)}}/>
  {error?<p className="field-error" role="alert">{error}</p>:help&&<p className="field-help">{help}</p>}
 </div>;
}
