'use client';
import {useEffect,useState} from 'react';
import {Check,Copy} from 'lucide-react';
import {campaignState} from '@/lib/landing-time';

type Window={start:number|null,end:number|null,renderedAt:number};
/**
 * Hora atual, segundo a segundo. A página é servida já pronta (até 10 minutos depois de montada), por isso é o browser que
 * decide se a campanha ainda está no ar. A primeira apresentação usa a hora do servidor para coincidir com o que foi recebido.
 */
function useNow({start,end,renderedAt}:Window){
 const [now,setNow]=useState(renderedAt);
 useEffect(()=>{setNow(Date.now());if(start===null&&end===null)return;const t=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(t)},[start,end]);
 return now;
}
/** Envolve a página: quando a campanha termina, os descontos deixam de aparecer (ver .ws-lp[data-state] no CSS). */
export function Campaign({start,end,renderedAt,children}:Window&{children:React.ReactNode}){
 const now=useNow({start,end,renderedAt});
 return <div className="ws-lp" data-state={campaignState({start,end},now)}>{children}</div>;
}
/** Selo redondo com o desconto, como o "Stay Local" da marca. Quando a campanha termina, dá lugar ao aviso. */
export function CampaignOffer({start,end,renderedAt,discount,before,after,ended,endedText,seeAll,allHref}:Window&{discount:number,before:string,after:string,ended:string,endedText:string,seeAll:string,allHref:string}){
 const now=useNow({start,end,renderedAt});
 if(campaignState({start,end},now)==='ended')return <div className="ws-lp-ended" role="status"><strong>{ended}</strong><p>{endedText}</p><a href={allHref}>{seeAll}</a></div>;
 return discount>0?<p className="ws-lp-seal">{before&&<span>{before} </span>}<b>{discount}%</b><span> {after}</span></p>:null;
}
type Labels=Record<'ends'|'starts'|'day'|'days'|'code'|'copy'|'copied'|'until'|'from',string>&{units:string[]};
/** Contagem decrescente em números grandes e código promocional (que já vai preenchido na pesquisa). */
export function CampaignClock({start,end,renderedAt,showTimer,code,labels:t}:Window&{showTimer:boolean,code:string,labels:Labels}){
 const now=useNow({start,end,renderedAt}),state=campaignState({start,end},now),[copied,setCopied]=useState(false);
 const target=state==='soon'?start:end,left=Math.max(0,Math.floor(((target??now)-now)/1000)),days=Math.floor(left/86400),timer=state!=='ended'&&showTimer&&target!==null,shown=state==='live'?code:'';
 if(!timer&&!shown)return null;
 const parts=[...(days>0?[[String(days).padStart(2,'0'),days===1?t.day:t.days]]:[]),...[Math.floor(left/3600)%24,Math.floor(left/60)%60,left%60].map((n,i)=>[String(n).padStart(2,'0'),t.units[i]])];
 return <div className="ws-lp-meta">
  {timer&&<div className={`ws-lp-timer${days>99?' long':''}`}><p>{state==='soon'?t.starts:t.ends}<span className="ws-sr"> {state==='soon'?t.from:t.until}</span></p><div aria-hidden="true">{parts.map(([n,unit])=><span key={unit}><b>{[...n].map((d,i)=><i key={i}>{d}</i>)}</b><small>{unit}</small></span>)}</div></div>}
  {shown&&<button type="button" aria-label={`${t.copy}: ${shown}`} onClick={async()=>{try{await navigator.clipboard.writeText(shown);setCopied(true);window.setTimeout(()=>setCopied(false),2000)}catch{}}}><span>{copied?t.copied:t.code}</span><b>{shown}{copied?<Check/>:<Copy/>}</b></button>}
 </div>;
}
