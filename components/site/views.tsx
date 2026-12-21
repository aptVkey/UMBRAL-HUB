import {Fragment} from 'react';
import {Check,MapPin,ArrowRight} from 'lucide-react';
import {SITE_LANGS,SITE_REGIONS,HIGHLIGHTS,PRICE_LEVELS,SITE_CATEGORIES,pickText,siteMediaUrl,type SiteLang,type SiteContent,type SiteRegionKey} from '@/lib/site';
import {SITE_UI,amenityLabel,type SiteDict} from '@/lib/site-i18n';
import {highlightsOf,type SiteProperty,type SiteReview} from '@/lib/site-server';
import {MiraiRoot,MiraiFinder,MiraiSession,MiraiSignup} from './mirai';
import {MobileMenu,ShareButton,MapBox,Gallery} from './bits';
import {Listing,type ListingLabels} from './listing';
import {Opportunities} from './opportunities';
import {AboutReviews} from './about-reviews';
import {ContactForm} from './contact-form';
import {GoIcon} from './go-icon';
import {ScrollMotion} from './scroll-motion';
import {UmbralCard,type CardData} from './card';
import {href,photoSrc} from './links';

export type SiteData={lang:SiteLang,content:SiteContent,props:SiteProperty[]};
export const displayName=(name:string)=>name.replace(/\s*[-–]?\s*by umbral\s*$/i,'').trim()||name;
const HUB_CATEGORY:Record<string,string>={hotel:'Hotel',apartamentos:'Apartamento',apartamento:'Apartamento',moradia:'Moradia'};
export const categoryOf=(x:SiteProperty)=>x.p.site.category||HUB_CATEGORY[x.p.type.trim().toLowerCase()]||'';
export const capacityOf=(x:SiteProperty)=>x.p.site.capacity||Math.max(0,...x.p.rooms.map(r=>r.capacity||0));
const regionLabel=(k:SiteRegionKey|null,lang:SiteLang)=>SITE_REGIONS.find(r=>r.key===k)?.label[lang]||'';

export function toCard(x:SiteProperty,lang:SiteLang,t:SiteDict):CardData{
 const cat=categoryOf(x),cap=capacityOf(x);
 return {slug:x.slug,href:href(lang,`propriedades/${x.slug}`),name:displayName(x.p.name),city:x.p.city,region:x.region||'',category:cat,categoryLabel:t.category[cat]||cat,priceLevel:x.p.site.priceLevel,capacity:cap,capacityLabel:t.upTo(cap),highlights:highlightsOf(x.p),cover:x.cover,tagline:pickText(x.p.site.tagline,lang),breakfast:x.p.amenities.some(a=>a.enabled&&/^pequeno[- ]almo/i.test(a.label.trim()))};
}
const listingLabels=(t:SiteDict,lang:SiteLang,max:number):ListingLabels=>({filterBy:t.filterBy,name:t.name,search:t.search,location:t.location,type:t.type,price:t.price,capacity:t.capacity,guestsPh:t.guestsPh,amenities:t.amenities,more:t.more,less:t.less,expand:t.expand,clear:t.clear,noResults:t.noResults,results:Array.from({length:max+1},(_,i)=>t.results(i)),info:t.info,guests:Array.from({length:41},(_,i)=>t.upTo(i)),breakfast:t.breakfast,title:''});
function ListingBlock({cards,lang,t,title=''}:{cards:CardData[],lang:SiteLang,t:SiteDict,title?:string}){
 const coll=new Intl.Collator(lang);
 const types=SITE_CATEGORIES.filter(c=>cards.some(x=>x.category===c)).map(c=>({value:c,label:t.category[c]||c})).sort((a,b)=>coll.compare(a.label,b.label));
 const regions=SITE_REGIONS.filter(r=>cards.some(x=>x.region===r.key)).map(r=>({value:r.key,label:r.label[lang],cities:[...new Set(cards.filter(x=>x.region===r.key).map(x=>x.city.trim()).filter(Boolean))].sort(coll.compare)})).sort((a,b)=>coll.compare(a.label,b.label));
 const prices=PRICE_LEVELS.filter(p=>cards.some(x=>x.priceLevel===p));
 const highlights=HIGHLIGHTS.filter(h=>cards.some(x=>x.highlights.includes(h.key))).map(h=>({value:h.key,label:h.label[lang]}));
 return <Listing cards={cards} labels={{...listingLabels(t,lang,cards.length),title}} types={types} regions={regions} prices={[...prices]} highlights={highlights}/>;
}

