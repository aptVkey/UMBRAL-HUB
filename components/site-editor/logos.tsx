"use client";
import {ArrowLeft,ArrowRight,Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {ImageField} from '@/components/site-image-field';
import type {AboutContent} from '@/lib/site';

type Logo=AboutContent['logos'][number];
export const moveItem=<T,>(list:T[],from:number,to:number)=>{if(to<0||to>=list.length||from===to)return list;const n=[...list],[x]=n.splice(from,1);n.splice(to,0,x);return n};
/** Logótipos dos parceiros, pela ordem em que aparecem (4 por linha). */
export function LogosEditor({logos,onChange}:{logos:Logo[],onChange:(l:Logo[])=>void}){
 const set=(i:number,v:Partial<Logo>)=>onChange(logos.map((x,k)=>k===i?{...x,...v}:x));
 return <div className="se-sub"><h4>Logótipos <span>{logos.length}</span></h4>
  <div className="se-logos">{logos.map((l,i)=><div className="se-logo" key={i}>
   <ImageField compact label={l.name||`Logótipo ${i+1}`} value={l.image} fit="contain" ratio="5/2" onChange={v=>set(i,{image:v})}/>
   <Input aria-label={`Nome do logótipo ${i+1}`} placeholder="Nome do parceiro" value={l.name} maxLength={60} onChange={e=>set(i,{name:e.target.value})}/>
   <div className="se-logo-foot"><label title="Ocupa o espaço de dois logótipos"><input type="checkbox" checked={l.wide} onChange={e=>set(i,{wide:e.target.checked})}/> Largo</label>
    <button type="button" aria-label={`Mover ${l.name||'logótipo'} para trás`} disabled={i===0} onClick={()=>onChange(moveItem(logos,i,i-1))}><ArrowLeft/></button>
    <button type="button" aria-label={`Mover ${l.name||'logótipo'} para a frente`} disabled={i===logos.length-1} onClick={()=>onChange(moveItem(logos,i,i+1))}><ArrowRight/></button>
    <button type="button" aria-label={`Remover ${l.name||'logótipo'}`} onClick={()=>onChange(logos.filter((_,k)=>k!==i))}><Trash2/></button></div>
  </div>)}</div>
  {logos.length<24&&<Button variant="outline" size="sm" onClick={()=>onChange([...logos,{image:'',name:'',wide:false}])}><Plus/> Adicionar logótipo</Button>}
 </div>;
}
