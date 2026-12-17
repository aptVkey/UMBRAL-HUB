import {MapPin,Users} from 'lucide-react';
import {photoSrc} from './links';
export type CardData={slug:string,href:string,name:string,city:string,region:string,category:string,categoryLabel:string,priceLevel:string,capacity:number,capacityLabel:string,highlights:string[],cover:string|null,tagline:string};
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
