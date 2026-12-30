/**
 * Wallet dos afiliados: o afiliado recebe em crédito o mesmo valor de desconto que o cliente recebeu com o seu código.
 * O crédito de cada resultado fica pendente até ao dia do check-in; depois pode ser trocado por prémios do catálogo.
 * Partilhado entre o servidor, o hub e o link público do afiliado.
 */
import {z} from "zod";
/** Máximo por prémio e por ajuste: 1 000 000 de pontos, em centésimas. */
const MAX_POINTS_CENTS=100_000_000;

export const REWARD_CATEGORIES=[
 {id:"ferias",label:"Semanas de férias"},
 {id:"voucher",label:"Vouchers"},
 {id:"produto",label:"Produtos"},
] as const;
export type RewardCategory=typeof REWARD_CATEGORIES[number]["id"];
export const categoryLabel=(id:string)=>REWARD_CATEGORIES.find(c=>c.id===id)?.label||id;

export const REDEMPTION_STATUS={
 pendente:{label:"Pendente",hint:"À espera de aprovação da equipa Umbral"},
 aprovado:{label:"Aprovado",hint:"Aprovado; a equipa vai combinar a entrega"},
 entregue:{label:"Entregue",hint:"Prémio entregue"},
 recusado:{label:"Recusado",hint:"O valor voltou ao saldo"},
 cancelado:{label:"Cancelado",hint:"O valor voltou ao saldo"},
} as const;
export type RedemptionStatus=keyof typeof REDEMPTION_STATUS;
/** Estados que ocupam saldo (o valor já não pode ser usado noutro pedido). */
export const HOLDS_BALANCE:RedemptionStatus[]=["pendente","aprovado","entregue"];
/** Mudanças de estado que a equipa pode fazer. */
export const TRANSITIONS:Record<RedemptionStatus,RedemptionStatus[]>={pendente:["aprovado","recusado"],aprovado:["entregue","cancelado"],entregue:[],recusado:[],cancelado:[]};
export const ACTION_LABEL:Record<string,string>={aprovado:"Aprovar",recusado:"Recusar",entregue:"Marcar como entregue",cancelado:"Cancelar"};
/** Pedidos pendentes em simultâneo por afiliado (evita abusos no link público). */
export const MAX_PENDING=5;

/** Pontos de um resultado (em centésimas de ponto): desconto dado em € = receita × d ÷ (100 − d), porque a receita registada já tem o desconto aplicado. */
export function creditCents(revenueCents:number,pct:number|null){if(pct===null||!Number.isFinite(pct)||pct<=0||pct>=100)return 0;return Math.round(revenueCents*pct/(100-pct));}

export type Reward={id:string;name:string;category:RewardCategory;costCents:number;description:string;active:boolean};
/** Um cartão da loja: um prémio sozinho, ou vários valores do mesmo prémio ("Gift Card de 10 €", "Gift Card de 50 €"…). */
export type RewardGroup={key:string;title:string;options:{reward:Reward;label:string}[]};
/** Junta num só cartão os prémios com o mesmo nome e categoria que só mudam no valor em euros. Mantém a ordem recebida. */
export function groupRewards(list:Reward[]):RewardGroup[]{
 const out:RewardGroup[]=[],byKey=new Map<string,RewardGroup>();
 for(const reward of list){
  const m=/^(.*\S)\s+de\s+(\d[\d\s.]*(?:,\d{1,2})?)\s*€$/i.exec(reward.name.trim()),label=m?`${m[2].trim()} €`:"",key=m?`${reward.category}|${m[1].toLowerCase()}`:"";
  const found=key?byKey.get(key):undefined;
  if(found&&!found.options.some(o=>o.label===label)){found.options.push({reward,label});continue;}
  const group={key:reward.id,title:m?m[1]:reward.name,options:[{reward,label}]};
  out.push(group);if(key&&!found)byKey.set(key,group);
 }
 return out.map(g=>g.options.length>1?g:{...g,title:g.options[0].reward.name});
}
export type Redemption={id:string;ownerId:string;ownerName?:string;rewardId:string|null;rewardName:string;category:string;costCents:number;status:RedemptionStatus;affiliateNote:string;teamNote:string;createdAt:string;decidedAt:string|null;decidedBy:string|null};
export type Adjustment={id:string;amountCents:number;reason:string;createdAt:string;createdBy:string};
export type CreditLine={resultId:string;date:string;checkin:string;bookings:number;revenueCents:number;discountPct:number|null;creditCents:number;available:boolean};
export type WalletBalance={
 /** Pode ser usado agora. */
 availableCents:number;
 /** Ainda à espera do check-in. */
 pendingCents:number;nextCheckin:string|null;
 /** Ocupado por pedidos pendentes. */
 reservedCents:number;
 /** Aprovado ou entregue. */
 spentCents:number;
 /** Total ganho (disponível + pendente + ajustes). */
 earnedCents:number;adjustmentsCents:number;
};
export type Wallet={balance:WalletBalance;credits:CreditLine[];redemptions:Redemption[];adjustments:Adjustment[]};

