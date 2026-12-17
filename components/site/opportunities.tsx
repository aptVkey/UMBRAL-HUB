'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {photoSrc} from './links';
import type {CardData} from './card';

type Labels={kicker:string,title:string,prev:string,next:string,info:string,guests:string[]};

const Pin=()=><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>;
const Person=()=><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>;
const Go=()=><svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="15" fill="#fff"/><path d="M11 19 19 11M12.5 11H19v6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const Chevron=({dir}:{dir:'l'|'r'})=><svg viewBox="0 0 24 24" aria-hidden="true"><path d={dir==='l'?'M15 4 7 12l8 8':'m9 4 8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>;

/** Quantos cartões inteiros cabem, como no site atual (4 no computador). */
const perView=(w:number)=>w>=1280?4:w>=960?3:w>=640?2:1;

/** "Oportunidades": separadores por região e carrossel infinito de ponta a ponta do ecrã (réplica do byumbral.com). */
export function Opportunities({cards,regions,labels}:{cards:CardData[],regions:{key:string,label:string}[],labels:Labels}){
 const tabs=regions.filter(r=>cards.some(c=>c.region===r.key));
 const [region,setRegion]=useState(tabs[0]?.key||'');
 const list=cards.filter(c=>!region||c.region===region);
 const n=list.length;
 const loop=[...list,...list,...list];
 const box=useRef<HTMLDivElement>(null);
 const [width,setWidth]=useState(0);
 const [index,setIndex]=useState(0);
 const [anim,setAnim]=useState(false);
 const drag=useRef<{x:number,id:number}|null>(null);
 const [dx,setDx]=useState(0);
 useLayoutEffect(()=>{const el=box.current;if(!el)return;const set=()=>setWidth(el.clientWidth);set();const ro=new ResizeObserver(set);ro.observe(el);return ()=>ro.disconnect()},[]);
 useEffect(()=>{setAnim(false);setIndex(0)},[region]);
 const peek=width<640?24:40;
 const slide=width?(width-2*peek)/perView(width):0;
 const timer=useRef(0);
 const settle=()=>{window.clearTimeout(timer.current);setAnim(false);setIndex(i=>((i%n)+n)%n)};
 /** Avança/recua; no fim da animação volta à cópia do meio sem se notar (carrossel infinito). O temporizador cobre o caso de o evento da transição não chegar. */
 const go=(d:number)=>{if(n<1)return;setAnim(true);setIndex(i=>i+d);window.clearTimeout(timer.current);timer.current=window.setTimeout(settle,560)};
 useEffect(()=>()=>window.clearTimeout(timer.current),[]);
 const x=peek-(index+n)*slide+dx;
 return <div className="ws-opp">
  <div className="ws-opp-head"><p className="ws-opp-kicker">{labels.kicker}</p><h2>{labels.title}</h2></div>
  {tabs.length>1&&<div className="ws-opp-tabs" role="tablist">{tabs.map(r=><button key={r.key} type="button" role="tab" aria-selected={r.key===region} onClick={()=>setRegion(r.key)}>{r.label}</button>)}</div>}
  <div className="ws-opp-view" ref={box}
   onPointerDown={e=>{if(e.pointerType==='mouse')return;drag.current={x:e.clientX,id:e.pointerId}}}
   onPointerMove={e=>{if(drag.current&&drag.current.id===e.pointerId)setDx(e.clientX-drag.current.x)}}
   onPointerUp={()=>{if(!drag.current)return;const d=dx;drag.current=null;setDx(0);if(Math.abs(d)>40)go(d<0?1:-1)}}
   onPointerCancel={()=>{drag.current=null;setDx(0)}}>
   <div className="ws-opp-track" style={{transform:`translate3d(${x}px,0,0)`,transition:anim&&!dx?'transform .5s ease':'none',visibility:width?'visible':'hidden'}} onTransitionEnd={e=>{if(e.target===e.currentTarget)settle()}}>
    {loop.map((c,i)=>{const real=i>=n&&i<2*n;return <div key={i} className="ws-opp-slide" style={{width:slide||undefined}} aria-hidden={!real||undefined}>
     <a className="ws-opp-card" href={c.href} tabIndex={real?undefined:-1}>
      <div className="ws-opp-img">
       {c.cover?<img src={photoSrc(c.cover,480)} alt="" loading="lazy" draggable={false}/>:<span/>}
       <div className="ws-opp-chips"><span>{c.priceLevel&&<b>{c.priceLevel}</b>}{c.categoryLabel&&<b>{c.categoryLabel}</b>}</span>{c.capacity>0&&<b aria-label={labels.guests[c.capacity]||String(c.capacity)}>{c.capacity}<Person/></b>}</div>
      </div>
      <div className="ws-opp-body">
       <div><h3>{c.name}</h3><p><Pin/>{c.city}</p></div>
       <span className="ws-opp-info">+ {labels.info}<Go/></span>
      </div>
     </a>
    </div>})}
   </div>
  </div>
  {n>1&&<div className="ws-opp-arrows"><button type="button" onClick={()=>go(-1)} aria-label={labels.prev}><Chevron dir="l"/></button><button type="button" onClick={()=>go(1)} aria-label={labels.next}><Chevron dir="r"/></button></div>}
 </div>;
}
