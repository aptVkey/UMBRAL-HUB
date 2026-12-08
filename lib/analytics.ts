/** Sessões do website em cada passo da reserva (Google Analytics 4), partilhado entre o servidor e a página. */
export const GA_FIRST_DAY="2020-01-01";
/**
 * Passos do funil de reserva do byumbral.com medidos no GA4, em sessões (visitas):
 * website → bookingstep1 → bookingstep2 → dados de pagamento. A compra final vem das vendas registadas no hub,
 * porque o GA4 perde conversões (cookies recusados / Consent Mode v2). O bookingstep3 do GA4 fica só para comparar.
 */
export const GA_STEPS=[
 {key:"sessions",label:"Sessões no website",hint:"Todas as visitas ao website"},
 {key:"step1",label:"Viram o alojamento",hint:"Sessões com a página /bookingstep1/",path:"/bookingstep1"},
 {key:"step2",label:"Iniciaram o checkout",hint:"Sessões com a página /bookingstep2/ (clicaram em Reservar)",path:"/bookingstep2"},
 {key:"payment",label:"Preencheram os dados de pagamento",hint:"Sessões com o formulário do bookingstep2 (add_payment_info)",event:"add_payment_info"},
 {key:"step3",label:"Chegaram ao bookingstep3 (GA4)",hint:"Só para comparar com as vendas reais",path:"/bookingstep3"},
] as const;
export type GaStepKey=typeof GA_STEPS[number]["key"];
export type GaFunnel=Record<GaStepKey,number>;
export type GaDay={day:string}&GaFunnel;
export const emptyFunnel=():GaFunnel=>({sessions:0,step1:0,step2:0,payment:0,step3:0});
export const emptyGaDay=(day:string):GaDay=>({day,...emptyFunnel()});
/** Soma dos dias (as sessões somam bem: cada visita pertence a um dia). */
export function sumDays(days:GaDay[]):GaFunnel{
 const t=emptyFunnel();for(const d of days)for(const s of GA_STEPS)t[s.key]+=d[s.key]||0;return t;
}