export const rewardSchema=z.object({
 id:z.string().uuid(),
 name:z.string().trim().min(2,"Indica o nome do prémio.").max(120,"Máximo de 120 caracteres."),
 category:z.enum(REWARD_CATEGORIES.map(c=>c.id) as [RewardCategory,...RewardCategory[]]),
 costCents:z.number().int().min(100,"O custo mínimo é 1 ponto.").max(MAX_POINTS_CENTS,"O custo máximo é 1 000 000 de pontos."),
 description:z.string().trim().max(600,"Máximo de 600 caracteres."),
 active:z.boolean(),
});
export const redeemSchema=z.object({token:z.string().regex(/^[A-Za-z0-9_-]{20,64}$/),rewardId:z.string().uuid(),note:z.string().trim().max(500,"Máximo de 500 caracteres.")});
export const decideSchema=z.object({action:z.literal("decide"),id:z.string().uuid(),to:z.enum(["aprovado","recusado","entregue","cancelado"]),teamNote:z.string().trim().max(500,"Máximo de 500 caracteres.")});
export const adjustSchema=z.object({action:z.literal("adjust"),ownerId:z.string().uuid(),amountCents:z.number().int().refine(v=>v!==0,"Indica um valor diferente de zero.").refine(v=>Math.abs(v)<=MAX_POINTS_CENTS,"O máximo é 1 000 000 de pontos."),reason:z.string().trim().min(3,"Indica o motivo do ajuste.").max(300,"Máximo de 300 caracteres.")});

/**
 * O afiliado ganha pontos, não dinheiro: 1 € de desconto dado = 1 ponto. Internamente os valores guardam-se em
 * centésimas de ponto (as colunas *_cents), por isso créditos como 30,53 pontos não perdem precisão.
 */
export const pointsNumber=(cents:number)=>(cents/100).toLocaleString("pt-PT",{maximumFractionDigits:2,useGrouping:"always"} as Intl.NumberFormatOptions);
/** "1 ponto", "29 924,85 pontos". */
export const points=(cents:number)=>`${pointsNumber(cents)} ${Math.abs(cents)===100?"ponto":"pontos"}`;
/** Aceita "500", "12,5", "12.50" ou "1.000.000" pontos; devolve centésimas de ponto (NaN se inválido). */
export function parsePoints(v:string){let t=v.trim().replace(/\s/g,"");if(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t))t=t.replace(/\./g,"");t=t.replace(",",".");if(t==="")return 0;if(!/^\d+(\.\d{1,2})?$/.test(t))return NaN;return Math.round(Number(t)*100);}
/** Data de hoje em Lisboa (AAAA-MM-DD), para decidir se o check-in já chegou. */
export const lisbonToday=(d=new Date())=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon"}).format(d);
