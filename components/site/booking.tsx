import {SITE_UI} from '@/lib/site-i18n';
import {pickText} from '@/lib/site';
import {MiraiBooking,MiraiRoot} from './mirai';
import {href} from './links';
import type {SiteData} from './views';

const COMPONENTS=['rates','checkout','booking'] as const;
/** bookingstep1, 2 e 3: os endereços para onde a Mirai envia o cliente. */
export const bookingStep=(slug?:string):0|1|2|null=>{const m=/^bookingstep([123])$/.exec(slug||'');return m?(Number(m[1])-1) as 0|1|2:null};
/**
 * Páginas da reserva, como no site atual: só o logótipo no topo, para nada distrair de quem está a reservar.
 * Preços, pagamento e confirmação são todos da Mirai; o Hub não vê nem guarda dados de pagamento.
 */
export function BookingPage({data,step}:{data:SiteData,step:0|1|2}){
 const {lang,content:c}=data,t=SITE_UI[lang],slogan=pickText(c.slogan,lang);
 return <div className="ws ws-booking">
  <a className="ws-skip" href="#conteudo">{t.skip}</a>
  <MiraiRoot lang={lang}/>
  <header className="ws-header"><div className="ws-header-inner"><a className="ws-logo" href={href(lang)}><img src="/umbral-logo-wide.png" alt="Umbral" width="1024" height="126"/></a></div></header>
  <main id="conteudo"><h1 className="ws-sr">{t.bookTitles[step]}</h1><MiraiBooking component={COMPONENTS[step]}/><p className="ws-booking-wait" role="status">{t.bookWait}</p></main>
  <footer className="ws-booking-foot"><p>UMBRAL {new Date().getFullYear()} ©{slogan&&` ${slogan}`}</p><nav>
   {c.termsUrl&&<a href={c.termsUrl} target="_blank" rel="noopener noreferrer">{t.terms}</a>}{c.privacyUrl&&<a href={c.privacyUrl} target="_blank" rel="noopener noreferrer">{t.privacy}</a>}{c.cookiesUrl&&<a href={c.cookiesUrl} target="_blank" rel="noopener noreferrer">{t.cookies}</a>}<a href={href(lang,'contactos')}>{t.contacts}</a></nav></footer>
 </div>;
}
