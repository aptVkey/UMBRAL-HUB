import {MapPin,Users} from 'lucide-react';
import {photoSrc} from './links';
export type CardData={slug:string,href:string,name:string,city:string,region:string,category:string,categoryLabel:string,priceLevel:string,capacity:number,capacityLabel:string,highlights:string[],cover:string|null,tagline:string,breakfast:boolean};

export const Pin=()=><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>;
export const Person=()=><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>;
export const Go=()=><svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="15" fill="#fff"/><path d="M11 19 19 11M12.5 11H19v6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const Cup=()=><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 6h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V6zm14 1h1.5a2.5 2.5 0 0 1 0 5H17v-1.6h1.5a.9.9 0 0 0 0-1.8H17V7zM2 19h17v2H2z"/></svg>;

/** Cartão de alojamento do site atual (Oportunidades e lista): chips sobre a foto, nome, localidade e "+ Info". */
export function UmbralCard({c,info,guestsLabel,breakfastLabel,tabIndex,draggable,deal,dealKey}:{c:CardData,info:string,guestsLabel?:string,breakfastLabel?:string,tabIndex?:number,draggable?:boolean,deal?:string,dealKey?:string}){
 return <a className="ws-opp-card" href={c.href} tabIndex={tabIndex} data-deal={dealKey}>
  <div className="ws-opp-img">
   {c.cover?<img src={photoSrc(c.cover,480)} alt="" loading="lazy" draggable={draggable}/>:<span/>}
   <div className="ws-opp-chips"><span>{c.priceLevel&&<b>{c.priceLevel}</b>}{c.categoryLabel&&<b>{c.categoryLabel}</b>}</span>
    <span>{c.breakfast&&breakfastLabel&&<b title={breakfastLabel} aria-label={breakfastLabel}><Cup/></b>}{c.capacity>0&&<b aria-label={guestsLabel||String(c.capacity)}>{c.capacity}<Person/></b>}</span></div>
   {deal&&<b className="ws-opp-deal">{deal}</b>}
  </div>
  <div className="ws-opp-body">
   <div><h3>{c.name}</h3><p><Pin/>{c.city}</p></div>
   <span className="ws-opp-info">+ {info}<Go/></span>
  </div>
 </a>;
}

export function PropertyCard({c}:{c:CardData}){
 return <a className="ws-card" href={c.href}>
  <div className="ws-card-img">{c.cover?<img src={photoSrc(c.cover,480)} alt="" loading="lazy"/>:<span/>}{c.priceLevel&&<b className="ws-price">{c.priceLevel}</b>}</div>
  <div className="ws-card-body">
   <div className="ws-card-meta">{c.categoryLabel&&<span>{c.categoryLabel}</span>}{c.capacity>0&&<span><Users/>{c.capacityLabel}</span>}</div>
   <h3>{c.name}</h3>
   <p className="ws-card-city"><MapPin/>{c.city}</p>
  </div>
 </a>;
}
