import {z} from "zod";

/**
 * Ecommerce → Media Buying Results. Um registo por dia: investimento por canal de anúncios,
 * tráfego do website e vendas (website e departamento de reservas), com número e receita.
 * Valores em euros (com cêntimos); as métricas são sempre calculadas a partir dos totais do período.
 */
export const CHANNELS=[
 {key:"google",label:"Google Ads",color:"#4a52b0"},
 {key:"meta",label:"Meta Ads",color:"#00939b"},
 {key:"tiktok",label:"TikTok Ads",color:"#ea525c"},
] as const;
export type ChannelKey=typeof CHANNELS[number]["key"];
/** Origem das vendas (cores validadas para daltonismo e contraste). */
export const SOURCES={web:{label:"Website",color:"#00939b"},direct:{label:"Reservas (direto)",color:"#ea525c"}} as const;

const money=z.number({invalid_type_error:"Indica um valor em euros."}).min(0,"Os valores não podem ser negativos.").max(10_000_000,"Valor demasiado alto.").transform(v=>Math.round(v*100)/100);
const count=z.number({invalid_type_error:"Indica um número."}).int("Usa um número inteiro.").min(0,"Os valores não podem ser negativos.").max(10_000_000,"Valor demasiado alto.");
export const DAY_RE=/^\d{4}-\d{2}-\d{2}$/;
export const mediaDaySchema=z.object({
 day:z.string().regex(DAY_RE,"Data inválida.").refine(v=>!isNaN(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().startsWith(v),"Data inválida."),
 version:z.number().int().min(0),
 spend:z.object({google:money.default(0),meta:money.default(0),tiktok:money.default(0)}),
 traffic:count.default(0),
 webSales:count.default(0),webRevenue:money.default(0),
 directSales:count.default(0),directRevenue:money.default(0),
 notes:z.string().trim().max(500,"Máximo de 500 caracteres.").default(""),
});
export type MediaDay=z.infer<typeof mediaDaySchema>;
export type SavedMediaDay=MediaDay&{updatedAt:string,updatedBy:string};
export const emptyDay=(day:string):MediaDay=>({day,version:0,spend:{google:0,meta:0,tiktok:0},traffic:0,webSales:0,webRevenue:0,directSales:0,directRevenue:0,notes:""});

export type Totals={spend:Record<ChannelKey,number>,spendTotal:number,traffic:number,webSales:number,webRevenue:number,directSales:number,directRevenue:number,sales:number,revenue:number,days:number};
export function totals(days:Pick<MediaDay,"spend"|"traffic"|"webSales"|"webRevenue"|"directSales"|"directRevenue">[]):Totals{
 const t:Totals={spend:{google:0,meta:0,tiktok:0},spendTotal:0,traffic:0,webSales:0,webRevenue:0,directSales:0,directRevenue:0,sales:0,revenue:0,days:days.length};
 for(const d of days){for(const c of CHANNELS)t.spend[c.key]+=d.spend[c.key]||0;t.traffic+=d.traffic;t.webSales+=d.webSales;t.webRevenue+=d.webRevenue;t.directSales+=d.directSales;t.directRevenue+=d.directRevenue}
 t.spendTotal=CHANNELS.reduce((n,c)=>n+t.spend[c.key],0);t.sales=t.webSales+t.directSales;t.revenue=t.webRevenue+t.directRevenue;
 return t;
}
const ratio=(a:number,b:number)=>b>0?a/b:null;
/**
 * Métricas do período (null quando não há base de cálculo, ex.: sem investimento):
 * CAC = investimento ÷ vendas totais · ROAS = receita total ÷ investimento · ROI = (receita − investimento) ÷ investimento
 * CVR = vendas no website ÷ tráfego · AOV = receita total ÷ vendas totais · Divisão = website vs reservas (nº e receita).
 */
export function metrics(t:Totals){
 return {
  cac:ratio(t.spendTotal,t.sales),roas:ratio(t.revenue,t.spendTotal),roi:ratio(t.revenue-t.spendTotal,t.spendTotal),
  cacWeb:ratio(t.spendTotal,t.webSales),roasWeb:ratio(t.webRevenue,t.spendTotal),roiWeb:ratio(t.webRevenue-t.spendTotal,t.spendTotal),
  cvr:ratio(t.webSales,t.traffic),aov:ratio(t.revenue,t.sales),aovWeb:ratio(t.webRevenue,t.webSales),aovDirect:ratio(t.directRevenue,t.directSales),
  webShareSales:ratio(t.webSales,t.sales),webShareRevenue:ratio(t.webRevenue,t.revenue),
 };
}
export type Metrics=ReturnType<typeof metrics>;
export const METRIC_HELP:Record<string,string>={
 cac:"Custo de aquisição: investimento em anúncios ÷ número total de vendas (website + reservas).",
 roas:"Retorno do investimento em anúncios: receita total ÷ investimento.",
 roi:"Retorno sobre o investimento: (receita total − investimento) ÷ investimento. Não desconta outros custos.",
 cacWeb:"CAC só com as vendas do website: investimento em anúncios ÷ número de vendas do website.",
 aovWeb:"Valor médio por venda do website: receita do website ÷ número de vendas do website.",
 roasWeb:"ROAS só com as vendas do website: receita do website ÷ investimento. Exclui o departamento de reservas.",
 roiWeb:"ROI só com as vendas do website: (receita do website − investimento) ÷ investimento. Exclui o departamento de reservas.",
 cvr:"Taxa de conversão do website: vendas no website ÷ tráfego.",
 aov:"Valor médio por venda: receita total ÷ número total de vendas.",
};

/* ---------------------------------------------------------------- Datas e períodos */
export const isoDay=(d:Date)=>d.toISOString().slice(0,10);
export const addDays=(day:string,n:number)=>isoDay(new Date(Date.parse(day+"T00:00:00Z")+n*864e5));
export const daysBetween=(a:string,b:string)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5)+1;
export const PERIODS=[{id:"7d",label:"7 dias"},{id:"30d",label:"30 dias"},{id:"month",label:"Este mês"},{id:"lastMonth",label:"Mês passado"},{id:"90d",label:"90 dias"},{id:"year",label:"Este ano"},{id:"lastYear",label:"Ano passado"},{id:"lifetime",label:"Desde sempre"},{id:"custom",label:"Personalizado"}] as const;
export type PeriodId=typeof PERIODS[number]["id"];
/** Intervalo (inclusive) de um período, a contar de hoje. "Desde sempre" começa no primeiro dia registado. */
export function periodRange(id:PeriodId,today:string,firstDay?:string|null):{from:string,to:string}{
 const [y,m]=today.split("-").map(Number),pad=(n:number)=>String(n).padStart(2,"0");
 switch(id){
  case "7d":return {from:addDays(today,-6),to:today};
  case "30d":return {from:addDays(today,-29),to:today};
  case "90d":return {from:addDays(today,-89),to:today};
  case "month":return {from:`${y}-${pad(m)}-01`,to:today};
  case "lastMonth":{const ly=m===1?y-1:y,lm=m===1?12:m-1,end=addDays(`${y}-${pad(m)}-01`,-1);return {from:`${ly}-${pad(lm)}-01`,to:end}}
  case "year":return {from:`${y}-01-01`,to:today};
  case "lastYear":return {from:`${y-1}-01-01`,to:`${y-1}-12-31`};
  case "lifetime":return {from:firstDay&&firstDay<today?firstDay:today,to:today};
  default:return {from:addDays(today,-29),to:today};
 }
}
/** Período anterior com o mesmo número de dias (para comparar). */
export const previousRange=(r:{from:string,to:string})=>{const n=daysBetween(r.from,r.to);return {from:addDays(r.from,-n),to:addDays(r.from,-1)}};
/** A mesma data noutro ano (29 de fevereiro passa a 28 quando o ano não é bissexto). */
export function shiftYears(day:string,n:number){const [y,m,d]=day.split("-").map(Number),ny=y+n,last=new Date(Date.UTC(ny,m,0)).getUTCDate();return `${ny}-${String(m).padStart(2,"0")}-${String(Math.min(d,last)).padStart(2,"0")}`}
export const COMPARES=[{id:"previous",label:"Período anterior"},{id:"lastYear",label:"Mesmo período do ano anterior"},{id:"year",label:"Mesmo período de um ano específico"},{id:"none",label:"Sem comparação"}] as const;
export type CompareId=typeof COMPARES[number]["id"];
/** Intervalo com que se compara: período anterior, mesmo período do ano anterior ou de um ano escolhido (o ano da data inicial passa a ser esse). */
export function compareRange(mode:CompareId,r:{from:string,to:string},year?:number):{from:string,to:string}|null{
 if(mode==="none")return null;
 if(mode==="previous")return previousRange(r);
 const offset=mode==="lastYear"?-1:(year??Number(r.from.slice(0,4))-1)-Number(r.from.slice(0,4));
 if(!offset)return null;
 return {from:shiftYears(r.from,offset),to:shiftYears(r.to,offset)};
}

