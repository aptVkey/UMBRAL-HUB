'use client';
import {useId,useMemo,useState} from 'react';
import {UmbralCard,type CardData} from './card';
export type ListingLabels={filterBy:string,name:string,search:string,location:string,type:string,price:string,capacity:string,guestsPh:string,amenities:string,more:string,less:string,expand:string,clear:string,noResults:string,results:string[],info:string,guests:string[],breakfast:string,title:string};
type Opt={value:string,label:string};
type RegionOpt=Opt&{cities:string[]};
const AMENITIES_SHOWN=4;

const toggle=(set:string[],v:string)=>set.includes(v)?set.filter(x=>x!==v):[...set,v];

/** Lista de alojamentos com a barra de filtros à esquerda, como no site atual (nome, localização em árvore, tipo, preço, capacidade, comodidades). Filtra no browser. */
export function Listing({cards,labels,types,regions,prices,highlights}:{cards:CardData[],labels:ListingLabels,types:Opt[],regions:RegionOpt[],prices:string[],highlights:Opt[]}){
 const id=useId();
 const [q,setQ]=useState(''),[regs,setRegs]=useState<string[]>([]),[cities,setCities]=useState<string[]>([]),[tys,setTys]=useState<string[]>([]),[prs,setPrs]=useState<string[]>([]),[guests,setGuests]=useState(0),[hl,setHl]=useState<string[]>([]);
 const [open,setOpen]=useState<string[]>([]),[more,setMore]=useState(false),[shown,setShown]=useState(false);
 const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const list=useMemo(()=>cards.filter(c=>(!q||norm(c.name).includes(norm(q)))
  &&(!regs.length&&!cities.length||regs.includes(c.region)||cities.includes(c.city))
  &&(!tys.length||tys.includes(c.category))&&(!prs.length||prs.includes(c.priceLevel))
  &&(!guests||c.capacity>=guests)&&hl.every(h=>c.highlights.includes(h))),[cards,q,regs,cities,tys,prs,guests,hl]);
 const active=!!(q||regs.length||cities.length||tys.length||prs.length||guests||hl.length);
 const clear=()=>{setQ('');setRegs([]);setCities([]);setTys([]);setPrs([]);setGuests(0);setHl([])};
 const maxGuests=Math.max(1,...cards.map(c=>c.capacity));
 const flatCities=regions.length===1?regions[0].cities:[];
 const check=(key:string,label:string,on:boolean,onChange:()=>void)=><label key={key} className="ws-lf-check"><input type="checkbox" checked={on} onChange={onChange}/><span>{label}</span></label>;
 const amen=more?highlights:highlights.slice(0,AMENITIES_SHOWN);
 return <div className="ws-lf">
  <aside className="ws-lf-side" aria-label={labels.filterBy}>
   <p className="ws-lf-bar" aria-hidden="true">{labels.filterBy}</p>
   <button type="button" className="ws-lf-toggle" aria-expanded={shown} aria-controls={`${id}-f`} onClick={()=>setShown(v=>!v)}>{labels.filterBy}{active&&<span className="ws-dot"/>}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M0 0h10L5 6z" fill="currentColor"/></svg></button>
   <div id={`${id}-f`} className={'ws-lf-body'+(shown?' open':'')}>
    <div className="ws-lf-group"><label className="ws-lf-h" htmlFor={`${id}-q`}>{labels.name}</label><input id={`${id}-q`} type="search" className="ws-lf-input" placeholder={labels.search} value={q} onChange={e=>setQ(e.target.value)}/></div>
    {(regions.length>1||flatCities.length>1)&&<fieldset className="ws-lf-group"><legend className="ws-lf-h">{labels.location}</legend>
     {regions.length>1?regions.map(r=>{const has=r.cities.length>1,isOpen=open.includes(r.value);return <div key={r.value} className="ws-lf-tree">
      {has?<button type="button" className="ws-lf-plus" aria-expanded={isOpen} aria-label={`${labels.expand}: ${r.label}`} onClick={()=>setOpen(o=>toggle(o,r.value))}>{isOpen?'−':'+'}</button>:<span className="ws-lf-plus"/>}
      {check(r.value,r.label,regs.includes(r.value),()=>setRegs(x=>toggle(x,r.value)))}
      {has&&isOpen&&<div className="ws-lf-kids">{r.cities.map(ci=>check(ci,ci,cities.includes(ci)||regs.includes(r.value),()=>{if(regs.includes(r.value)){setRegs(x=>x.filter(v=>v!==r.value));setCities(x=>[...x.filter(v=>!r.cities.includes(v)),...r.cities.filter(v=>v!==ci)])}else setCities(x=>toggle(x,ci))}))}</div>}
     </div>}):flatCities.map(ci=>check(ci,ci,cities.includes(ci),()=>setCities(x=>toggle(x,ci))))}
    </fieldset>}
    {types.length>1&&<fieldset className="ws-lf-group"><legend className="ws-lf-h">{labels.type}</legend>{types.map(o=>check(o.value,o.label,tys.includes(o.value),()=>setTys(x=>toggle(x,o.value))))}</fieldset>}
    {prices.length>1&&<fieldset className="ws-lf-group"><legend className="ws-lf-h">{labels.price}</legend>{prices.map(p=>check(p,p,prs.includes(p),()=>setPrs(x=>toggle(x,p))))}</fieldset>}
    <div className="ws-lf-group"><label className="ws-lf-h" htmlFor={`${id}-g`}>{labels.capacity}</label><select id={`${id}-g`} className="ws-lf-select" value={guests} onChange={e=>setGuests(Number(e.target.value))}><option value={0}>{labels.guestsPh}</option>{Array.from({length:maxGuests},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></div>
    {highlights.length>0&&<fieldset className="ws-lf-group"><legend className="ws-lf-h">{labels.amenities}</legend>{amen.map(o=>check(o.value,o.label,hl.includes(o.value),()=>setHl(x=>toggle(x,o.value))))}
     {highlights.length>AMENITIES_SHOWN&&<button type="button" className="ws-lf-more" aria-expanded={more} onClick={()=>setMore(m=>!m)}>{more?labels.less:labels.more}</button>}</fieldset>}
    {active&&<button type="button" className="ws-lf-clear" onClick={clear}>{labels.clear}</button>}
   </div>
  </aside>
  <div className="ws-lf-main">
   {labels.title&&<h1 className="ws-sr">{labels.title}</h1>}
   <p className="ws-sr" aria-live="polite">{labels.results[list.length]??''}</p>
   {list.length?<div className="ws-lf-grid">{list.map(c=><UmbralCard key={c.slug} c={c} info={labels.info} guestsLabel={labels.guests[c.capacity]} breakfastLabel={labels.breakfast}/>)}</div>
    :<div className="ws-lf-empty"><p>{labels.noResults}</p>{active&&<button type="button" className="ws-lf-clear" onClick={clear}>{labels.clear}</button>}</div>}
  </div>
 </div>;
}
