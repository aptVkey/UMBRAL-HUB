'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,ChevronLeft,ChevronRight,MapPin,User} from 'lucide-react';
import {photoSrc} from './links';
import type {CardData} from './card';

type Labels={kicker:string,title:string,seeAll:string,seeAllHref:string,prev:string,next:string,info:string,guests:(n:number)=>string};

/** "Oportunidades" da página inicial: separadores por região e carrossel de alojamentos. */
export function Opportunities({cards,regions,labels}:{cards:CardData[],regions:{key:string,label:string}[],labels:Omit<Labels,'guests'>&{guests:string[]}}){
 const tabs=regions.filter(r=>cards.some(c=>c.region===r.key));
 const [region,setRegion]=useState(tabs[0]?.key||'');
 const list=cards.filter(c=>!region||c.region===region);
 const track=useRef<HTMLDivElement>(null);
 const [edge,setEdge]=useState({start:true,end:false});
 const update=()=>{const el=track.current;if(!el)return;setEdge({start:el.scrollLeft<=4,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-4})};
 useEffect(()=>{const el=track.current;if(!el)return;el.scrollTo({left:0});update();const ro=new ResizeObserver(update);ro.observe(el);return ()=>ro.disconnect()},[region]);
 const go=(dir:1|-1)=>{const el=track.current;if(!el)return;const card=el.querySelector<HTMLElement>('.ws-opp-card');const step=card?card.offsetWidth+parseFloat(getComputedStyle(el).columnGap||'0'):el.clientWidth;el.scrollBy({left:dir*step,behavior:'smooth'})};
 return <div className="ws-opp">
  <div className="ws-opp-head"><p className="ws-kicker">{labels.kicker}</p><h2>{labels.title}</h2></div>
  {tabs.length>1&&<div className="ws-opp-tabs" role="tablist">{tabs.map(r=><button key={r.key} type="button" role="tab" aria-selected={r.key===region} onClick={()=>setRegion(r.key)}>{r.label}</button>)}</div>}
  <div className="ws-opp-track" ref={track} onScroll={update} role="tabpanel">
   {list.map(c=><a key={c.slug} className="ws-opp-card" href={c.href}>
    <div className="ws-opp-img">
     {c.cover?<img src={photoSrc(c.cover,480)} alt="" loading="lazy"/>:<span/>}
     <div className="ws-opp-chips">{c.priceLevel&&<b>{c.priceLevel}</b>}{c.categoryLabel&&<b>{c.categoryLabel}</b>}</div>
     {c.capacity>0&&<b className="ws-opp-cap" aria-label={labels.guests[c.capacity]||String(c.capacity)}>{c.capacity}<User/></b>}
    </div>
    <div className="ws-opp-body">
     <div><h3>{c.name}</h3><p><MapPin/>{c.city}</p></div>
     <span className="ws-opp-info">+ {labels.info}<i><ArrowUpRight/></i></span>
    </div>
   </a>)}
  </div>
  <div className="ws-opp-foot">
   <div className="ws-opp-arrows"><button type="button" onClick={()=>go(-1)} disabled={edge.start} aria-label={labels.prev}><ChevronLeft/></button><button type="button" onClick={()=>go(1)} disabled={edge.end} aria-label={labels.next}><ChevronRight/></button></div>
   <a className="ws-link" href={labels.seeAllHref}>{labels.seeAll}<ChevronRight/></a>
  </div>
 </div>;
}
