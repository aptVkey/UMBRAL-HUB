/** Tráfego do website vindo do Google Analytics 4 (um registo por dia), partilhado entre o servidor e a página. */
export const GA_FIRST_DAY="2020-01-01";
/** Passos do funil de compra, pelos eventos recomendados de e-commerce do GA4. */
export const GA_EVENTS=[
 {key:"views",event:"view_item",label:"Viram um alojamento"},
 {key:"carts",event:"add_to_cart",label:"Adicionaram ao carrinho"},
 {key:"checkouts",event:"begin_checkout",label:"Iniciaram o checkout"},
 {key:"purchases",event:"purchase",label:"Compraram"},
] as const;
export type GaEventKey=typeof GA_EVENTS[number]["key"];
export type GaDay={day:string,sessions:number,users:number,revenue:number,channels:Record<string,number>}&Record<GaEventKey,number>;
export const emptyGaDay=(day:string):GaDay=>({day,sessions:0,users:0,views:0,carts:0,checkouts:0,purchases:0,revenue:0,channels:{}});

export type GaTotals=Omit<GaDay,"day">&{days:number};
export function gaTotals(days:GaDay[]):GaTotals{
 const t:GaTotals={...emptyGaDay(""),days:days.length};delete (t as Partial<GaDay>).day;
 for(const d of days){
  t.sessions+=d.sessions;t.users+=d.users;t.revenue+=d.revenue;for(const e of GA_EVENTS)t[e.key]+=d[e.key];
  for(const [k,v] of Object.entries(d.channels))t.channels[k]=(t.channels[k]||0)+v;
 }
 return t;
}

/** Nomes dos grupos de canais predefinidos do GA4 (a API devolve-os em inglês). */
const CHANNEL_LABELS:Record<string,string>={
 "Organic Search":"Pesquisa orgânica","Paid Search":"Pesquisa paga","Direct":"Direto","Organic Social":"Social orgânico","Paid Social":"Social pago",
 "Referral":"Referências","Email":"Email","Unassigned":"Não atribuído","Display":"Display","Paid Video":"Vídeo pago","Organic Video":"Vídeo orgânico",
 "Paid Shopping":"Shopping pago","Organic Shopping":"Shopping orgânico","Cross-network":"Várias redes (PMax)","Affiliates":"Afiliados","Paid Other":"Outros pagos",
 "Audio":"Áudio","AI Assistant":"Assistentes de IA","SMS":"SMS","Mobile Push Notifications":"Notificações push","(other)":"Outros",
};
export const channelLabel=(k:string)=>CHANNEL_LABELS[k]||k;
/** Canais ordenados do maior para o menor; acima de `max` juntam-se em "Outros". */
export function topChannels(channels:Record<string,number>,max=6){
 const list=Object.entries(channels).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]);
 if(list.length<=max)return list.map(([k,v])=>({key:k,label:channelLabel(k),value:v}));
 const rest=list.slice(max-1).reduce((n,[,v])=>n+v,0);
 return [...list.slice(0,max-1).map(([k,v])=>({key:k,label:channelLabel(k),value:v})),{key:"__rest",label:"Outros",value:rest}];
}
