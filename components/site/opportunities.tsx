'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {UmbralCard,type CardData} from './card';

type Labels={kicker:string,title:string,prev:string,next:string,info:string,guests:string[]};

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
     <UmbralCard c={c} info={labels.info} guestsLabel={labels.guests[c.capacity]} tabIndex={real?undefined:-1} draggable={false}/>
    </div>})}
   </div>
  </div>
  {n>1&&<div className="ws-opp-arrows"><button type="button" onClick={()=>go(-1)} aria-label={labels.prev}><Chevron dir="l"/></button><button type="button" onClick={()=>go(1)} aria-label={labels.next}><Chevron dir="r"/></button></div>}
 </div>;
}
