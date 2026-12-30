import {z} from "zod";
import {emptyText,siteText,type SiteText} from "./site";
import {addDays,campaignState,landingWindow,type CampaignState} from "./landing-time";

/**
 * Landing pages de campanhas (Deals of the Week, Dia dos Namorados…): todas usam o mesmo modelo, diretamente na raiz do site: /<slug>.
 * Cada uma é uma linha de site_content com id "lp:<uuid>". O desconto mostrado aqui é informativo: o preço é calculado pela
 * Mirai, por isso o código promocional tem de existir lá.
 */
/** Endereços que já são páginas do site, línguas ou áreas da app: uma campanha não os pode usar. */
const RESERVED=new Set(["pt","en","es","fr","de","it","propriedades","localizacao","sobre-nos","contactos","signup","resolucao-de-litigios","carreiras","esboco","previsualizar","ofertas","site","api","fonts","afiliado","alojamento","checkin","cancelar","redefinir","hub","admin","bookingstep1","bookingstep2","bookingstep3"]);
const day=z.string().trim().refine(v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))),"Data inválida.").default("");
const image=z.string().trim().max(500).refine(v=>!v||/^https?:\/\/[^\s]+$/.test(v)||/^site\/[\w.-]+$/.test(v),"Imagem inválida.").default("");
const percent=z.number().int("Usa um número inteiro.").min(0,"O desconto não pode ser negativo.").max(90,"O desconto máximo é 90%.");
/** Cores da "skin" (o desenho que veste o topo e os lados da página). */
export const LANDING_SKINS=[{id:"coral",label:"Coral"},{id:"azul",label:"Azul"},{id:"turquesa",label:"Turquesa"}] as const;
export const landingSchema=z.object({
 id:z.string().uuid(),
 version:z.number().int().min(0).default(0),
 name:z.string().trim().min(2,"Indica o nome da campanha.").max(80,"Máximo de 80 caracteres."),
 slug:z.string().trim().min(2,"Indica o endereço da página.").max(80,"Máximo de 80 caracteres.").refine(v=>/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v),"Usa só letras minúsculas, números e hífens (ex.: deals-of-the-week).").refine(v=>!RESERVED.has(v),"Este endereço já é usado por outra página do site. Escolhe outro."),
 published:z.boolean().default(false),
 /** Primeiro e último dia da campanha (hora de Lisboa). Vazio: sem limite. */
 startDay:day,endDay:day,
 showTimer:z.boolean().default(true),
 /** Pesquisa da Mirai dentro da página. Sem ela, reserva-se na página de cada alojamento. */
 showFinder:z.boolean().default(true),
 discount:percent.default(0),
 /** "Até -20%" em vez de "-20%". */
 upTo:z.boolean().default(false),
 promoCode:z.string().trim().max(40,"Máximo de 40 caracteres.").refine(v=>!v||/^[\w-]+$/.test(v),"O código só pode ter letras, números, hífen e _.").default(""),
 /** Datas em que se pode ficar alojado (informativo). */
 stayFrom:day,stayTo:day,
 /** Alojamentos em destaque, por ordem. discount null: usa o desconto da campanha. */
 items:z.array(z.object({propertyId:z.string().min(1).max(80),discount:percent.nullable().default(null)})).max(60).default([]),
 skin:z.enum(["coral","azul","turquesa"]).default("coral"),
 heroImage:image,kicker:siteText(80),title:siteText(120),subtitle:siteText(240),
 offersTitle:siteText(120),offersText:siteText(600),
 conditions:siteText(3000),
 seoTitle:siteText(120),seoDescription:siteText(320),
}).superRefine((v,c)=>{
 if(v.startDay&&v.endDay&&v.endDay<v.startDay)c.addIssue({code:"custom",path:["endDay"],message:"O último dia tem de ser igual ou posterior ao primeiro."});
 if(v.stayFrom&&v.stayTo&&v.stayTo<v.stayFrom)c.addIssue({code:"custom",path:["stayTo"],message:"A última data tem de ser igual ou posterior à primeira."});
 if(new Set(v.items.map(i=>i.propertyId)).size!==v.items.length)c.addIssue({code:"custom",path:["items"],message:"Há um alojamento repetido."});
 if(v.published&&!v.title.pt.trim())c.addIssue({code:"custom",path:["title"],message:"Para publicar, escreve o título em português."});
 if(v.published&&!v.items.length)c.addIssue({code:"custom",path:["items"],message:"Para publicar, escolhe pelo menos um alojamento."});
});
export type Landing=z.infer<typeof landingSchema>;
export type LandingProperty={id:string,name:string,city:string,region:string,cover:string|null};

export type LandingStatus="draft"|CampaignState;
export const landingStatus=(l:Landing,now=Date.now()):LandingStatus=>l.published?campaignState(landingWindow(l),now):"draft";
export const LANDING_STATUS_LABEL:Record<LandingStatus,string>={draft:"Rascunho",soon:"Agendada",live:"No ar",ended:"Terminada"};
export const discountOf=(l:Landing,i:Landing["items"][number])=>i.discount??l.discount;

