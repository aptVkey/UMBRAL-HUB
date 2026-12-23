"use client";
import {useState} from 'react';
import {FileText,Globe,Mail,MessagesSquare} from 'lucide-react';
import {CHANNEL_NAME,type InChannel,type Kind} from '@/lib/inbox';

/** Símbolos das redes que não vêm na biblioteca de ícones. */
export function Brand({kind}:{kind:'whatsapp'|'instagram'|'facebook'|'tiktok'}){
 return <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
  {kind==='whatsapp'&&<><path fillRule="evenodd" d="M12 2.5a9.4 9.4 0 0 0-8.1 14.2L2.6 21.4l4.9-1.3A9.4 9.4 0 1 0 12 2.5zm0 1.9a7.5 7.5 0 1 1-3.9 13.9l-.4-.2-2.4.6.7-2.3-.3-.4A7.5 7.5 0 0 1 12 4.4z"/><path d="M8.9 7.6c-.3 0-.7.1-1 .5-.4.4-.9 1-.9 2.1s.8 2.3 1.500 3c1.300 1.600 2.700 2.500 4.700 3 1 .2 2-.1 2.500-.7.4-.5.5-1 .4-1.300l-2-1c-.3-.1-.5 0-.7.2l-.6.8c-.2.2-.4.2-.6.1-1.200-.5-2.200-1.300-2.900-2.500-.1-.2 0-.4.1-.6l.5-.6c.1-.2.1-.4 0-.6l-.7-1.900c-.1-.4-.3-.5-.6-.5z"/></>}
  {kind==='instagram'&&<g fill="none" stroke="currentColor" strokeWidth="2"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/></g>}
  {kind==='facebook'&&<path d="M13.700 21v-8h2.700l.4-3.200h-3.100V7.800c0-.9.3-1.500 1.600-1.500h1.600V3.400A21 21 0 0 0 14.500 3.300c-2.400 0-4 1.500-4 4.100v2.400H7.800V13h2.700v8z"/>}
  {kind==='tiktok'&&<path d="M16.600 5.800A4.300 4.300 0 0 1 15.500 3h-3.100v12.400a2.600 2.600 0 1 1-1.800-2.500V9.700a5.700 5.700 0 1 0 4.900 5.700V9.300a7.300 7.300 0 0 0 4.300 1.400V7.600a4.300 4.300 0 0 1-3.200-1.800z"/>}
 </svg>;
}
export const ChannelIcon=({c}:{c:InChannel})=>c==='email'?<Mail aria-hidden="true"/>:c==='chat'?<MessagesSquare aria-hidden="true"/>:c==='form'?<Globe aria-hidden="true"/>:<Brand kind={c}/>;
export const KindIcon=({k}:{k:Kind})=><ChannelIcon c={k==='meta'?'instagram':k}/>;
export const ChannelBadge=({c}:{c:InChannel})=><span className={'ibx-ch c-'+c} title={CHANNEL_NAME[c]}><ChannelIcon c={c}/></span>;
export const fileSize=(n:number)=>!n?'':n<1e6?`${Math.max(1,Math.round(n/1e3))} KB`:`${(n/1e6).toLocaleString('pt-PT',{maximumFractionDigits:1})} MB`;
const LISBON={timeZone:'Europe/Lisbon'} as const,dayOf=(d:Date)=>d.toLocaleDateString('sv-SE',LISBON);
export const clock=(iso:string)=>new Date(iso).toLocaleTimeString('pt-PT',{...LISBON,hour:'2-digit',minute:'2-digit'});
export function dayName(iso:string){
 const d=new Date(iso),k=dayOf(d),now=new Date();if(k===dayOf(now))return 'Hoje';if(k===dayOf(new Date(now.getTime()-864e5)))return 'Ontem';
 return d.toLocaleDateString('pt-PT',{...LISBON,weekday:'long',day:'numeric',month:'long',...(k.slice(0,4)===dayOf(now).slice(0,4)?{}:{year:'numeric'})});
}
/** Na lista: a hora se foi hoje, "ontem", ou a data. */
export function when(iso:string){const n=dayName(iso);return n==='Hoje'?clock(iso):n==='Ontem'?'ontem':new Date(iso).toLocaleDateString('pt-PT',{...LISBON,day:'numeric',month:'short'}).replace(/ de /g,' ').replace('.','')}
/** Texto simples com os endereços clicáveis. O que o cliente escreve nunca é tratado como HTML. */
export const Body=({text}:{text:string})=><>{text.split(/(https?:\/\/[^\s<>"]+)/g).map((p,i)=>i%2?<a key={i} href={p.replace(/[.,;:)\]]+$/,'')} target="_blank" rel="noopener noreferrer nofollow">{p}</a>:p)}</>;
export function FileItem({url,name,type,size,inline}:{url:string,name:string,type:string,size:number,inline:boolean}){
 const [gone,setGone]=useState(false);
 if(inline&&!gone&&type.startsWith('image/'))return <a className="ibx-img" href={url} target="_blank" rel="noopener"><img src={url} alt={name} loading="lazy" onError={()=>setGone(true)}/></a>;
 if(inline&&type.startsWith('audio/'))return <audio controls preload="none" src={url} aria-label={name}/>;
 return <a className="ibx-file" href={url} target="_blank" rel="noopener"><FileText aria-hidden="true"/><span>{name}</span>{size>0&&<small>{fileSize(size)}</small>}</a>;
}
