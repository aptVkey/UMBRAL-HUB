import {z} from "zod";

/**
 * Website público (byumbral.com) alimentado pelo hub: o hub é o backoffice, o site só lê.
 * - Cada alojamento tem a secção `site` na ficha (publicar, endereço, ID Mirai, textos nas 4 línguas…).
 * - O conteúdo geral (página inicial, sobre nós, contactos, regiões) fica numa só linha da tabela site_content.
 * Horários, contacto, licença, fotos e comodidades vêm da própria ficha do alojamento.
 */
export const SITE_LANGS=["pt","en","es","fr"] as const;
export type SiteLang=typeof SITE_LANGS[number];
export const SITE_LANG_LABEL:Record<SiteLang,string>={pt:"Português",en:"English",es:"Español",fr:"Français"};
export const isSiteLang=(v:unknown):v is SiteLang=>(SITE_LANGS as readonly unknown[]).includes(v);
export type SiteText=Record<SiteLang,string>;
export const emptyText=():SiteText=>({pt:"",en:"",es:"",fr:""});
const max=(n:number)=>z.string().max(n,`Máximo de ${n.toLocaleString("pt-PT")} caracteres.`);
export const siteText=(n:number)=>z.object({pt:max(n).default(""),en:max(n).default(""),es:max(n).default(""),fr:max(n).default("")}).default(emptyText());
/** Texto na língua pedida; sem tradução, mostra o português. */
export const pickText=(t:Partial<SiteText>|undefined,lang:SiteLang)=>(t?.[lang]||"").trim()||(t?.pt||"").trim();
const url=z.string().trim().max(500).refine(v=>!v||/^https?:\/\/[^\s]+$/.test(v),"Usa um endereço com https://.").default("");
/** Imagem do site: endereço externo (https://…) ou ficheiro carregado no hub (site/…). */
const image=z.string().trim().max(500).refine(v=>!v||/^https?:\/\/[^\s]+$/.test(v)||/^site\/[\w.-]+$/.test(v),"Imagem inválida.").default("");

/** Destaques usados nos filtros e na lista "O que este espaço oferece" (os mesmos do site atual). */
export const HIGHLIGHTS=[
 {key:"heating",hub:"Aquecimento",label:{pt:"Aquecimento",en:"Heating",es:"Calefacción",fr:"Chauffage"}},
 {key:"ac",hub:"Ar condicionado",label:{pt:"Ar condicionado",en:"Air conditioning",es:"Aire acondicionado",fr:"Climatisation"}},
 {key:"parking",hub:"",label:{pt:"Estacionamento gratuito",en:"Free parking",es:"Aparcamiento gratuito",fr:"Parking gratuit"}},
 {key:"location",hub:"",label:{pt:"Excelente localização",en:"Excellent location",es:"Excelente ubicación",fr:"Excellent emplacement"}},
 {key:"wifi",hub:"Wi-Fi",label:{pt:"Internet sem fios",en:"Wireless internet",es:"Wi-Fi gratis",fr:"Wi-Fi"}},
 {key:"kitchenette",hub:"Kitchenette",label:{pt:"Kitchenette",en:"Kitchenette",es:"Cocina americana",fr:"Kitchenette"}},
 {key:"beach",hub:"",label:{pt:"Perto da praia",en:"Near the beach",es:"Cerca de la playa",fr:"Près de la plage"}},
 {key:"pool",hub:"Piscina exterior",label:{pt:"Piscina exterior",en:"Outdoor pool",es:"Piscina exterior",fr:"Piscine extérieure"}},
 {key:"sofabed",hub:"",label:{pt:"Sofá cama",en:"Sofa bed",es:"Sofá cama",fr:"Canapé-lit"}},
 {key:"tv",hub:"Televisão",label:{pt:"TV",en:"TV",es:"TV",fr:"TV"}},
 {key:"cityview",hub:"",label:{pt:"Vista cidade",en:"City view",es:"Vistas a la ciudad",fr:"Vue sur la ville"}},
 {key:"natureview",hub:"",label:{pt:"Vista natureza",en:"Nature view",es:"Vistas a la naturaleza",fr:"Vue sur la nature"}},
] as const;
export type HighlightKey=typeof HIGHLIGHTS[number]["key"];
export const SITE_CATEGORIES=["Hotel","Apartamento","Moradia"] as const;
export const PRICE_LEVELS=["€","€€","€€€"] as const;

