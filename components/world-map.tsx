"use client";
import {useMemo,useState,type MouseEvent} from 'react';
import world from '@/lib/world-map.json';
import {countryName} from '@/lib/reservation';

type Shape={d:string,/** Centro do maior território. */c:number[],/** País tão pequeno que precisa de um ponto para se ver. */s?:number};
const shapes=Object.entries(world.countries as Record<string,Shape>);
export type MapRow={country:string,people:number,lines:string[]};
/** Países pintados pelo número de hóspedes. A escala é a raiz quadrada, para o país com mais hóspedes não apagar os outros. */
export default function WorldMap({rows,europe}:{rows:MapRow[],europe:boolean}){
 const [tip,setTip]=useState<{code:string,x:number,y:number,flip:boolean}|null>(null),data=useMemo(()=>new Map(rows.map(r=>[r.country,r])),[rows]),max=Math.max(1,...rows.map(r=>r.people));
 const fill=(code:string)=>{const r=data.get(code);return r?.people?`color-mix(in srgb,#0b5f66 ${Math.round(12+88*Math.sqrt(r.people/max))}%,#d3eff0)`:undefined};
 const move=(e:MouseEvent<HTMLDivElement>)=>{const code=(e.target as Element).getAttribute('data-c');if(!code){setTip(null);return}const b=e.currentTarget.getBoundingClientRect(),x=e.clientX-b.left;setTip({code,x,y:e.clientY-b.top,flip:x>b.width/2})};
 const hit=tip&&data.get(tip.code),dots=shapes.filter(([c,s])=>s.s&&data.get(c)?.people);
 return <div className="rep-map" onMouseMove={move} onMouseLeave={()=>setTip(null)}>
  <svg viewBox={europe?'470 36 110 102':`0 0 ${world.width} ${world.height}`} role="img" aria-label={`Mapa ${europe?'da Europa':'do mundo'} com o número de hóspedes por país. Os mesmos dados estão na tabela abaixo.`}>
   {shapes.map(([c,s])=><path key={c} d={s.d} data-c={c} className={tip?.code===c?'on':undefined} style={{fill:fill(c)}}/>)}
   {dots.map(([c,s])=><circle key={c} cx={s.c[0]} cy={s.c[1]} r={europe?1:2.6} data-c={c} style={{fill:fill(c)}}/>)}
  </svg>
  {tip&&<div className="rep-tip" style={{top:tip.y+14,...(tip.flip?{right:`calc(100% - ${tip.x-12}px)`}:{left:tip.x+14})}}><strong>{countryName(tip.code)}</strong>{hit?hit.lines.map(l=><span key={l}>{l}</span>):<span>Sem hóspedes neste período</span>}</div>}
 </div>;
}
