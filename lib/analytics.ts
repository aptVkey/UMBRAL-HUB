/** Sessões do website em cada passo da reserva (Google Analytics 4), partilhado entre o servidor e a página. */
export const GA_FIRST_DAY="2020-01-01";
/**
 * Passos do funil de reserva do byumbral.com medidos no GA4, em sessões (visitas):
 * Page View (website) → Add to Cart (bookingstep1) → Initiate Checkout (bookingstep2) → Purchase. A compra final vem das vendas registadas no hub,
 * porque o GA4 perde conversões (cookies recusados / Consent Mode v2). O bookingstep3 do GA4 fica só para comparar.
 */
export const GA_STEPS=[
 {key:"sessions",label:"Page View",hint:"Todas as sessões no website (byumbral.com)"},
 {key:"step1",label:"Add to Cart",hint:"Sessões com a página byumbral.com/bookingstep1/",path:"/bookingstep1"},
 {key:"step2",label:"Initiate Checkout",hint:"Sessões com a página byumbral.com/bookingstep2/",path:"/bookingstep2"},
 {key:"step3",label:"Purchase (GA4)",hint:"Sessões com a página byumbral.com/bookingstep3/ — só para comparar com as vendas do hub",path:"/bookingstep3"},
] as const;
export type GaStepKey=typeof GA_STEPS[number]["key"];
export type GaFunnel=Record<GaStepKey,number>;
export type GaDay={day:string}&GaFunnel;
export const emptyFunnel=():GaFunnel=>({sessions:0,step1:0,step2:0,step3:0});
export const emptyGaDay=(day:string):GaDay=>({day,...emptyFunnel()});
/** Soma dos dias (as sessões somam bem: cada visita pertence a um dia). */
export function sumDays(days:GaDay[]):GaFunnel{
 const t=emptyFunnel();for(const d of days)for(const s of GA_STEPS)t[s.key]+=d[s.key]||0;return t;
}
