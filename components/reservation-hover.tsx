"use client";
import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {BedDouble,CalendarDays,Tag,Users} from 'lucide-react';
import {euro} from '@/lib/collab';
import {nightsBetween,peopleLabel,shortDay,STATUS_LABEL,type SlimReservation} from '@/lib/reservation';

/** Identifica no mapa a estadia a que um dia pertence. */
export const hoverKey=(r:SlimReservation)=>`${r.id}|${r.unitId}|${r.arrival}`;
/** Resumo da reserva ao passar o rato (ou ao navegar com o teclado). Há um só para o mapa todo, em vez de um por cada dia de cada quarto. */
export function ReservationHover({root,list,propertyName}:{root:RefObject<HTMLDivElement|null>,list:SlimReservation[],propertyName:(id:string)=>string}){
 const [at,setAt]=useState<{r:SlimReservation,box:DOMRect}|null>(null),card=useRef<HTMLDivElement>(null),data=useRef(list);data.current=list;
 useEffect(()=>{const el=root.current;if(!el)return;let timer:ReturnType<typeof setTimeout>|undefined,shown=false;
  const hide=()=>{clearTimeout(timer);shown=false;setAt(null)};
  const show=(target:EventTarget|null,wait:number)=>{const b=(target as HTMLElement|null)?.closest?.<HTMLElement>('[data-r]');clearTimeout(timer);if(!b)return hide();
   timer=setTimeout(()=>{const r=data.current.find(x=>hoverKey(x)===b.dataset.r);if(r&&b.isConnected){shown=true;setAt({r,box:b.getBoundingClientRect()})}},shown?0:wait)};
  // No telemóvel não há rato: o toque abre logo os detalhes.
  const over=(e:PointerEvent)=>{if(e.pointerType!=='touch')show(e.target,120)},focus=(e:FocusEvent)=>{if((e.target as HTMLElement).matches(':focus-visible'))show(e.target,0)},key=(e:KeyboardEvent)=>{if(e.key==='Escape')hide()};
  el.addEventListener('pointerover',over);el.addEventListener('pointerleave',hide);el.addEventListener('focusin',focus);el.addEventListener('focusout',hide);el.addEventListener('click',hide);el.addEventListener('scroll',hide,{passive:true});window.addEventListener('scroll',hide,{passive:true});document.addEventListener('keydown',key);
  return()=>{clearTimeout(timer);el.removeEventListener('pointerover',over);el.removeEventListener('pointerleave',hide);el.removeEventListener('focusin',focus);el.removeEventListener('focusout',hide);el.removeEventListener('click',hide);el.removeEventListener('scroll',hide);window.removeEventListener('scroll',hide);document.removeEventListener('keydown',key)}},[root]);
 // Por baixo do dia; por cima quando não cabe, e sem sair do ecrã.
 useLayoutEffect(()=>{const c=card.current;if(!c||!at)return;const {box}=at,h=c.offsetHeight,w=c.offsetWidth;
  c.style.left=`${Math.max(10,Math.min(box.left+box.width/2-w/2,document.documentElement.clientWidth-w-10))}px`;c.style.top=`${box.bottom+8+h>window.innerHeight-8&&box.top-h-8>8?box.top-h-8:box.bottom+8}px`},[at]);
 if(!at)return null;const {r}=at,nights=nightsBetween(r.arrival,r.departure),more=r.rooms-1;
 return createPortal(<div ref={card} className="rsv-hover" role="tooltip"><header><div><strong>{r.guest}</strong><small>Reserva #{r.number}</small></div><em className={'rsv-status s-'+r.status}>{STATUS_LABEL[r.status]}</em></header>
  <ul><li><CalendarDays size={15}/><span>{shortDay(r.arrival)} a {shortDay(r.departure)} · {nights} {nights===1?'noite':'noites'}</span></li><li><BedDouble size={15}/><span>{propertyName(r.propertyId)}, {r.unitNumber}{more>0&&<small>e mais {more} {more===1?'quarto':'quartos'} na mesma reserva</small>}</span></li><li><Users size={15}/><span>{peopleLabel(r.adults,r.children)}</span></li>{r.channel&&<li><Tag size={15}/><span>{r.channel}</span></li>}</ul>
  <footer><span>Valor total</span><strong>{r.totalCents==null?'Por indicar':euro(r.totalCents,2)}</strong></footer></div>,document.body);
}