export const propertySiteSchema=z.object({
 published:z.boolean().default(false),
 slug:z.string().trim().max(80).refine(v=>!v||/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v),"Usa só letras minúsculas, números e hífens (ex.: eirasol).").default(""),
 miraiId:z.string().trim().max(12).refine(v=>!v||/^\d+$/.test(v),"O ID da Mirai tem só números.").default(""),
 category:z.enum(["","Hotel","Apartamento","Moradia"]).default(""),
 priceLevel:z.enum(["","€","€€","€€€"]).default(""),
 capacity:z.number().int().min(0).max(100).default(0),
 featured:z.boolean().default(false),
 highlights:z.array(z.string().max(30)).max(30).default([]),
 coverPhotoId:z.string().max(80).default(""),
 tagline:siteText(300),
 description:siteText(6000),
 notes:siteText(3000),
 deposit:siteText(1000),
 rules:siteText(3000),
 children:siteText(2000),
 seoTitle:siteText(120),
 seoDescription:siteText(320),
});
export type PropertySite=z.infer<typeof propertySiteSchema>;
/** Textos traduzíveis da ficha (ordem do editor). */
export const PROPERTY_SITE_TEXTS=[
 {key:"tagline",label:"Frase de apresentação",hint:"Aparece por baixo do nome, no topo da página.",rows:2},
 {key:"description",label:"Descrição",hint:"Texto principal da página do alojamento. Uma linha em branco separa parágrafos.",rows:9},
 {key:"notes",label:"Notas",hint:"Informações úteis para o hóspede (hora de chegada, piscina, etc.).",rows:4},
 {key:"deposit",label:"Caução",hint:"Valor e condições da caução.",rows:2},
 {key:"rules",label:"Regras de convivência",hint:"Fumar, festas, barulho, animais.",rows:3},
 {key:"children",label:"Crianças e ocupação",hint:"Berços, idades e ocupação máxima.",rows:3},
 {key:"seoTitle",label:"Título para o Google",hint:"Até 60 caracteres. Se vazio, usa \"Nome | Site Oficial\".",rows:1},
 {key:"seoDescription",label:"Descrição para o Google",hint:"Até 155 caracteres. Se vazio, usa o início da descrição.",rows:2},
] as const;
export type PropertySiteTextKey=typeof PROPERTY_SITE_TEXTS[number]["key"];

/** Regiões do site e a região correspondente na ficha do hub. */
export const SITE_REGIONS=[
 {key:"algarve",hub:"Algarve",label:{pt:"Algarve",en:"Algarve",es:"Algarve",fr:"Algarve"}},
 {key:"fatima",hub:"Centro",label:{pt:"Fátima",en:"Fátima",es:"Fátima",fr:"Fátima"}},
 {key:"alentejo",hub:"Alentejo",label:{pt:"Alentejo",en:"Alentejo",es:"Alentejo",fr:"Alentejo"}},
] as const;
export type SiteRegionKey=typeof SITE_REGIONS[number]["key"];
export const regionOf=(hubRegion:string)=>SITE_REGIONS.find(r=>r.hub.toLowerCase()===hubRegion.trim().toLowerCase())?.key||null;
const regionSchema=z.object({intro:siteText(2000),image}).default({intro:emptyText(),image:""});

const aboutBlock=z.object({kicker:siteText(60),title:siteText(120),text:siteText(4000),images:z.array(image).max(3).default([])});
const emptyBlock=()=>({kicker:emptyText(),title:emptyText(),text:emptyText(),images:[] as string[]});
export const aboutSchema=z.object({
 heroImage:image,heroTitle:siteText(120),heroSub:siteText(240),
 essence:aboutBlock.default(emptyBlock()),
 partners:aboutBlock.default(emptyBlock()),
 logos:z.array(z.object({image,name:z.string().trim().max(60).default(""),wide:z.boolean().default(false)})).max(24).default([]),
 awardImage:image,awardBadge:image,awardText:siteText(800),
 identity:aboutBlock.default(emptyBlock()),
 teamKicker:siteText(60),teamTitle:siteText(120),
 team:z.array(z.object({name:z.string().trim().max(80).default(""),role:siteText(80),photo:image})).max(24).default([]),
}).default({heroImage:"",heroTitle:emptyText(),heroSub:emptyText(),essence:emptyBlock(),partners:emptyBlock(),logos:[],awardImage:"",awardBadge:"",awardText:emptyText(),identity:emptyBlock(),teamKicker:emptyText(),teamTitle:emptyText(),team:[]});
export type AboutContent=z.infer<typeof aboutSchema>;

