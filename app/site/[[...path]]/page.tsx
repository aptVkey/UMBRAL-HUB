import type {Metadata} from "next";
import {cache} from "react";
import {notFound} from "next/navigation";
import {SITE_LANGS,SITE_REGIONS,isSiteLang,pickText,siteMediaUrl,type SiteLang,type SiteRegionKey} from "@/lib/site";
import {SITE_UI} from "@/lib/site-i18n";
import {loadSiteContent,loadSiteProperties,loadSiteReviews,loadSiteRatings,loadPropertyQuotes,siteStats,type SiteProperty} from "@/lib/site-server";
import {HomePage,ListingPage,RegionPage,PropertyPage,AboutPage,ContactPage,TextPage,displayName,type SiteData} from "@/components/site/views";
import {DraftListingPage,DraftPropertyPage} from "@/components/site/draft/views";
import {href,photoSrc} from "@/components/site/links";
import {CareersPage,JobPage,SPONTANEOUS_SLUG} from "@/components/site/careers";
import {BookingPage,bookingStep} from "@/components/site/booking";
import {ClubPage} from "@/components/site/club";
import {LandingPage,landingTitle} from "@/components/site/landing";
import {publishedLanding} from "@/lib/landing-server";
import {publicOpening,publicOpenings} from "@/lib/careers-server";
import type {Opening} from "@/lib/careers";
/** Cada página é montada uma vez e servida pronta a todos os visitantes. Renova-se ao gravar no Hub (ver refreshSite) e, no máximo, de 10 em 10 minutos. */
export const revalidate=600;
/** Nada é montado durante a publicação: cada página nasce na primeira visita. */
export const generateStaticParams=()=>[];

type Route={lang:SiteLang,rest:string[]};
const parse=(path:string[]|undefined):Route=>{const parts=(path||[]).map(decodeURIComponent).filter(Boolean);return isSiteLang(parts[0])&&parts[0]!=="pt"?{lang:parts[0],rest:parts.slice(1)}:{lang:"pt",rest:parts}};
/** Os dados são lidos uma vez por pedido (metadados e página partilham). */
const load=cache(async()=>{const [content,props]=await Promise.all([loadSiteContent(),loadSiteProperties()]);return {content,props}});

type View={kind:"home"|"listing"|"404"|"sobre-nos"|"contactos"|"signup"|"resolucao-de-litigios"|"carreiras"}|{kind:"booking",step:0|1|2}|{kind:"job",slug:string}|{kind:"landing",slug:string}|{kind:"property",x:SiteProperty}|{kind:"draft"}|{kind:"draft-property",x:SiteProperty}|{kind:"region",region:SiteRegionKey};
/** Vaga pedida no endereço: null é a candidatura espontânea; undefined, não existe (ou ainda é rascunho). */
const loadJob=cache(async(slug:string):Promise<Opening|null|undefined>=>slug===SPONTANEOUS_SLUG?null:(await publicOpening(slug))??undefined);
/** Landing page de campanha publicada com este endereço. */
const loadLanding=cache(publishedLanding);
function resolve(r:Route,props:SiteProperty[]):View{
 const [a,b,c]=r.rest;
 if(!a)return {kind:"home"};
 /** Páginas da reserva, com os endereços que a Mirai conhece (os mesmos do site atual). */
 const step=bookingStep(a);if(step!==null&&!b)return {kind:"booking",step};
 if(a==="propriedades"&&!b)return {kind:"listing"};
 if(a==="propriedades"&&b&&!c){const x=props.find(p=>p.slug===b);return x?{kind:"property",x}:{kind:"404"}}
 /** Esboço da nova lista e da nova página de alojamento (só em português, nunca indexado). */
 if(a==="esboco"&&r.lang==="pt"&&!c){if(!b)return {kind:"draft"};const x=props.find(p=>p.slug===b);return x?{kind:"draft-property",x}:{kind:"404"}}
 /** Carreiras: lista de vagas, página de cada vaga e candidatura espontânea. */
 if(a==="carreiras"&&!c)return b?{kind:"job",slug:b}:{kind:"carreiras"};
 if(a==="localizacao"&&b&&!c&&SITE_REGIONS.some(s=>s.key===b))return {kind:"region",region:b as SiteRegionKey};
 if(r.rest.length===1&&["sobre-nos","contactos","signup","resolucao-de-litigios"].includes(a))return {kind:a as "sobre-nos"};
 /** O que não é uma página do site pode ser uma landing page de campanha, gerida no Hub em Website. */
 if(r.rest.length===1&&/^[a-z0-9-]{2,80}$/.test(a))return {kind:"landing",slug:a};
 return {kind:"404"};
}
const pathOf=(r:Route)=>r.rest.join("/");

