/** Pessoas (utilizadores do GA4) em cada passo da reserva no website, partilhado entre o servidor e a página. */
export const GA_FIRST_DAY="2020-01-01";
/**
 * Passos do funil de reserva do byumbral.com. Cada passo conta pessoas (utilizadores únicos), não visitas:
 * entraram no website → bookingstep1 → bookingstep2 → preencheram o pagamento → bookingstep3.
 */
export const GA_STEPS=[
 {key:"users",label:"Entraram no website",hint:"Utilizadores do website"},
 {key:"step1",label:"Viram o alojamento",hint:"Página /bookingstep1/",path:"/bookingstep1"},
 {key:"step2",label:"Iniciaram o checkout",hint:"Página /bookingstep2/ (clicaram em Reservar)",path:"/bookingstep2"},
 {key:"payment",label:"Preencheram os dados de pagamento",hint:"Formulário do bookingstep2 (evento add_payment_info)",event:"add_payment_info"},
 {key:"step3",label:"Compraram",hint:"Página /bookingstep3/ (clicaram em Pague agora)",path:"/bookingstep3"},
] as const;
export type GaStepKey=typeof GA_STEPS[number]["key"];
export type GaFunnel=Record<GaStepKey,number>;
export type GaDay={day:string}&GaFunnel;
export const emptyFunnel=():GaFunnel=>({users:0,step1:0,step2:0,payment:0,step3:0});
export const emptyGaDay=(day:string):GaDay=>({day,...emptyFunnel()});
/** Soma dos dias. Atenção: quem volta noutro dia conta outra vez — para pessoas únicas do período usa-se o GA4 diretamente. */
export function sumDays(days:GaDay[]):GaFunnel{
 const t=emptyFunnel();for(const d of days)for(const s of GA_STEPS)t[s.key]+=d[s.key]||0;return t;
}
