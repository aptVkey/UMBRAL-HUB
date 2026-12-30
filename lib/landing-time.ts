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