/* ---------------------------------------------------------------- CSV */
export const CSV_COLUMNS=["data","google_ads","meta_ads","tiktok_ads","trafego","vendas_website","receita_website","vendas_reservas","receita_reservas","notas"] as const;
/** Aceita "1234.5", "1234,5", "1.234,56" (PT) e "1,234.56" (EN). */
export const num=(v:string)=>{const s=v.trim().replace(/\s|€/g,"");if(!s)return 0;const c=s.lastIndexOf(","),d=s.lastIndexOf(".");
 const norm=c>d?s.replace(/\./g,"").replace(",","."):s.replace(/,/g,"");return Number(norm)};
const parseDate=(v:string)=>{const s=v.trim();if(DAY_RE.test(s))return s;const m=s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);return m?`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`:s};
function splitCsv(line:string,sep:string){const out:string[]=[];let cur="",q=false;for(let i=0;i<line.length;i++){const ch=line[i];if(q){if(ch==='"'&&line[i+1]==='"'){cur+='"';i++}else if(ch==='"')q=false;else cur+=ch}else if(ch==='"')q=true;else if(ch===sep){out.push(cur);cur=""}else cur+=ch}out.push(cur);return out}
/** Lê um CSV (separador ; ou ,) com as colunas de CSV_COLUMNS. Devolve as linhas válidas e os erros por linha. */
export function parseCsv(text:string):{rows:MediaDay[],errors:string[]}{
 const lines=text.replace(/^﻿/,"").split(/\r?\n/).filter(l=>l.trim());if(!lines.length)return {rows:[],errors:["O ficheiro está vazio."]};
 const sep=(lines[0].match(/;/g)||[]).length>=(lines[0].match(/,/g)||[]).length?";":",";
 const head=splitCsv(lines[0],sep).map(h=>h.trim().toLowerCase());
 const idx=Object.fromEntries(CSV_COLUMNS.map(c=>[c,head.indexOf(c)]));
 if(idx.data<0)return {rows:[],errors:[`A primeira linha tem de ter os nomes das colunas: ${CSV_COLUMNS.join(sep)}`]};
 const rows:MediaDay[]=[],errors:string[]=[],seen=new Set<string>();
 lines.slice(1).forEach((line,i)=>{
  const c=splitCsv(line,sep),get=(k:typeof CSV_COLUMNS[number])=>idx[k]>=0?(c[idx[k]]||""):"";
  const r=mediaDaySchema.safeParse({day:parseDate(get("data")),version:0,spend:{google:num(get("google_ads")),meta:num(get("meta_ads")),tiktok:num(get("tiktok_ads"))},traffic:num(get("trafego")),webSales:num(get("vendas_website")),webRevenue:num(get("receita_website")),directSales:num(get("vendas_reservas")),directRevenue:num(get("receita_reservas")),notes:get("notas")});
  if(!r.success){errors.push(`Linha ${i+2}: ${r.error.issues[0].message}`);return}
  if(seen.has(r.data.day)){errors.push(`Linha ${i+2}: a data ${r.data.day} está repetida.`);return}
  seen.add(r.data.day);rows.push(r.data);
 });
 return {rows,errors};
}
const csvCell=(v:string|number)=>{const s=String(v);return /[;"\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s};
const dec=(n:number)=>n.toFixed(2).replace(".",",");
export function toCsv(days:MediaDay[]){
 return [CSV_COLUMNS.join(";"),...days.map(d=>[d.day,dec(d.spend.google),dec(d.spend.meta),dec(d.spend.tiktok),d.traffic,d.webSales,dec(d.webRevenue),d.directSales,dec(d.directRevenue),d.notes].map(csvCell).join(";"))].join("\n");
}
