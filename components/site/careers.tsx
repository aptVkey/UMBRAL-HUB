import {ArrowLeft} from 'lucide-react';
import {pickText,siteMediaUrl,type SiteLang} from '@/lib/site';
import {SITE_UI,type SiteDict} from '@/lib/site-i18n';
import {departmentLabel,employmentLabel,placeOf,type Opening} from '@/lib/careers';
import {Shell,Rich,type SiteData} from './views';
import {ApplyForm,type ApplyLabels} from './apply-form';
import {GoIcon} from './go-icon';
import {href} from './links';

/** Endereço da candidatura espontânea (nenhuma vaga pode usar este endereço). */
export const SPONTANEOUS_SLUG="espontanea";
const applyLabels=(t:SiteDict):ApplyLabels=>({name:t.cfName,email:t.email,phone:t.cfPhone,message:t.apMessage,cv:t.apCv,cvHint:t.apCvHint,cvChoose:t.apCvChoose,cvChange:t.apCvChange,
 consent:t.apConsent,consentLink:t.apConsentLink,send:t.apSend,sending:t.cfSending,sent:t.apSent,error:t.cfError,invalid:t.cfInvalid,cvError:t.apCvError,closed:t.apClosed,rate:t.apRate});
const meta=(o:Opening,lang:SiteLang)=>[departmentLabel(o.department,lang),employmentLabel(o.employment,lang),placeOf(o,lang)].filter(Boolean);

/** Página "Carreiras": as vagas publicadas e a candidatura espontânea. */
export function CareersPage({data,openings}:{data:SiteData,openings:Opening[]}){
 const {lang,content:c}=data,t=SITE_UI[lang],hero=siteMediaUrl(c.careersImage),title=pickText(c.careersTitle,lang)||t.careersTitle;
 // Sem imagem, o cabeçalho segue o das outras páginas (como Contactos): pequeno título por cima e o nome da página.
 // O título editável passa a abrir o conteúdo, como "Precisas de ajuda?" nos Contactos. Com imagem, a capa é como a do "Sobre nós".
 return <Shell data={data} path="carreiras">
  <div className={hero?'ws-cr':'ws-ct ws-cr'}>
   {hero?<section className="ws-ab-hero ws-cr-hero" style={{backgroundImage:`url("${hero}")`}}><p className="ws-ab-kicker">{t.careersKicker}</p><h1>{title}</h1></section>
    :<header className="ws-ct-head"><p className="ws-opp-kicker">{t.careersKicker}</p><h1>{t.careers}</h1></header>}
   <div className="ws-cr-body">
    <div className="ws-cr-lead">{!hero&&<h2>{title}</h2>}<Rich className="ws-cr-intro" text={pickText(c.careersIntro,lang)||t.careersIntro}/></div>
    <section aria-labelledby="vagas"><h2 id="vagas" className="ws-cr-h2">{t.openPositions}{openings.length>0&&<span>{openings.length}</span>}</h2>
     {openings.length?<ul className="ws-cr-list">{openings.map(o=>{const m=meta(o,lang);return <li key={o.id}><a href={href(lang,`carreiras/${o.slug}`)}>
       <div className="ws-cr-job"><h3>{pickText(o.title,lang)}</h3>{m.length>0&&<p className="ws-cr-meta">{m.map((x,i)=><span key={i}>{x}</span>)}</p>}{pickText(o.summary,lang)&&<p className="ws-cr-sum">{pickText(o.summary,lang)}</p>}</div>
       <span className="ws-cr-go">{t.seePosition}<GoIcon/></span></a></li>})}</ul>
     :<p className="ws-cr-empty">{t.noPositions}</p>}
    </section>
    <section className="ws-cr-spont"><div><h2>{t.spontaneous}</h2><p>{t.spontaneousSub}</p></div><a className="ws-footer-btn" href={href(lang,`carreiras/${SPONTANEOUS_SLUG}`)}>{t.applyNow}<GoIcon/></a></section>
   </div>
  </div>
 </Shell>;
}

/** Página de uma vaga (ou da candidatura espontânea, com opening null): descrição e formulário. Uma vaga fechada fica com aviso e sem formulário. */
export function JobPage({data,opening}:{data:SiteData,opening:Opening|null}){
 const {lang,content:c}=data,t=SITE_UI[lang],slug=opening?.slug||SPONTANEOUS_SLUG,open=!opening||opening.status==='published';
 const title=opening?pickText(opening.title,lang):t.spontaneous,m=opening?meta(opening,lang):[];
 /** Dados estruturados para o Google Jobs (só vagas abertas). */
 const ld=opening&&open?{'@context':'https://schema.org','@type':'JobPosting',title,description:pickText(opening.description,lang).replace(/\*\*/g,'').replace(/^##\s+/gm,'').replace(/\n/g,'<br>'),
  datePosted:(opening.publishedAt||opening.updatedAt).slice(0,10),employmentType:({full_time:'FULL_TIME',part_time:'PART_TIME',seasonal:'TEMPORARY',internship:'INTERN'} as Record<string,string>)[opening.employment],
  hiringOrganization:{'@type':'Organization',name:'Umbral',sameAs:'https://byumbral.com'},
  jobLocation:{'@type':'Place',address:{'@type':'PostalAddress',addressLocality:placeOf(opening,'pt')||undefined,addressCountry:'PT'}}}:null;
 return <Shell data={data} path={`carreiras/${slug}`}>
  {ld&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(ld).replace(/</g,'\\u003c')}}/>}
  <div className="ws-cr ws-job">
   <a className="ws-job-back" href={href(lang,'carreiras')}><ArrowLeft aria-hidden="true"/>{t.allPositions}</a>
   <div className="ws-job-grid">
    <article className="ws-job-main">
     <p className="ws-opp-kicker">{t.careersKicker}</p>
     <h1>{title}</h1>
     {m.length>0&&<dl className="ws-job-facts">{opening&&departmentLabel(opening.department,lang)&&<div><dt>{t.jobArea}</dt><dd>{departmentLabel(opening.department,lang)}</dd></div>}
      {opening&&employmentLabel(opening.employment,lang)&&<div><dt>{t.jobType}</dt><dd>{employmentLabel(opening.employment,lang)}</dd></div>}
      {opening&&placeOf(opening,lang)&&<div><dt>{t.jobPlace}</dt><dd>{placeOf(opening,lang)}</dd></div>}</dl>}
     {!open&&<p className="ws-job-closed" role="status">{t.closedNotice} <a href={href(lang,'carreiras')}>{t.joinCta}</a></p>}
     {opening?<>{pickText(opening.summary,lang)&&<p className="ws-job-lead">{pickText(opening.summary,lang)}</p>}<Rich className="ws-job-text" text={pickText(opening.description,lang).replace(/^- *$/gm,'')}/></>
      :<p className="ws-job-lead">{t.spontaneousSub}</p>}
     {open&&<a className="ws-footer-btn ws-job-jump" href="#candidatura">{t.applyNow}<GoIcon/></a>}
    </article>
    {open&&<aside className="ws-job-apply" id="candidatura"><h2>{t.applyTitle}</h2><p className="ws-job-apply-sub">{t.applySub}</p>
     <ApplyForm labels={applyLabels(t)} lang={lang} openingId={opening?.id||''} privacyUrl={c.privacyUrl}/></aside>}
   </div>
  </div>
 </Shell>;
}
