'use client';
import {useEffect,useState} from 'react';

export type AboutReview={author:string,property:string,href:string,body:string};

/** Avaliações reais no cartão sobre a imagem de "Quem somos": rodam sozinhas a cada 5 s, como no site atual. */
export function AboutReviews({reviews,label}:{reviews:AboutReview[],label:string}){
 const [i,setI]=useState(0);
 const [paused,setPaused]=useState(false);
 useEffect(()=>{
  if(reviews.length<2||paused)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const t=window.setInterval(()=>setI(x=>(x+1)%reviews.length),5000);
  return ()=>window.clearInterval(t);
 },[reviews.length,paused]);
 if(!reviews.length)return null;
 return <div className="ws-aboutrev" aria-roledescription="carousel" aria-label={label} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={()=>setPaused(false)}>
  <img className="ws-aboutrev-quote" src="/umbral-quote.png" alt="" width="64" height="64"/>
  <div className="ws-aboutrev-view">
   <div className="ws-aboutrev-track" style={{transform:`translateX(-${i*100}%)`}}>
    {reviews.map((r,k)=><figure key={k} className="ws-aboutrev-slide" aria-hidden={k!==i||undefined}>
     <figcaption><strong>{r.author}</strong><a href={r.href} tabIndex={k===i?undefined:-1}>{r.property}</a></figcaption>
     <blockquote lang="und">{r.body}</blockquote>
    </figure>)}
   </div>
  </div>
  {reviews.length>1&&<div className="ws-aboutrev-dots">{reviews.map((_,k)=><button key={k} type="button" aria-label={`${k+1}/${reviews.length}`} aria-current={k===i||undefined} onClick={()=>setI(k)}/>)}</div>}
 </div>;
}
