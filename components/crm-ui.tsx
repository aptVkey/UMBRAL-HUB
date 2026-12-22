"use client";
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {hrCall} from '@/components/careers-jobs';
import {SEGMENT_COLOR,SEGMENT_LABEL,type Segment} from '@/lib/crm';
import {localDay,shortDay} from '@/lib/reservation';

/** Peças comuns aos ecrãs do CRM. */
export const call=hrCall,API='/api/crm/';
export const json=(method:string,body:unknown):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
export const msg=(e:unknown,f='Não foi possível concluir. Tenta novamente.')=>e instanceof Error&&e.message?e.message:f;
export const plural=(n:number,one:string,many:string)=>`${n.toLocaleString('pt-PT')} ${n===1?one:many}`;
export const pct=(n:number|null)=>n===null?'—':`${(n*100).toLocaleString('pt-PT',{maximumFractionDigits:n&&n<.1?1:0})}%`;
export const dec=(n:number|null,d=1)=>n===null?'—':n.toLocaleString('pt-PT',{minimumFractionDigits:d,maximumFractionDigits:d});
export const fullDay=(iso:string)=>`${shortDay(iso)} ${iso.slice(0,4)}`;
export const stamp=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
/** "há 3 meses", "daqui a 5 dias". */
export function ago(iso:string){
 const days=Math.round((Date.parse(localDay())-Date.parse(iso.slice(0,10)))/864e5),n=Math.abs(days);if(!n)return 'hoje';if(n===1)return days>0?'ontem':'amanhã';
 const t=n<31?`${n} dias`:n<365?(m=>`${m} ${m===1?'mês':'meses'}`)(Math.max(1,Math.round(n/30.4))):(y=>`${y} ${y===1?'ano':'anos'}`)(Math.floor(n/365));return days>0?`há ${t}`:`daqui a ${t}`;
}
export const initials=(name:string)=>{const w=name.trim().split(/\s+/);return ((w[0]?.[0]||'')+(w.length>1?w[w.length-1][0]:'')).toUpperCase()||'?'};
export function useLoad<T>(url:string){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState(''),turn=useRef(0);
 const load=useCallback(async()=>{const mine=++turn.current;setError('');try{const d=await call<T>(url);if(mine===turn.current)setData(d)}catch(e){if(mine===turn.current)setError(msg(e))}},[url]);
 useEffect(()=>{load()},[load]);
 return {data,error,load};
}
export const Failed=({error,retry}:{error:string,retry:()=>void})=><div className="error-banner" role="alert">{error}<Button variant="outline" onClick={retry}>Tentar novamente</Button></div>;
export const Loading=()=><div className="loading-list"><Skeleton className="h-28"/><Skeleton className="h-64"/></div>;
export function Sheet({title,sub,lead,extra,onClose,children,footer,className=''}:{title:string,sub:ReactNode,lead?:ReactNode,extra?:ReactNode,onClose:()=>void,children:ReactNode,footer?:ReactNode,className?:string}){
 return <Dialog open onOpenChange={v=>{if(!v)onClose()}}><DialogContent className={'em-dlg crm-dlg '+className} showCloseButton={false} onInteractOutside={e=>e.preventDefault()}>
  <header className="em-dlg-head">{lead}<div><DialogTitle>{title}</DialogTitle><DialogDescription asChild><div>{sub}</div></DialogDescription></div>{extra}<button type="button" className="ops-x" aria-label="Fechar" onClick={onClose}><X size={20}/></button></header>
  <div className="em-dlg-body">{children}</div>{footer&&<footer className="em-dlg-foot">{footer}</footer>}</DialogContent></Dialog>;
}
export function Confirm({title,text,action,danger,onOk,onClose}:{title:string,text:ReactNode,action:string,danger?:boolean,onOk:()=>void,onClose:()=>void}){
 return <AlertDialog open onOpenChange={v=>{if(!v)onClose()}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription asChild><div>{text}</div></AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className={danger?'ops-danger':undefined} onClick={onOk}>{action}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>;
}
export const Field=({label,help,wide,children}:{label:string,help?:string,wide?:boolean,children:ReactNode})=><label className={'em-field'+(wide?' wide':'')}><span>{label}</span>{children}{help&&<small>{help}</small>}</label>;
export const Pills=<T extends string>({value,options,label,onChange,disabled}:{value:T,options:readonly (readonly [T,ReactNode])[],label:string,onChange:(v:T)=>void,disabled?:boolean})=><div className="em-pills" role="group" aria-label={label}>{options.map(([k,l])=><button key={k} type="button" disabled={disabled} aria-pressed={value===k} onClick={()=>onChange(k)}>{l}</button>)}</div>;
export const Avatar=({name,big}:{name:string,big?:boolean})=><span className={'crm-avatar'+(big?' big':'')} aria-hidden="true">{initials(name)}</span>;
/** Etiqueta do segmento: a cor vai num ponto e o texto fica sempre legível. */
export const SegmentTag=({s}:{s:Segment})=><span className="crm-seg"><i style={{background:SEGMENT_COLOR[s]}}/>{SEGMENT_LABEL[s]}</span>;
export const Ring=({value,size=38}:{value:number,size?:number})=>{const r=15.5,c=2*Math.PI*r;return <span className="crm-ring" style={{width:size,height:size}} role="img" aria-label={`Perfil ${value}% completo`}><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r={r}/><circle cx="18" cy="18" r={r} className={value>=85?'ok':value>=50?'mid':'low'} strokeDasharray={`${c*value/100} ${c}`}/></svg><b>{value}</b></span>};
/** Barras horizontais com o número e a percentagem escritos ao lado. */
export function Bars({title,note,rows,total,empty='Ainda não há dados.',action}:{title:string,note?:string,rows:{key:string,label:ReactNode,n:number,extra?:string}[],total?:number,empty?:string,action?:ReactNode}){
 const sum=total??rows.reduce((a,r)=>a+r.n,0),max=Math.max(1,...rows.map(r=>r.n));
 return <section className="panel crm-card"><header><div><h2>{title}</h2>{note&&<p>{note}</p>}</div>{action}</header>{!rows.some(r=>r.n)?<p className="crm-none">{empty}</p>:<ul className="crm-bars">{rows.map(r=><li key={r.key}><div><span>{r.label}</span><span><b>{r.n.toLocaleString('pt-PT')}</b> {sum>0&&pct(r.n/sum)}{r.extra&&<> · {r.extra}</>}</span></div><i><i style={{width:`${r.n/max*100}%`}}/></i></li>)}</ul>}</section>;
}
