'use client';
import {useMemo,useState} from 'react';
import {SlidersHorizontal,X} from 'lucide-react';
import {PropertyCard,type CardData} from './card';
export type ListingLabels={filters:string,type:string,price:string,guests:string,amenities:string,region:string,all:string,any:string,clear:string,noResults:string,results:string[]};
type Opt={value:string,label:string};
/** Lista de alojamentos com filtros (tipo, região, preço, hóspedes e comodidades), tudo no browser. */
export function Listing({cards,labels,types,regions,prices,highlights,showRegion}:{cards:CardData[],labels:ListingLabels,types:Opt[],regions:Opt[],prices:string[],highlights:Opt[],showRegion:boolean}){
 const [type,setType]=useState(''),[region,setRegion]=useState(''),[price,setPrice]=useState(''),[guests,setGuests]=useState(0),[hl,setHl]=useState<string[]>([]),[open,setOpen]=useState(false);
 const list=useMemo(()=>cards.filter(c=>(!type||c.category===type)&&(!region||c.region===region)&&(!price||c.priceLevel===price)&&(!guests||c.capacity>=guests)&&hl.every(h=>c.highlights.includes(h))),[cards,type,region,price,guests,hl]);
 const active=!!(type||region||price||guests||hl.length);
 const clear=()=>{setType('');setRegion('');setPrice('');setGuests(0);setHl([])};
 const maxGuests=Math.max(2,...cards.map(c=>c.capacity));
 return <div className="ws-listing">
  <div className="ws-filterbar">
   <button type="button" className="ws-filter-toggle" aria-expanded={open} onClick={()=>setOpen(o=>!o)}><SlidersHorizontal/>{labels.filters}{active&&<span className="ws-dot"/>}</button>
   <span className="ws-count" aria-live="polite">{labels.results[list.length]??''}</span>
   {active&&<button type="button" className="ws-clear" onClick={clear}><X/>{labels.clear}</button>}
  </div>
  <div className={'ws-filters'+(open?' open':'')}>
   {showRegion&&<label><span>{labels.region}</span><select value={region} onChange={e=>setRegion(e.target.value)}><option value="">{labels.all}</option>{regions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
   <label><span>{labels.type}</span><select value={type} onChange={e=>setType(e.target.value)}><option value="">{labels.all}</option>{types.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
   {prices.length>1&&<label><span>{labels.price}</span><select value={price} onChange={e=>setPrice(e.target.value)}><option value="">{labels.any}</option>{prices.map(p=><option key={p} value={p}>{p}</option>)}</select></label>}
   <label><span>{labels.guests}</span><select value={guests} onChange={e=>setGuests(Number(e.target.value))}><option value={0}>{labels.any}</option>{Array.from({length:maxGuests-1},(_,i)=>i+2).map(n=><option key={n} value={n}>{n}+</option>)}</select></label>
   <fieldset><legend>{labels.amenities}</legend><div className="ws-chips">{highlights.map(o=>{const on=hl.includes(o.value);return <button type="button" key={o.value} aria-pressed={on} className={on?'on':''} onClick={()=>setHl(h=>on?h.filter(x=>x!==o.value):[...h,o.value])}>{o.label}</button>})}</div></fieldset>
  </div>
  {list.length?<div className="ws-grid">{list.map(c=><PropertyCard key={c.slug} c={c}/>)}</div>:<p className="ws-empty">{labels.noResults}</p>}
 </div>;
}
