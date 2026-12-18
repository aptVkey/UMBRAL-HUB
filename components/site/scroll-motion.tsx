'use client';
import {useEffect,useRef} from 'react';
/**
 * Movimento ligado ao scroll, como no site atual: o selo "Stay Local" roda e a distinção da Booking sobe devagar.
 * Respeita "reduzir movimento" do sistema.
 */
export function ScrollMotion({kind,className,children}:{kind:'spin'|'float',className?:string,children:React.ReactNode}){
 const el=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const n=el.current;if(!n||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  let raf=0;
  const tick=()=>{raf=0;const b=n.getBoundingClientRect(),vh=innerHeight;const p=Math.min(1,Math.max(0,(vh-b.top)/(vh+b.height)));
   n.style.transform=kind==='spin'?`rotate(${Math.round(p*360)}deg)`:`translateY(${Math.round((.5-p)*80)}px)`};
  const on=()=>{if(!raf)raf=requestAnimationFrame(tick)};
  tick();addEventListener('scroll',on,{passive:true});addEventListener('resize',on);
  return ()=>{removeEventListener('scroll',on);removeEventListener('resize',on);if(raf)cancelAnimationFrame(raf)};
 },[kind]);
 return <div ref={el} className={className}>{children}</div>;
}
