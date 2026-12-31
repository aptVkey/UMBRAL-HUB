/** Datas das landing pages, sem dependências: também corre no browser de quem visita o site. */
/** Meia-noite de Lisboa do dia pedido, em milissegundos (a mudança da hora é à 01:00, por isso a meia-noite nunca é ambígua). */
export function lisbonMidnight(iso:string):number{
 const utc=Date.parse(`${iso}T00:00:00Z`),hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(utc));
 return utc-hour*3600_000;
}
export const addDays=(iso:string,n:number)=>new Date(Date.parse(`${iso}T00:00:00Z`)+n*86400_000).toISOString().slice(0,10);
/** Início e fim em milissegundos: a campanha vale até ao último segundo do último dia. */
export const landingWindow=(l:{startDay:string,endDay:string})=>({start:l.startDay?lisbonMidnight(l.startDay):null,end:l.endDay?lisbonMidnight(addDays(l.endDay,1)):null});
export type CampaignState="soon"|"live"|"ended";
export const campaignState=(w:{start:number|null,end:number|null},now:number):CampaignState=>w.end!==null&&now>=w.end?"ended":w.start!==null&&now<w.start?"soon":"live";
export const lisbonToday=(now:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon"}).format(now);
/**
 * Estadia proposta a quem abre uma oferta: do primeiro dia possível até ao fim do período da campanha. Num período longo
 * (mais de uma semana) ou sem fim propõe 2 noites; o cliente muda as datas na página da reserva. null: o período já passou.
 */
export function dealStay(from:string,to:string,today:string):{checkin:string,nights:number}|null{
 const checkin=from>today?from:today;if(!to)return {checkin,nights:2};
 const left=Math.round((Date.parse(to)-Date.parse(checkin))/86400_000);
 return left<1?null:{checkin,nights:left<=7?left:2};
}
/** Ajusta a estadia às noites livres: a primeira com a duração pedida ou, se não houver, a mais comprida. `free` são os dias com preço. */
export function freeStay(stay:{checkin:string,nights:number},to:string,free:Set<string>):{checkin:string,nights:number}{
 let best={checkin:stay.checkin,nights:0},start='',n=0;const limit=addDays(stay.checkin,45),end=to&&to<limit?to:limit;
 for(let d=stay.checkin;d<end;d=addDays(d,1)){if(!free.has(d)){n=0;continue}if(!n)start=d;n++;if(n>best.nights)best={checkin:start,nights:n};if(n>=stay.nights)break}
 return best.nights?best:stay;
}
/** Endereço da escolha do quarto (bookingstep1) com o pedido já preenchido, no formato da Mirai: 2 adultos, 1 quarto. */
export const stepUrl=(path:string,o:{hotel:string,token:string,stay:{checkin:string,nights:number},code:string,lang:string,chain:string})=>`${path}?${new URLSearchParams({chainSelectorValue:o.hotel,idtokenprovider:o.token,checkin:o.stay.checkin.split("-").reverse().join("/"),nights:String(o.stay.nights),parties:btoa(JSON.stringify([{adults:2,children:[]}])),...(o.code?{clientCode:o.code}:{}),currency:"EUR",idchain:o.chain,lang:o.lang,type:"chain",step:"1"})}`;
