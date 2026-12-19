'use client';
import {useEffect,useState} from 'react';
import {Menu,X,Share2,Check,MapPin,ChevronLeft,ChevronRight,Images} from 'lucide-react';
import {photoSrc} from './links';
/** Menu móvel (abre por cima do conteúdo). */
export function MobileMenu({label,closeLabel,children}:{label:string,closeLabel:string,children:React.ReactNode}){
 const [open,setOpen]=useState(false);
 useEffect(()=>{document.body.style.overflow=open?'hidden':'';const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};window.addEventListener('keydown',k);return ()=>{window.removeEventListener('keydown',k);document.body.style.overflow=''}},[open]);
 return <><button type="button" className="ws-burger" aria-label={label} aria-expanded={open} onClick={()=>setOpen(true)}><Menu/></button>
  {open&&<div className="ws-drawer" role="dialog" aria-modal="true" aria-label={label} onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}}><div className="ws-drawer-panel"><button type="button" className="ws-drawer-close" aria-label={closeLabel} onClick={()=>setOpen(false)}><X/></button>{children}</div></div>}</>;
}
export function ShareButton({label,copied,title}:{label:string,copied:string,title:string}){
 const [done,setDone]=useState(false);
 return <button type="button" className="ws-share" onClick={async()=>{const url=location.href;try{if(navigator.share){await navigator.share({title,url});return}await navigator.clipboard.writeText(url);setDone(true);setTimeout(()=>setDone(false),2000)}catch{}}}>{done?<Check/>:<Share2/>}{done?copied:label}</button>;
}
/** Mapa do Google só depois de o visitante pedir (não carrega cookies de terceiros sem ação). */
export function MapBox({query,show,note,open}:{query:string,show:string,note:string,open:string}){
 const [on,setOn]=useState(false),q=encodeURIComponent(query);
 return on?<iframe className="ws-map" title="Google Maps" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://maps.google.com/maps?q=${q}&z=15&output=embed`}/>
  :<div className="ws-map ws-map-off"><MapPin/><button type="button" onClick={()=>setOn(true)}>{show}</button><small>{note}</small><a href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener noreferrer">{open}</a></div>;
}
/** Galeria: grelha de capa + visualizador em ecrã inteiro. */
export function Gallery({photos,name,labels,tiles=3}:{photos:string[],name:string,tiles?:3|5,labels:{gallery:string,close:string,prev:string,next:string,count:string,photoOf:string[]}}){
 const [idx,setIdx]=useState<number|null>(null),n=photos.length;
 useEffect(()=>{if(idx===null)return;document.body.style.overflow='hidden';const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setIdx(null);if(e.key==='ArrowRight')setIdx(i=>i===null?i:(i+1)%n);if(e.key==='ArrowLeft')setIdx(i=>i===null?i:(i-1+n)%n)};window.addEventListener('keydown',k);return ()=>{window.removeEventListener('keydown',k);document.body.style.overflow=''}},[idx,n]);
 if(!n)return <div className="ws-gallery ws-gallery-empty"/>;
 return <><div className={'ws-gallery'+(n<3?' ws-gallery-one':tiles===5&&n>=5?' ws-gallery-five':'')}>
  {photos.slice(0,n<3?1:tiles===5&&n>=5?5:3).map((id,i)=><button type="button" key={id} className={'ws-gallery-item'+(i===0?' main':'')} onClick={()=>setIdx(i)} aria-label={labels.photoOf[i]}><img src={photoSrc(id,i===0?1600:480)} alt={i===0?name:''} loading={i===0?'eager':'lazy'} fetchPriority={i===0?'high':'auto'}/></button>)}
  {n>1&&<button type="button" className="ws-gallery-all" onClick={()=>setIdx(0)}><Images/>{labels.gallery} · {labels.count}</button>}
 </div>
 {idx!==null&&<div className="ws-lightbox" role="dialog" aria-modal="true" aria-label={labels.gallery} onClick={e=>{if(e.target===e.currentTarget)setIdx(null)}}>
  <button type="button" className="ws-lb-close" aria-label={labels.close} onClick={()=>setIdx(null)}><X/></button>
  {n>1&&<button type="button" className="ws-lb-nav prev" aria-label={labels.prev} onClick={()=>setIdx((idx-1+n)%n)}><ChevronLeft/></button>}
  <img src={photoSrc(photos[idx],1600)} alt={labels.photoOf[idx]}/>
  {n>1&&<button type="button" className="ws-lb-nav next" aria-label={labels.next} onClick={()=>setIdx((idx+1)%n)}><ChevronRight/></button>}
  <span className="ws-lb-count">{idx+1} / {n}</span>
 </div>}</>;
}