export async function generateMetadata({params}:{params:Promise<{path?:string[]}>}):Promise<Metadata>{
 const r=parse((await params).path),{content,props}=await load(),t=SITE_UI[r.lang],view=resolve(r,props);
 let title="UMBRAL – Hotels & More",description=pickText(content.aboutText,r.lang).slice(0,160),image:string|undefined,missing=false;
 if(view.kind==="property"){const p=view.x.p,name=displayName(p.name);title=pickText(p.site.seoTitle,r.lang)||`${name} | Site Oficial`;description=(pickText(p.site.seoDescription,r.lang)||pickText(p.site.description,r.lang)||p.description).replace(/\s+/g," ").slice(0,160);image=view.x.cover?photoSrc(view.x.cover,1600):undefined}
 else if(view.kind==="draft")title="Esboço: alojamentos – UMBRAL";
 else if(view.kind==="draft-property")title=`Esboço: ${displayName(view.x.p.name)} – UMBRAL`;
 else if(view.kind==="listing")title=`${t.properties} – UMBRAL`;
 else if(view.kind==="region")title=`${SITE_REGIONS.find(s=>s.key===view.region)!.label[r.lang]} – UMBRAL`;
 else if(view.kind==="sobre-nos")title=`${t.about} – UMBRAL`;
 else if(view.kind==="contactos")title=`${t.contacts} – UMBRAL`;
 else if(view.kind==="signup")title=`${t.club} – UMBRAL`;
 else if(view.kind==="resolucao-de-litigios")title=`${t.disputes} – UMBRAL`;
 else if(view.kind==="carreiras")title=`${t.careers} – UMBRAL`;
 else if(view.kind==="job"){const o=await loadJob(view.slug);title=o===undefined?`${t.notFound} – UMBRAL`:`${o?pickText(o.title,r.lang):t.spontaneous} | ${t.careers} – UMBRAL`;if(o)description=(pickText(o.summary,r.lang)||pickText(o.description,r.lang)).replace(/[#*]/g,"").replace(/\s+/g," ").slice(0,160)}
 else if(view.kind==="landing"){const l=await loadLanding(view.slug);title=l?landingTitle(l,r.lang):`${t.notFound} – UMBRAL`;if(l){description=(pickText(l.seoDescription,r.lang)||pickText(l.subtitle,r.lang)||description).slice(0,160);image=siteMediaUrl(l.heroImage)||undefined}else missing=true}
 else if(view.kind==="booking")title=`${t.bookTitles[view.step]} – UMBRAL`;
 else if(view.kind==="404")title=`${t.notFound} – UMBRAL`;
 const path=pathOf(r);
 return {title,description,robots:content.indexable&&!missing&&view.kind!=="404"&&view.kind!=="booking"&&!view.kind.startsWith("draft")?{index:true,follow:true}:{index:false,follow:false},
  alternates:{canonical:href(r.lang,path),languages:Object.fromEntries(SITE_LANGS.map(l=>[l,href(l,path)]))},
  openGraph:{title,description,type:"website",siteName:"UMBRAL",images:image?[image]:undefined},icons:{icon:"/favicon.svg"}};
}

export default async function SitePage({params}:{params:Promise<{path?:string[]}>}){
 const r=parse((await params).path),{content,props}=await load(),view=resolve(r,props);
 const data:SiteData={lang:r.lang,content,props},t=SITE_UI[r.lang];
 switch(view.kind){
  case "home":{const [stats,reviews]=await Promise.all([siteStats(props),loadSiteReviews(props)]);return <HomePage data={data} stats={stats} reviews={reviews}/>}
  case "listing":return <ListingPage data={data}/>;
  case "draft":return <DraftListingPage data={data} ratings={await loadSiteRatings()}/>;
  case "draft-property":{const [ratings,quotes]=await Promise.all([loadSiteRatings(),loadPropertyQuotes(view.x.p.id)]);return <DraftPropertyPage data={data} x={view.x} ratings={ratings} quotes={quotes}/>}
  case "region":return <RegionPage data={data} region={view.region}/>;
  case "property":return <PropertyPage data={data} x={view.x}/>;
  case "sobre-nos":return <AboutPage data={data} stats={await siteStats(props)}/>;
  case "contactos":return <ContactPage data={data}/>;
  case "signup":return <ClubPage data={data}/>;
  case "carreiras":return <CareersPage data={data} openings={await publicOpenings()}/>;
  case "job":{const o=await loadJob(view.slug);if(o===undefined)notFound();return <JobPage data={data} opening={o}/>}
  case "booking":return <BookingPage data={data} step={view.step}/>;
  case "landing":{const l=await loadLanding(view.slug);if(!l)notFound();return <LandingPage data={data} l={l}/>}
  case "resolucao-de-litigios":return <TextPage data={data} path={pathOf(r)} title={t.disputes} text={pickText(content.disputes,r.lang)}/>;
  default:notFound();
 }
}
