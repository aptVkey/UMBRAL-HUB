"use client";
import {useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {pt} from 'react-day-picker/locale';
import {Button} from '@/components/ui/button';
import {Calendar} from '@/components/ui/calendar';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {addDays,localDay,shortDay} from '@/lib/reservation';

const date=(iso:string)=>new Date(iso+'T00:00:00'),withYear=(iso:string)=>`${shortDay(iso)} ${iso.slice(0,4)}`;
/** Escolha de um intervalo: primeiro clique no dia inicial, segundo no final (incluído). Também se pode escolher só o início. */
export function RangePicker({from,to,max,onChange,onStart,startLabel,placeholder='Escolher datas',onClear}:{from:string,/** Último dia, incluído. Vazio é sem fim; com `from` também vazio, não há filtro. */to:string,/** Máximo de dias. */max:number,onChange:(from:string,to:string)=>void,/** Só o primeiro dia. */onStart:(from:string)=>void,startLabel:(day:string)=>string,placeholder?:string,onClear?:()=>void}){
 const [open,setOpen]=useState(false),[start,setStart]=useState(''),[months,setMonths]=useState(2),year=new Date().getFullYear();
 const toggle=(o:boolean)=>{if(o){setStart('');setMonths(window.matchMedia('(min-width:768px)').matches?2:1)}setOpen(o)};
 function pick(day:Date){const iso=localDay(day);if(!start){setStart(iso);return}setOpen(false);if(iso<start)onChange(iso,start);else onChange(start,iso)}
 return <Popover open={open} onOpenChange={toggle}><PopoverTrigger asChild><button type="button" className="range-trigger" aria-label={!from?placeholder:`Escolher datas. A ver ${to?`de ${withYear(from)} a ${withYear(to)}`:`a partir de ${withYear(from)}`}`}><CalendarDays size={17}/><span>{!from?placeholder:to?<>{shortDay(from)}<b> {from.slice(0,4)}</b> <i aria-hidden="true">→</i> {shortDay(to)}<b> {to.slice(0,4)}</b></>:`A partir de ${withYear(from)}`}</span></button></PopoverTrigger>
  <PopoverContent align="end" className="range-pop" collisionPadding={12}><Calendar autoFocus mode="range" locale={pt} weekStartsOn={1} numberOfMonths={months} showOutsideDays={false} captionLayout="dropdown" defaultMonth={from?date(from):new Date()} startMonth={new Date(year-3,0)} endMonth={new Date(year+3,11)}
    formatters={{formatMonthDropdown:d=>{const n=d.toLocaleDateString('pt-PT',{month:'long'});return n[0].toUpperCase()+n.slice(1)}}}
    selected={start?{from:date(start),to:date(start)}:from?{from:date(from),to:date(to||from)}:undefined} onSelect={(_,day)=>pick(day)} disabled={start?[{before:date(addDays(start,1-max))},{after:date(addDays(start,max-1))}]:undefined}/>
   <div className="range-foot" aria-live="polite">{start?<><span>Escolhe agora o último dia.</span><Button variant="outline" size="sm" onClick={()=>{setOpen(false);onStart(start)}}>{startLabel(shortDay(start))}</Button></>:<><span>Escolhe o primeiro dia.</span>{onClear&&from&&<Button variant="outline" size="sm" onClick={()=>{setOpen(false);onClear()}}>Limpar datas</Button>}</>}</div></PopoverContent></Popover>;
}
