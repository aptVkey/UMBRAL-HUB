import {pickText,siteMediaUrl,type SiteLang} from '@/lib/site';
import {SITE_UI} from '@/lib/site-i18n';
import {siteCover,siteImage} from '@/lib/site-image';
import {discountOf,type Landing} from '@/lib/landing';
import {campaignState,landingWindow} from '@/lib/landing-time';
import {Shell,Rich,toCard,type SiteData} from './views';
import {UmbralCard} from './card';
import {SkinTiles} from './skin';
import {GoIcon} from './go-icon';
import {MiraiFinder} from './mirai';
import {Campaign,CampaignOffer,CampaignClock} from './campaign';
import {href} from './links';

const LOCALE:Record<SiteLang,string>={pt:'pt-PT',en:'en-GB',es:'es-ES',fr:'fr-FR'};
/** "14 de fevereiro" (o ano só aparece se não for o atual). */
const dayText=(iso:string,lang:SiteLang)=>iso&&new Intl.DateTimeFormat(LOCALE[lang],{day:'numeric',month:'long',...(iso.slice(0,4)===String(new Date().getUTCFullYear())?{}:{year:'numeric'}),timeZone:'UTC'}).format(Date.parse(iso));
const linesOf=(s:string)=>s.split('\n').map(x=>x.trim()).filter(Boolean);
export const landingTitle=(l:Landing,lang:SiteLang)=>pickText(l.seoTitle,lang)||`${linesOf(pickText(l.title,lang)).join(' ').replace(/- /g,'-')||l.name} – UMBRAL`;

/**
 * Modelo único das landing pages de campanhas. O conteúdo vem todo do Hub (Website → Landing pages): capa com desconto,
 * contagem e código; alojamentos em destaque; texto com imagem; passos; condições. O que estiver vazio não aparece.
 */
export function LandingPage({data,l}:{data:SiteData,l:Landing}){
 const {lang,props}=data,t=SITE_UI[lang],tx=(v:Landing['title'])=>pickText(v,lang);
 const picked=l.items.flatMap(i=>{const x=props.find(p=>p.p.id===i.propertyId);return x?[{x,discount:discountOf(l,i)}]:[]});
 const w=landingWindow(l),now=Date.now(),state=campaignState(w,now);
 const image=siteMediaUrl(l.heroImage),photo=image?siteCover(image):null;
 const [first,...rest]=linesOf(tx(l.title)||l.name),longest=Math.max(first.length,rest.join(' ').length),query=state==='live'&&l.promoCode?`?promo=${encodeURIComponent(l.promoCode)}`:'';
 const stays=l.stayFrom||l.stayTo?t.lpStays(dayText(l.stayFrom,lang),dayText(l.stayTo,lang)):'';
 const steps=l.steps.map(s=>({title:tx(s.title),text:tx(s.text)})).filter(s=>s.title||s.text),conditions=tx(l.conditions),story=tx(l.storyTitle)||tx(l.storyText);
 const dates=[l.endDay?t.lpUntil(dayText(l.endDay,lang)):'',stays].filter(Boolean);
 return <Shell data={data} path={l.slug} promo={l.showFinder&&state==='live'&&l.promoCode?l.promoCode:undefined}>
  <Campaign start={w.start} end={w.end} renderedAt={now}>
   <section className="ws-skin" data-skin={l.skin} data-photo={photo?'':undefined} style={{'--k':Math.max(.5,Math.min(1,11/longest)).toFixed(2),...(photo?{'--bg':`url("${photo.desktop}")`,'--bg-m':`url("${photo.mobile}")`}:{})} as React.CSSProperties}>
    {!photo&&<SkinTiles/>}
    <div className="ws-skin-in">
     <header className="ws-skin-head">
      <div>{tx(l.kicker)&&<p className="ws-skin-kicker">{tx(l.kicker)}</p>}
       <h1><span>{first}</span>{rest.length>0&&<span>{rest.join(' ')}</span>}</h1>
       {tx(l.subtitle)&&<p className="ws-skin-sub">{tx(l.subtitle)}</p>}
       <CampaignClock start={w.start} end={w.end} renderedAt={now} showTimer={l.showTimer} code={l.promoCode}
        labels={{ends:t.lpEnds,starts:t.lpStarts,day:t.lpDay,days:t.lpDays,code:t.promoCode,copy:t.lpCopyCode,copied:t.copied,until:l.endDay?t.lpUntil(dayText(l.endDay,lang)):'',from:l.startDay?t.lpFrom(dayText(l.startDay,lang)):''}}/></div>
      <CampaignOffer start={w.start} end={w.end} renderedAt={now} discount={l.discount} before={t.lpOffer(l.upTo)[0]} after={t.lpOffer(l.upTo)[1]} ended={t.lpEnded} endedText={t.lpEndedText} seeAll={t.seeAll} allHref={href(lang,'propriedades')}/>
     </header>
     {(l.showFinder||picked.length>0)&&<div className="ws-skin-box" id="ofertas">
      {l.showFinder&&<div className="ws-skin-search"><MiraiFinder/></div>}
      {picked.length>0&&<><div className="ws-skin-title"><h2>{tx(l.offersTitle)||t.lpFeatured}</h2>{dates.length>0&&<p className="ws-lp-dates">{dates.map(d=><span key={d}>{d}</span>)}</p>}</div>
      {tx(l.offersText)&&<p className="ws-lp-lead">{tx(l.offersText)}</p>}
      <div className={`ws-lp-grid${picked.length<3?' few':''}`}>{picked.map(({x,discount})=>{const c=toCard(x,lang,t);return <UmbralCard key={c.slug} c={{...c,href:c.href+query}} info={t.info} guestsLabel={c.capacityLabel} breakfastLabel={t.breakfast} deal={discount?`-${discount}%`:undefined}/>})}</div></>}
     </div>}
    </div>
   </section>
   {story&&<section className={`ws-lp-story${l.storyImage?'':' solo'}`}>
    <div className="ws-ab-text">{tx(l.storyKicker)&&<p className="ws-opp-kicker">{tx(l.storyKicker)}</p>}{tx(l.storyTitle)&&<h2>{tx(l.storyTitle)}</h2>}{tx(l.storyText)&&<Rich text={tx(l.storyText)}/>}{picked.length>0&&<a className="ws-footer-btn" href="#ofertas">{t.lpSee}<GoIcon/></a>}</div>
    {l.storyImage&&<img {...siteImage(l.storyImage,'(max-width:1024px) 100vw, 568px')} alt="" loading="lazy"/>}
   </section>}
   {steps.length>0&&<section className="ws-lp-steps">{tx(l.stepsTitle)&&<h2>{tx(l.stepsTitle)}</h2>}<ol>{steps.map((s,i)=><li key={i}>{s.title&&<h3>{s.title}</h3>}{s.text&&<p>{s.text}</p>}</li>)}</ol></section>}
   {conditions&&<section className="ws-lp-terms"><h2>{t.lpConditions}</h2><Rich text={conditions}/></section>}
  </Campaign>
 </Shell>;
}