const tx=(pt:string,en:string,es:string,fr:string):SiteText=>({pt,en,es,fr});
const CONDITIONS=tx("- Campanha sujeita a disponibilidade.\n- Não acumulável com outras campanhas ou descontos.\n- Válida apenas para reservas feitas no site oficial.","- Subject to availability.\n- Cannot be combined with other offers or discounts.\n- Valid only for bookings made on the official website.","- Campaña sujeta a disponibilidad.\n- No acumulable con otras campañas o descuentos.\n- Válida solo para reservas realizadas en la web oficial.","- Offre soumise à disponibilité.\n- Non cumulable avec d'autres offres ou remises.\n- Valable uniquement pour les réservations effectuées sur le site officiel.");
export type PresetId="week"|"month"|"valentine"|"blank";
type Preset={id:PresetId,label:string,desc:string,slug:string,texts:Partial<Landing>,days:(today:string)=>{startDay:string,endDay:string}};
/** Pontos de partida: só preenchem textos e datas, tudo se altera depois. */
export const LANDING_PRESETS:Preset[]=[
 {id:"week",label:"Deals of the Week",desc:"Ofertas desta semana. Termina no domingo.",slug:"deals-of-the-week",
  days:t=>({startDay:t,endDay:addDays(t,(7-new Date(`${t}T00:00:00Z`).getUTCDay())%7)}),
  texts:{kicker:tx("Só esta semana","This week only","Solo esta semana","Cette semaine seulement"),title:tx("Deals of\nthe Week","Deals of\nthe Week","Deals of\nthe Week","Deals of\nthe Week"),subtitle:tx("Uma seleção de alojamentos com desconto, para reservar até domingo.","A selection of discounted stays to book by Sunday.","Una selección de alojamientos con descuento para reservar hasta el domingo.","Une sélection d'hébergements à prix réduit, à réserver avant dimanche soir."),
   offersTitle:tx("As ofertas desta semana","This week's deals","Las ofertas de esta semana","Les offres de la semaine")}},
 {id:"month",label:"Deals of the Month",desc:"Ofertas do mês. Termina no último dia do mês.",slug:"deals-of-the-month",
  days:t=>({startDay:t,endDay:new Date(Date.UTC(Number(t.slice(0,4)),Number(t.slice(5,7)),0)).toISOString().slice(0,10)}),
  texts:{skin:"azul",kicker:tx("Só este mês","This month only","Solo este mes","Ce mois-ci seulement"),title:tx("Deals of\nthe Month","Deals of\nthe Month","Deals of\nthe Month","Deals of\nthe Month"),subtitle:tx("Os alojamentos do mês com um preço especial para quem reserva direto.","This month's featured stays, with a special price when you book direct.","Los alojamientos del mes con un precio especial al reservar directo.","Les hébergements du mois à un prix spécial pour toute réservation directe."),
   offersTitle:tx("As ofertas deste mês","This month's deals","Las ofertas de este mes","Les offres du mois")}},
 {id:"valentine",label:"Dia dos Namorados",desc:"Escapadinhas a dois. Termina a 14 de fevereiro.",slug:"dia-dos-namorados",
  days:t=>{const y=Number(t.slice(0,4)),end=t<=`${y}-02-14`?`${y}-02-14`:`${y+1}-02-14`;return {startDay:t>`${end.slice(0,4)}-01-15`?t:`${end.slice(0,4)}-01-15`,endDay:end}},
  texts:{kicker:tx("14 de fevereiro","14 February","14 de febrero","14 février"),title:tx("Dia dos\nNamorados","Valentine's\nDay","San\nValentín","Saint-\nValentin"),subtitle:tx("Uma escapadinha a dois, com um preço especial.","A getaway for two, at a special price.","Una escapada para dos, con un precio especial.","Une escapade à deux, à un prix spécial."),
   offersTitle:tx("Escapadinhas a dois","Getaways for two","Escapadas para dos","Escapades à deux")}},
 {id:"blank",label:"Em branco",desc:"O mesmo modelo, sem textos.",slug:"",days:()=>({startDay:"",endDay:""}),texts:{}},
];
/** Página nova a partir de um ponto de partida. `taken` são os endereços já usados. */
export function newLanding(id:string,preset:PresetId,today:string,taken:string[]):Landing{
 const p=LANDING_PRESETS.find(x=>x.id===preset)!,blank=preset==="blank";
 return {id,version:0,name:blank?"":p.label,slug:freeSlug(p.slug,taken),published:false,...p.days(today),showTimer:true,showFinder:true,discount:0,upTo:false,promoCode:"",stayFrom:"",stayTo:"",items:[],skin:"coral",heroImage:"",
  kicker:emptyText(),title:emptyText(),subtitle:emptyText(),offersTitle:emptyText(),offersText:emptyText(),
  conditions:blank?emptyText():CONDITIONS,seoTitle:emptyText(),seoDescription:emptyText(),...p.texts};
}
export function freeSlug(base:string,taken:string[]){if(!base||!taken.includes(base))return base;for(let n=2;;n++){const s=`${base.slice(0,76)}-${n}`;if(!taken.includes(s))return s}}
/** Cópia em rascunho, com outro nome e endereço (ex.: a oferta da semana seguinte). */
export const duplicateLanding=(l:Landing,id:string,taken:string[]):Landing=>({...l,id,version:0,published:false,name:`${l.name.slice(0,70)} (cópia)`,slug:freeSlug(l.slug,taken)});
