'use client';
import {MIRAI_CHAIN_ID} from '@/lib/site';
import {addDays,campaignState,dealStay,freeStay,lisbonToday,stepUrl} from '@/lib/landing-time';

/** Oferta de um alojamento: `hotel` é o ID da Mirai e `token` o código interno (ver lib/mirai-server). */
export type Deal={property:string,hotel:string,token:string};
type Props={className:string,deals:Record<string,Deal>,start:number|null,end:number|null,stayFrom:string,stayTo:string,code:string,lang:string,stepHref:string,children:React.ReactNode};

/** Noites com preço no calendário público da Mirai (o mesmo da caixa de pesquisa), no mês da entrada e no seguinte. */
async function freeNights(token:string,checkin:string){
 const months=[...new Set([checkin.slice(0,7),addDays(`${checkin.slice(0,7)}-28`,7).slice(0,7)])],free=new Set<string>();
 await Promise.all(months.map(async m=>{try{
  const r=await fetch(`https://index-price.mirai.com/${token}/${m.slice(5)}${m.slice(0,4)}.json`,{signal:AbortSignal.timeout(1500)}),{prices}=await r.json() as {prices?:Record<string,unknown>};
  for(const [day,price] of Object.entries(prices||{}))if(Number(price)>0)free.add(day.split('/').reverse().join('-'));
 }catch{}}));
 return free;
}

/**
 * Cartões das ofertas. O endereço de cada cartão já leva à escolha do quarto com as datas da campanha; ao clicar, as datas
 * ajustam-se às noites ainda livres. Se entretanto a campanha acabou, abre a página do alojamento.
 */
export function DealGrid({className,deals,start,end,stayFrom,stayTo,code,lang,stepHref,children}:Props){
 async function onClick(e:React.MouseEvent){
  if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const deal=deals[(e.target as Element).closest<HTMLElement>('[data-deal]')?.dataset.deal||''];if(!deal)return;
  e.preventDefault();
  const now=Date.now(),base=dealStay(stayFrom,stayTo,lisbonToday(now));
  if(!base||campaignState({start,end},now)!=='live'){location.href=deal.property;return}
  const stay=freeStay(base,stayTo,await freeNights(deal.token,base.checkin));
  location.href=stepUrl(stepHref,{...deal,stay,code,lang,chain:MIRAI_CHAIN_ID});
 }
 return <div className={className} onClick={onClick}>{children}</div>;
}
