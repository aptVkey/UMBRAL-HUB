'use client';
import {useRef,useState} from 'react';
import {ArrowRight,BedDouble,Church,ChevronLeft,ChevronRight,Coffee,MapPin,Plane,Star,Waves} from 'lucide-react';
import {fmtRating,type Near} from '@/lib/draft-format';
import {photoSrc} from '../links';

export type DraftCardData={slug:string,href:string,name:string,city:string,region:string,regionLabel:string,category:string,photos:string[],near:Near|null,sleeps:number,rooms:string,tags:{key:string,label:string}[],highlights:string[],breakfast:boolean,rating:{avg:number,count:number}|null};
export const NearIcon=({kind}:{kind:Near['kind']})=>kind==='b'?<Waves/>:kind==='s'?<Church/>:kind==='a'?<Plane/>:<MapPin/>;

/** Fotos do cartão: deslizam com o dedo, ou com as setas no computador, sem sair da lista. */
function Photos({c}:{c:DraftCardData}){
 const box=useRef<HTMLDivElement>(null),[i,setI]=useState(0),n=c.photos.length;
 const go=(to:number)=>{const el=box.current;if(el)el.scrollTo({left:((to+n)%n)*el.clientWidth,behavior:'smooth'})};
 return <div className="wd-photos">
  <div className="wd-track" ref={box} onScroll={e=>{const el=e.currentTarget;setI(Math.round(el.scrollLeft/Math.max(1,el.clientWidth)))}}>
   {c.photos.map((id,k)=><a key={id} href={c.href} tabIndex={-1} aria-hidden="true"><img src={photoSrc(id,480)} alt="" loading="lazy" draggable={false}/></a>)}
   {!n&&<a href={c.href} tabIndex={-1} aria-hidden="true"/>}
  </div>
  {c.category&&<span className="wd-chip">{c.category}</span>}
  {n>1&&<><button type="button" className="wd-nav prev" aria-label={`Foto anterior: ${c.name}`} onClick={()=>go(i-1)}><ChevronLeft/></button><button type="button" className="wd-nav next" aria-label={`Foto seguinte: ${c.name}`} onClick={()=>go(i+1)}><ChevronRight/></button>
   <span className="wd-dots" aria-hidden="true">{c.photos.map((id,k)=><i key={id} className={k===i?'on':undefined}/>)}</span></>}
 </div>;
}
/** Cartão proposto: responde logo a "onde fica, quantos cabem, o que tem e é bom?" antes de abrir a página. */
export function DraftCard({c}:{c:DraftCardData}){
 return <article className="wd-card">
  <Photos c={c}/>
  <div className="wd-body">
   <div className="wd-top"><p>{c.city}{c.regionLabel&&c.regionLabel!==c.city?`, ${c.regionLabel}`:''}</p>{c.rating&&<span className="wd-rate" aria-label={`${fmtRating(c.rating.avg)} em 5, ${c.rating.count} avaliações`}><Star/><b>{fmtRating(c.rating.avg)}</b> ({c.rating.count})</span>}</div>
   <h2><a href={c.href}>{c.name}</a></h2>
   {c.near&&<p className="wd-near"><NearIcon kind={c.near.kind}/><span><b>{c.near.label}</b> a {c.near.distance}</span></p>}
   <p className="wd-sleeps"><BedDouble/>{c.rooms}</p>
   {c.tags.length>0&&<ul className="wd-tags">{c.tags.map(t=><li key={t.key}>{t.key==='breakfast'?<Coffee/>:<img src={`/site-icons/${t.key}.svg`} alt="" width="20" height="20"/>}{t.label}</li>)}</ul>}
   <a className="wd-cta" href={`${c.href}#reservar`} aria-label={`Ver preços: ${c.name}`}>Ver preços<ArrowRight/></a>
  </div>
 </article>;
}