export const siteContentSchema=z.object({
 version:z.number().int().min(0).default(0),
 indexable:z.boolean().default(false),
 email:z.string().trim().max(180).refine(v=>!v||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),"Email inválido.").default(""),
 phone:z.string().trim().max(40).default(""),
 whatsapp:z.string().trim().max(40).default(""),
 instagram:url,facebook:url,tiktok:url,linkedin:url,
 termsUrl:url,privacyUrl:url,cookiesUrl:url,complaintsUrl:url,clubRulesUrl:url,
 slogan:siteText(80),
 heroKicker:siteText(80),heroTitle:siteText(120),heroSubtitle:siteText(240),heroImage:image,
 promoTitle:siteText(120),promoCode:z.string().trim().max(40).default(""),promoText:siteText(240),
 aboutTitle:siteText(120),aboutText:siteText(3000),aboutPage:siteText(12000),
 clubPage:siteText(6000),
 disputes:siteText(6000),
 contactIntro:siteText(600),
 newsletterTitle:siteText(120),
 newsletterText:siteText(300),
 regions:z.object({algarve:regionSchema,fatima:regionSchema,alentejo:regionSchema}).default({algarve:{intro:emptyText(),image:""},fatima:{intro:emptyText(),image:""},alentejo:{intro:emptyText(),image:""}}),
 footerImage:image,
 aboutImage:image,
 /** Números da caixa "Quem somos": calculados do Hub (source) ou escritos à mão (value, ex. "+100K"). Todos vazios: usa os números reais do Hub. */
 aboutStats:z.array(z.object({source:z.enum(["","properties","units","cities","reviews"]).default(""),value:z.string().trim().max(12).default(""),label:siteText(30)})).max(4).default([]),
 fundingUrl:url,
 /** Página "Sobre nós" (réplica do byumbral.com): capa, 3 blocos de texto com fotos, parceiros, distinção e equipa. */
 about:aboutSchema,
});
export type SiteContent=z.infer<typeof siteContentSchema>;
export const SITE_CONTENT_TEXTS=[
 {group:"Página inicial",items:[
  {key:"heroKicker",label:"Antetítulo",rows:1},{key:"heroTitle",label:"Título principal",rows:2,hint:"A primeira linha aparece maior; as seguintes, mais pequenas (ex.: \"Neste Natal\" e, na linha de baixo, \"fica mas não pares.\")."},{key:"heroSubtitle",label:"Subtítulo",rows:2},
  {key:"aboutTitle",label:"Título \"Quem somos\"",rows:1},{key:"aboutText",label:"Texto \"Quem somos\"",rows:5},{key:"slogan",label:"Slogan do rodapé",rows:1}]},
 {group:"Promoção (página de cada alojamento)",items:[{key:"promoTitle",label:"Título da promoção",rows:1},{key:"promoText",label:"Texto da promoção",rows:2}]},
 {group:"Páginas",items:[
  {key:"clubPage",label:"Club de Membros",rows:10,hint:"Linhas a começar por \"## \" são títulos e por \"- \" são pontos de lista."},
  {key:"contactIntro",label:"Contactos: texto de abertura",rows:2},
  {key:"disputes",label:"Resolução de litígios",rows:6},
  {key:"newsletterTitle",label:"Rodapé: título da newsletter",rows:1},
  {key:"newsletterText",label:"Rodapé: texto da newsletter",rows:2}]},
] as const;
export type SiteContentTextKey=typeof SITE_CONTENT_TEXTS[number]["items"][number]["key"];

/** Endereço do alojamento no site. */
export const siteSlug=(p:{name:string,site?:{slug?:string}},fallback:(name:string)=>string)=>p.site?.slug||fallback(p.name);
/** Base dos endereços do site enquanto vive no endereço de testes (no domínio próprio passa a ""). */
export const SITE_BASE="/site";
export const MIRAI_CHAIN_ID="515908";
export const siteMediaUrl=(v:string)=>!v?"":/^https?:\/\//.test(v)?v:`/api/site/media?k=${encodeURIComponent(v)}`;
export const emptySite=():PropertySite=>propertySiteSchema.parse({});