/** Texto com parágrafos (linha em branco), títulos ("## "), listas ("- ") e endereços clicáveis. */
export function Rich({text,className}:{text:string,className?:string}){
 const blocks=text.replace(/\r/g,'').split(/\n{2,}/).map(b=>b.trim()).filter(Boolean);
 const links=(s:string)=>s.split(/(https?:\/\/[^\s)]+)/g).map((part,i)=>/^https?:\/\//.test(part)?<a key={i} href={part.replace(/[.,;]$/,'')} target="_blank" rel="noopener noreferrer">{part.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'')}</a>:<Fragment key={i}>{part}</Fragment>);
 /** **texto** fica a negrito. */
 const linkify=(s:string)=>s.split(/\*\*(.+?)\*\*/g).map((part,i)=>i%2?<strong key={i}>{links(part)}</strong>:<Fragment key={i}>{links(part)}</Fragment>);
 return <div className={'ws-rich '+(className||'')}>{blocks.map((b,i)=>{
  const lines=b.split('\n');
  if(lines.every(l=>/^[-•]\s/.test(l)))return <ul key={i}>{lines.map((l,j)=><li key={j}>{linkify(l.replace(/^[-•]\s+/,''))}</li>)}</ul>;
  if(lines.length===1&&/^##\s/.test(b))return <h2 key={i}>{b.replace(/^##\s+/,'')}</h2>;
  if(/^##\s/.test(lines[0]))return <Fragment key={i}><h2>{lines[0].replace(/^##\s+/,'')}</h2><p>{lines.slice(1).map((l,j)=><Fragment key={j}>{j>0&&<br/>}{linkify(l)}</Fragment>)}</p></Fragment>;
  return <p key={i}>{lines.map((l,j)=><Fragment key={j}>{j>0&&<br/>}{linkify(l)}</Fragment>)}</p>;
 })}</div>;
}

/** Ícones das redes no rodapé: quadrado branco com o símbolo a coral (como no site atual). */
function SocialIcon({kind,bg='#fff',fg='#ea525c'}:{kind:'instagram'|'facebook'|'tiktok'|'linkedin',bg?:string,fg?:string}){
 return <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill={bg}/>
  {kind==='instagram'&&<g fill="none" stroke={fg} strokeWidth="1.8"><rect x="5.5" y="5.5" width="13" height="13" rx="3.6"/><circle cx="12" cy="12" r="3.1"/><circle cx="15.9" cy="8.1" r=".5" fill={fg} stroke="none"/></g>}
  {kind==='facebook'&&<path fill={fg} d="M13.2 20v-6.6h2.2l.35-2.6H13.2V9.2c0-.75.2-1.26 1.3-1.26h1.36V5.62A18 18 0 0 0 13.88 5.5c-1.97 0-3.32 1.2-3.32 3.4v1.9H8.35v2.6h2.21V20z"/>}
  {kind==='tiktok'&&<path fill={fg} d="M15.6 6.1a3.3 3.3 0 0 1-.8-2.1h-2.4v9.6a2 2 0 1 1-1.4-1.9V9.2a4.4 4.4 0 1 0 3.8 4.4V8.9a5.6 5.6 0 0 0 3.3 1.1V7.6a3.3 3.3 0 0 1-2.5-1.5z"/>}
  {kind==='linkedin'&&<path fill={fg} d="M7.4 9.6h2.3V17H7.4zm1.15-3.6a1.33 1.33 0 1 1 0 2.66 1.33 1.33 0 0 1 0-2.66zM11.2 9.6h2.2v1h.03c.31-.58 1.06-1.2 2.18-1.2 2.33 0 2.76 1.53 2.76 3.53V17h-2.3v-3.6c0-.86-.02-1.97-1.2-1.97-1.2 0-1.38.94-1.38 1.9V17h-2.3z"/>}
 </svg>;
}
/** Seta cheia dos menus do cabeçalho (igual à do site atual). */
const Caret=()=><svg className="ws-caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M0 0h10L5 6z" fill="currentColor"/></svg>;
/** Cabeçalho, rodapé e motor de reservas, iguais em todas as páginas. */
export function Shell({data,path,hotelId,children}:{data:SiteData,path:string,hotelId?:string,children:React.ReactNode}){
 const {lang,content:c}=data,t=SITE_UI[lang],slogan=pickText(c.slogan,lang);
 const nav=<>
  <a href={href(lang,'propriedades')}>{t.properties}</a>
  <div className="ws-nav-group"><span>{t.region}<Caret/></span><div className="ws-nav-menu">{SITE_REGIONS.map(r=><a key={r.key} href={href(lang,`localizacao/${r.key}`)}>{r.label[lang]}</a>)}</div></div>
  <a href={href(lang,'sobre-nos')}>{t.about}</a>
  <a href={href(lang,'contactos')}>{t.contacts}</a>
 </>;
 /** Seletor de língua do cabeçalho, como no site atual: "PT ▾" e as outras línguas num menu. */
 const langMenu=<div className="ws-nav-group ws-lang-menu"><span aria-label="Language">{lang.toUpperCase()}<Caret/></span><div className="ws-nav-menu">{SITE_LANGS.filter(l=>l!==lang).map(l=><a key={l} href={href(l,path)} hrefLang={l} lang={l}>{l.toUpperCase()}</a>)}</div></div>;
 const langs=<div className="ws-langs" aria-label="Language">{SITE_LANGS.map(l=><a key={l} href={href(l,path)} hrefLang={l} aria-current={l===lang?'true':undefined}>{l.toUpperCase()}</a>)}</div>;
 return <div className="ws">
  <a className="ws-skip" href="#conteudo">{t.skip}</a>
  <MiraiRoot lang={lang} hotelId={hotelId}/>
  <header className="ws-header"><div className="ws-header-inner">
   <a className="ws-logo" href={href(lang)}><img src="/umbral-logo-wide.png" alt="Umbral" width="1024" height="126"/></a>
   <nav className="ws-nav" aria-label={t.menu}>{nav}</nav>
   <div className="ws-header-end">{langMenu}<MiraiSession/><MobileMenu label={t.menu} closeLabel={t.close}><nav className="ws-drawer-nav">
    <a href={href(lang,'propriedades')}>{t.properties}</a>{SITE_REGIONS.map(r=><a key={r.key} className="sub" href={href(lang,`localizacao/${r.key}`)}>{r.label[lang]}</a>)}<a href={href(lang,'sobre-nos')}>{t.about}</a><a href={href(lang,'contactos')}>{t.contacts}</a><a href={href(lang,'signup')}>{t.club}</a></nav>{langs}</MobileMenu></div>
  </div></header>
  <main id="conteudo">{children}</main>
  <footer className="ws-footer">
   <div className="ws-footer-main">
    <div className="ws-footer-inner">
     <div className="ws-footer-brand"><a href={href(lang)}><img src="/umbral-logo-wide.png" alt="Umbral" width="1024" height="126"/></a>{slogan&&<p>{slogan}</p>}
      <div className="ws-social">{c.instagram&&<a href={c.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><SocialIcon kind="instagram"/></a>}{c.facebook&&<a href={c.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><SocialIcon kind="facebook"/></a>}{c.tiktok&&<a href={c.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok"><SocialIcon kind="tiktok"/></a>}{c.linkedin&&<a href={c.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"><SocialIcon kind="linkedin"/></a>}</div>
     </div>
     <ul className="ws-footer-links">
      {c.termsUrl&&<li><a href={c.termsUrl} target="_blank" rel="noopener noreferrer">{t.terms}</a></li>}
      {c.privacyUrl&&<li><a href={c.privacyUrl} target="_blank" rel="noopener noreferrer">{t.privacy}</a></li>}
      {c.cookiesUrl&&<li><a href={c.cookiesUrl} target="_blank" rel="noopener noreferrer">{t.cookies}</a></li>}
      <li><a href={href(lang,'resolucao-de-litigios')}>{t.disputes}</a></li>
      {c.complaintsUrl&&<li><a href={c.complaintsUrl} target="_blank" rel="noopener noreferrer">{t.complaints}</a></li>}
      <li><a href={href(lang,'signup')}>{t.club}</a></li>
      <li><a href={href(lang,'carreiras')}>{t.careers}</a></li>
     </ul>
     <div className="ws-footer-contact">{c.email&&<><p className="ws-footer-h">{t.email}</p><a href={`mailto:${c.email}`}>{c.email}</a></>}{c.phone&&<><p className="ws-footer-h">{t.phone}</p><a href={`tel:${c.phone.replace(/\s/g,'')}`}>{c.phone}</a></>}</div>
     <div className="ws-footer-note">{pickText(c.newsletterTitle,lang)&&<p className="ws-footer-h">{pickText(c.newsletterTitle,lang)}</p>}{pickText(c.newsletterText,lang)&&<p className="ws-footer-text">{pickText(c.newsletterText,lang)}</p>}<a className="ws-footer-btn" href={href(lang,'signup')}>{t.subscribe}<GoIcon/></a></div>
    </div>
    <p className="ws-copy">UMBRAL {new Date().getFullYear()} © {t.rights} Designed and Developed by <a href="https://aorubro.pt/" target="_blank" rel="noopener noreferrer">AORUBRO</a></p>
   </div>
   {c.footerImage&&<div className="ws-footer-funding">{c.fundingUrl?<a href={c.fundingUrl} target="_blank" rel="noopener noreferrer"><img src={siteMediaUrl(c.footerImage)} alt="PRR · República Portuguesa · Financiado pela União Europeia" loading="lazy"/></a>:<img src={siteMediaUrl(c.footerImage)} alt="PRR · República Portuguesa · Financiado pela União Europeia" loading="lazy"/>}</div>}
  </footer>
 </div>;
}

function Stats({data,stats}:{data:SiteData,stats:{properties:number,units:number,reviews:number,cities:number}}){
 const t=SITE_UI[data.lang],fmt=(n:number)=>n>=1000?`${Math.floor(n/100)/10}K`.replace('.',data.lang==='en'?'.':','):String(n);
 const show=(n:number)=>`${n>=10?'+':''}${fmt(n)}`;
 const custom=data.content.aboutStats.map(s=>[s.source?(stats[s.source]>0?show(stats[s.source]):''):s.value,pickText(s.label,data.lang)] as const).filter(([v])=>v);
 const items=custom.length?custom:([[stats.properties,t.statProperties],[stats.units,t.statUnits],[stats.cities,t.statCities],[stats.reviews,t.statReviews]] as const).filter(([n])=>n>0).map(([n,l])=>[show(n),l] as const);
 return <dl className="ws-stats">{items.map(([v,l],i)=><div key={i}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>;
}

export function HomePage({data,stats,reviews}:{data:SiteData,stats:{properties:number,units:number,reviews:number,cities:number},reviews:SiteReview[]}){
 const {lang,content:c,props}=data,t=SITE_UI[lang];
 const hero=siteMediaUrl(c.heroImage)||(props[0]?.cover?photoSrc(props[0].cover,1600):'');
 return <Shell data={data} path="">
  <section className="ws-hero" style={hero?{backgroundImage:`url("${hero}")`}:undefined}>
   <div className="ws-hero-inner">
    {pickText(c.heroKicker,lang)&&<p className="ws-kicker">{pickText(c.heroKicker,lang)}</p>}
    {(()=>{const [first,...rest]=(pickText(c.heroTitle,lang)||'Umbral').split('\n').map(x=>x.trim()).filter(Boolean);return <h1><span className="ws-hero-l1">{first}</span>{rest.length>0&&<span className="ws-hero-l2">{rest.join(' ')}</span>}</h1>})()}
    {pickText(c.heroSubtitle,lang)&&<p className="ws-hero-sub">{pickText(c.heroSubtitle,lang)}</p>}
    <div className="ws-hero-finder"><MiraiFinder/></div>
   </div>
   <a className="ws-hero-scroll" href="#oportunidades" aria-label={t.opportunities}><span/></a>
  </section>
  <section className="ws-opp-band" id="oportunidades">
   <Opportunities cards={props.slice(0,40).map(x=>toCard(x,lang,t))} regions={SITE_REGIONS.map(r=>({key:r.key,label:r.label[lang]}))} labels={{kicker:t.opportunities,title:t.opportunitiesSub,prev:t.prev,next:t.next,info:t.info,guests:Array.from({length:21},(_,i)=>t.upTo(i))}}/>
  </section>
  <section className="ws-about-band"><div className="ws-about-grid">
   <div className="ws-about-text">
    <p className="ws-opp-kicker">{t.whoWeAre}</p><h2>{pickText(c.aboutTitle,lang)}</h2>
    <Rich text={pickText(c.aboutText,lang)}/>
    <Stats data={data} stats={stats}/>
    <a className="ws-footer-btn ws-about-btn" href={href(lang,'sobre-nos')}>{t.learnMore}<GoIcon/></a>
   </div>
   <div className="ws-about-media">
    {c.aboutImage&&<img className="ws-about-img" src={siteMediaUrl(c.aboutImage)} alt="" loading="lazy" width="977" height="1024"/>}
    <AboutReviews label={t.reviewsTitle} reviews={reviews.map(r=>({author:r.author,property:displayName(r.property),href:href(lang,`propriedades/${r.slug}`),body:r.body}))}/>
   </div>
  </div></section>
 </Shell>;
}

export function ListingPage({data}:{data:SiteData}){
 const {lang,props}=data,t=SITE_UI[lang];
 return <Shell data={data} path="propriedades"><section className="ws-lf-band"><ListingBlock cards={props.map(x=>toCard(x,lang,t))} lang={lang} t={t} title={t.properties}/></section></Shell>;
}

export function RegionPage({data,region}:{data:SiteData,region:SiteRegionKey}){
 const {lang,props}=data,t=SITE_UI[lang],r=SITE_REGIONS.find(x=>x.key===region)!,list=props.filter(x=>x.region===region);
 return <Shell data={data} path={`localizacao/${region}`}>
  <section className="ws-lf-band"><ListingBlock cards={list.map(x=>toCard(x,lang,t))} lang={lang} t={t} title={t.regionProps(r.label[lang])}/></section></Shell>;
}

export function PropertyPage({data,x}:{data:SiteData,x:SiteProperty}){
 const {lang,props,content:c}=data,t=SITE_UI[lang],p=x.p,s=p.site,name=displayName(p.name);
 const tx=(k:'tagline'|'description'|'notes'|'deposit'|'rules'|'children')=>pickText(s[k],lang);
 const hl=highlightsOf(p),hlHub=new Set(HIGHLIGHTS.filter(h=>hl.includes(h.key)&&h.hub).map(h=>h.hub.toLowerCase()));
 const offers:{label:string,icon:string}[]=[...HIGHLIGHTS.filter(h=>hl.includes(h.key)).map(h=>({label:h.label[lang],icon:h.key})),...p.amenities.filter(a=>a.enabled&&!hlHub.has(a.label.toLowerCase())).map(a=>({label:amenityLabel(a.label,lang),icon:''}))];
 const uniqueOffers=[...new Map(offers.map(o=>[o.label.toLowerCase(),o])).values()];
 const address=[p.address,p.postal,p.city].map(v=>v.trim()).filter(Boolean).join(', ')||`${p.name}, ${p.city}`;
 const phone=p.phone.trim(),digits=phone.replace(/[^\d+]/g,''),callNote=/^(\+351)?9/.test(digits)?t.callMobile:/^(\+351)?2/.test(digits)?t.callFixed:'';
 /** Carrossel "Mais na mesma região": primeiro os da região; se forem poucos para o carrossel, completa com outros. */
 const same=props.filter(o=>o.slug!==x.slug&&o.region===x.region);
 const nearby=(same.length>=5?same:[...same,...props.filter(o=>o.slug!==x.slug&&o.region!==x.region)]).slice(0,12);
 const desc=tx('description')||p.description;
 const info:[string,React.ReactNode][]=[];
 if(phone)info.push([t.contact,<><a href={`tel:${digits}`}>{phone}</a>{callNote&&<small>{callNote}</small>}</>]);
 if(x.checkin||x.checkout)info.push([t.schedules,<dl className="ws-times">{x.checkin&&<div><dt>{t.checkin}</dt><dd>{x.checkin}{x.checkinEnd?` – ${x.checkinEnd}`:''}</dd></div>}{x.checkout&&<div><dt>{t.checkout}</dt><dd>{t.until} {x.checkout}</dd></div>}</dl>]);
 if(tx('notes'))info.push([t.notes,<Rich text={tx('notes')}/>]);
 if(tx('deposit'))info.push([t.deposit,<Rich text={tx('deposit')}/>]);
 if(tx('rules'))info.push([t.rules,<Rich text={tx('rules')}/>]);
 if(tx('children'))info.push([t.children,<Rich text={tx('children')}/>]);
 if(p.license.trim())info.push([t.license,<p className="ws-license">{p.license}</p>]);
 return <Shell data={data} path={`propriedades/${x.slug}`} hotelId={s.miraiId||undefined}>
  <div className="ws-prop">
   <Gallery photos={x.photos} name={name} labels={{gallery:t.gallery,close:t.close,prev:t.prev,next:t.next,count:t.photos(x.photos.length),photoOf:x.photos.map((_,i)=>t.photoOf(i+1,x.photos.length))}}/>
   <div className="ws-prop-layout">
    <div className="ws-prop-main">
     <header className="ws-prop-head"><div><p className="ws-prop-city">{p.city}</p><h1>{name}</h1>{tx('tagline')&&<p className="ws-tagline">{tx('tagline')}</p>}</div><ShareButton label={t.share} copied={t.copied} title={name}/></header>
     <section className="ws-block"><h2>{t.aboutPlace}</h2><h3>{t.description}</h3><Rich text={desc}/></section>
     {uniqueOffers.length>0&&<section className="ws-block"><h3>{t.offers}</h3><ul className="ws-offers">{uniqueOffers.map(o=><li key={o.label}>{o.icon?<img src={`/site-icons/${o.icon}.svg`} alt="" width="30" height="30"/>:<Check/>}{o.label}</li>)}</ul></section>}
     <section className="ws-block"><h3>{t.location}</h3><p className="ws-address"><MapPin/>{address}</p><MapBox query={address} show={t.showMap} note={t.mapNote} open={t.openMaps}/></section>
     {info.length>0&&<section className="ws-block"><h2>{t.useful}</h2><div className="ws-info">{info.map(([label,body],i)=><div key={i} className="ws-info-item"><h3>{label}</h3>{body}</div>)}</div></section>}
    </div>
    <aside className="ws-book" id="reservar"><div className="ws-book-card"><h2>{t.bookNow}</h2><p className="ws-muted">{t.bookDirect}</p><MiraiFinder layout="column"/></div></aside>
   </div>
  </div>
  {nearby.length>0&&<section className="ws-opp-band ws-prop-nearby"><Opportunities cards={nearby.map(o=>toCard(o,lang,t))} regions={[]} labels={{kicker:t.moreInRegion,title:t.moreSub,prev:t.prev,next:t.next,info:t.info,guests:Array.from({length:41},(_,i)=>t.upTo(i))}}/></section>}
  <a className="ws-book-fab" href="#reservar">{t.bookNow}</a>
 </Shell>;
}

export function TextPage({data,path,kicker,title,text,children}:{data:SiteData,path:string,kicker?:string,title:string,text:string,children?:React.ReactNode}){
 return <Shell data={data} path={path}><section className="ws-page-head">{kicker&&<p className="ws-kicker">{kicker}</p>}<h1>{title}</h1></section><section className="ws-section ws-section-tight ws-text">{text&&<Rich text={text}/>}{children}</section></Shell>;
}
/** Bloco da página "Sobre nós": mosaico de 3 fotos com o selo a rodar, e o texto ao lado. */
function AboutMosaic({images}:{images:string[]}){
 const [a,b,c]=images.map(siteMediaUrl);
 return <div className="ws-ab-mosaic">
  {a&&<img className="ws-ab-tall" src={a} alt="" loading="lazy"/>}{b&&<img src={b} alt="" loading="lazy"/>}{c&&<img src={c} alt="" loading="lazy"/>}
  <ScrollMotion kind="spin" className="ws-ab-seal"><img src="/umbral-stay-local.png" alt="" width="231" height="231" loading="lazy"/></ScrollMotion>
 </div>;
}
export function AboutPage({data,stats}:{data:SiteData,stats:{properties:number,units:number,reviews:number,cities:number}}){
 const {lang,content:c}=data,t=SITE_UI[lang],a=c.about;
 const fill=(s:string)=>s.replace(/\{(alojamentos|quartos|localidades|avaliacoes)\}/g,(_,k:string)=>String(({alojamentos:stats.properties,quartos:stats.units,localidades:stats.cities,avaliacoes:stats.reviews} as Record<string,number>)[k]||''));
 const p=(v:{pt:string,en:string,es:string,fr:string})=>fill(pickText(v,lang));
 const hero=siteMediaUrl(a.heroImage),team=a.team.filter(m=>m.visible&&m.name);
 const Text=({b,id}:{b:typeof a.essence,id?:string})=><div className="ws-ab-text" id={id}>{p(b.kicker)&&<p className="ws-opp-kicker">{p(b.kicker)}</p>}{p(b.title)&&<h2>{p(b.title)}</h2>}{p(b.text)&&<Rich text={p(b.text)}/>}</div>;
 return <Shell data={data} path="sobre-nos">
  <div className="ws-ab">
   <section className="ws-ab-hero" style={hero?{backgroundImage:`url("${hero}")`}:undefined}>
    <p className="ws-ab-kicker">{t.about}</p><h1>{p(a.heroTitle)||t.about}</h1>{p(a.heroSub)&&<p className="ws-ab-sub">{p(a.heroSub)}</p>}
    <a className="ws-ab-scroll" href="#quem-somos" aria-label={t.skip}><span/></a>
   </section>
   <section className="ws-ab-row" id="quem-somos"><AboutMosaic images={a.essence.images}/><Text b={a.essence}/></section>
   <section className="ws-ab-row">
    <div><Text b={a.partners}/>{a.logos.length>0&&<ul className="ws-ab-logos">{a.logos.filter(l=>l.image).map((l,i)=><li key={i} className={l.wide?'wide':undefined}><img src={siteMediaUrl(l.image)} alt={l.name} loading="lazy"/></li>)}</ul>}</div>
    {(a.awardImage||p(a.awardText))&&<div className="ws-ab-award">{a.awardImage&&<img className="ws-ab-award-img" src={siteMediaUrl(a.awardImage)} alt="" loading="lazy"/>}
     {a.awardBadge&&<ScrollMotion kind="float" className="ws-ab-badge"><img src={siteMediaUrl(a.awardBadge)} alt="Growth Mindset by Booking.com" loading="lazy"/></ScrollMotion>}
     {p(a.awardText)&&<div className="ws-ab-award-card"><Rich text={p(a.awardText)}/></div>}</div>}
   </section>
   <section className="ws-ab-row"><AboutMosaic images={a.identity.images}/><Text b={a.identity}/></section>
   {team.length>0&&<section className="ws-ab-team" id="equipa"><header>{p(a.teamKicker)&&<p className="ws-opp-kicker">{p(a.teamKicker)}</p>}{p(a.teamTitle)&&<h2>{p(a.teamTitle)}</h2>}</header>
    <ul>{team.map((m,i)=><li key={i}>{m.photo?<img src={siteMediaUrl(m.photo)} alt="" loading="lazy"/>:<span className="ws-ab-nophoto"/>}<h3>{m.name}</h3>{p(m.role)&&<p>{p(m.role)}</p>}</li>)}</ul></section>}
   {/* Por baixo da equipa: convite para as vagas em aberto (página Carreiras). */}
   <section className="ws-ab-join"><div><h2>{t.joinTitle}</h2><p>{t.joinText}</p></div><a className="ws-footer-btn" href={href(lang,'carreiras')}>{t.joinCta}<GoIcon/></a></section>
  </div>
 </Shell>;
}
export function ContactPage({data}:{data:SiteData}){
 const {lang,content:c}=data,t=SITE_UI[lang],wa=c.whatsapp.replace(/[^\d]/g,'');
 const order=['algarve','alentejo','fatima'] as const;
 const regions=order.map(k=>SITE_REGIONS.find(r=>r.key===k)).filter((r):r is typeof SITE_REGIONS[number]=>!!r).map(r=>({key:r.key,label:r.label[lang]}));
 const socials=([['instagram','Instagram'],['facebook','Facebook'],['tiktok','TikTok'],['linkedin','LinkedIn']] as const).filter(([k])=>c[k]);
 return <Shell data={data} path="contactos">
  <div className="ws-ct">
   <header className="ws-ct-head"><p className="ws-opp-kicker">{t.letsTalk}</p><h1>{t.contacts}</h1></header>
   <div className="ws-ct-grid">
    <section className="ws-ct-col"><h2>{t.needHelp}</h2><p className="ws-ct-sub">{t.needHelpSub}</p>
     <ContactForm lang={lang} regions={regions} termsUrl={c.termsUrl} labels={{name:t.cfName,email:t.email,phone:t.cfPhone,subject:t.cfSubject,region:t.cfRegion,message:t.cfMessage,terms:t.cfTerms,termsLink:t.cfTermsLink,send:t.cfSend,sending:t.cfSending,sent:t.cfSent,error:t.cfError,invalid:t.cfInvalid}}/></section>
    <section className="ws-ct-col"><h2>{t.hereForYou}!</h2>{pickText(c.contactIntro,lang)&&<p className="ws-ct-sub">{pickText(c.contactIntro,lang)}</p>}
     {c.email&&<div className="ws-ct-item"><h3>{t.email}</h3><a href={`mailto:${c.email}`}>{c.email}</a></div>}
     {c.phone&&<div className="ws-ct-item"><h3>{t.phone}</h3><a href={`tel:${c.phone.replace(/\s/g,'')}`}>{c.phone}</a></div>}
     {wa&&<div className="ws-ct-item"><h3>{t.whatsapp}</h3><a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">{c.whatsapp}</a></div>}
     {socials.length>0&&<div className="ws-ct-item"><h3>{t.socials}</h3><div className="ws-ct-social">{socials.map(([k,l])=><a key={k} href={c[k]} target="_blank" rel="noopener noreferrer" aria-label={l}><SocialIcon kind={k} bg="#2a3175" fg="#fff"/></a>)}</div></div>}
    </section>
   </div>
  </div>
 </Shell>;
}
export function ClubPage({data}:{data:SiteData}){
 const {lang,content:c}=data,t=SITE_UI[lang];
 return <TextPage data={data} path="signup" kicker="Club" title={t.club} text={pickText(c.clubPage,lang)}><div className="ws-club-box"><h2>{t.clubJoin}</h2><MiraiSignup/></div>{c.clubRulesUrl&&<a className="ws-link" href={c.clubRulesUrl} target="_blank" rel="noopener noreferrer">{t.terms}<ArrowRight/></a>}</TextPage>;
}
export function NotFoundPage({data}:{data:SiteData}){
 const t=SITE_UI[data.lang];
 return <TextPage data={data} path="" title={t.notFound} text={t.notFoundText}><a className="ws-btn" href={href(data.lang)}>{t.backHome}<ArrowRight/></a></TextPage>;
}

