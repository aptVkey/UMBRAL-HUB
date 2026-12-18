"use client";
import {useRef,useState} from 'react';
import {LoaderCircle,Upload,X,ImageIcon} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {toast} from 'sonner';
import {siteMediaUrl} from '@/lib/site';

/** Imagem do site: pré-visualização, carregar/substituir e remover (fica guardada no armazenamento do hub). */
export function ImageField({label,value,onChange,help}:{label:string,value:string,onChange:(v:string)=>void,help?:string}){
 const [busy,setBusy]=useState(false),input=useRef<HTMLInputElement>(null);
 async function upload(file:File){setBusy(true);try{const f=new FormData();f.append('file',file);const r=await fetch('/api/site/media',{method:'POST',body:f});const d=await r.json() as {key?:string,error?:string};if(!r.ok||!d.key)throw Error(d.error||'Não foi possível carregar.');onChange(d.key);toast.success('Imagem carregada. Guarda para aplicar.')}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível carregar.')}finally{setBusy(false);if(input.current)input.current.value=''}}
 const src=siteMediaUrl(value);
 return <div className="site-image"><span className="field-label">{label}</span>
  <div className="site-image-box">{src?<img src={src} alt=""/>:<ImageIcon/>}</div>
  <div className="site-image-actions"><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{const f=e.target.files?.[0];if(f)upload(f)}}/>
   <Button variant="outline" size="sm" disabled={busy} onClick={()=>input.current?.click()}>{busy?<LoaderCircle className="spin"/>:<Upload/>} {value?'Substituir':'Carregar'}</Button>
   {value&&<Button variant="ghost" size="sm" onClick={()=>onChange('')}><X/> Remover</Button>}</div>
  {help&&<p className="field-help">{help}</p>}
 </div>;
}
