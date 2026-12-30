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
type Labels=Record<'ends'|'starts'|'ended'|'endedText'|'days'|'hours'|'minutes'|'seconds'|'upTo'|'off'|'code'|'copy'|'copied'|'until'|'from'|'seeAll',string>;
/** Barra da capa: desconto, contagem decrescente e código promocional. */
export function CampaignBar({start,end,renderedAt,showTimer,discount,upTo,code,allHref,labels:t}:Window&{showTimer:boolean,discount:number,upTo:boolean,code:string,allHref:string,labels:Labels}){
 const now=useNow({start,end,renderedAt}),state=campaignState({start,end},now),[copied,setCopied]=useState(false);
 if(state==='ended')return <div className="ws-lp-ended" role="status"><strong>{t.ended}</strong><p>{t.endedText}</p><a className="ws-btn ws-btn-light" href={allHref}>{t.seeAll}</a></div>;
 const target=state==='soon'?start:end,left=Math.max(0,Math.floor(((target??now)-now)/1000)),timer=showTimer&&target!==null;
 const parts=[[Math.floor(left/86400),t.days],[Math.floor(left/3600)%24,t.hours],[Math.floor(left/60)%60,t.minutes],[left%60,t.seconds]] as const;
 const shownCode=state==='live'?code:'';
 if(!discount&&!timer&&!shownCode)return null;
 return <div className="ws-lp-bar">
  {discount>0&&<p className="ws-lp-off">{upTo&&<small>{t.upTo}</small>}<b>-{discount}%</b>{!upTo&&<small>{t.off}</small>}</p>}
  {timer&&<div className="ws-lp-timer"><p>{state==='soon'?t.starts:t.ends}<span className="ws-sr">: {state==='soon'?t.from:t.until}</span></p><div aria-hidden="true">{parts.map(([n,l])=><span key={l}><b>{String(n).padStart(2,'0')}</b><small>{l}</small></span>)}</div></div>}
  {shownCode&&<button type="button" className="ws-lp-code" aria-label={`${t.copy}: ${shownCode}`} onClick={async()=>{try{await navigator.clipboard.writeText(shownCode);setCopied(true);window.setTimeout(()=>setCopied(false),2000)}catch{}}}><small>{t.code}</small><b>{shownCode}{copied?<Check/>:<Copy/>}</b></button>}
 </div>;
}
