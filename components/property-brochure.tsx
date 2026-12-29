"use client";
import {useEffect,useRef,useState} from 'react';
import {MapPin,Phone,Mail,Share2,Navigation,LogIn,LogOut,Moon,Check,X,ChevronDown,Footprints,Car,Home,MapPinned,FileBadge,LoaderCircle,Wifi,Copy,Languages,MessageCircle,Siren,HeartPulse,ShieldAlert,BookOpen,ExternalLink,Utensils,Coffee,ShoppingBasket,Landmark,Waves,Mountain,ShoppingBag,Bus,Cross,Sparkles,DoorOpen,DoorClosed,ScrollText,ConciergeBell,WashingMachine,Recycle,ParkingCircle,FireExtinguisher,Eye,Globe} from 'lucide-react';
import {Toaster} from '@/components/ui/sonner';
import {toast} from 'sonner';
import {LANGS,LANG_LABEL,UI,TEXT_TITLE,GUEST_TEXTS,REC_CATEGORIES,REC_LABEL,COMPLAINTS_URL,pick,recMapUrl,isLang,type Lang,type GuestTextKey,type Translations,type Recommendation,type RecCategory} from '@/lib/guestbook';

type Book={name:string,type:string,city:string,region:string,address:string,postal:string,license:string,email:string,phone:string,whatsapp:boolean,checkin:string,checkinEnd:string,checkout:string,quietFrom:string,quietTo:string,wifiNetwork:string,wifiPassword:string,damageUrl:string,earlyFee?:string,lateFee?:string,texts:Partial<Record<GuestTextKey,Translations>>,updatedAt:string};
type Rec=Recommendation&{distanceM?:number|null};
type Data={preview:boolean,property:Book,recommendations:Rec[]};
const TEXT_ICON:Record<GuestTextKey,React.ComponentType>={welcome:Sparkles,arrival:DoorOpen,departure:DoorClosed,houseRules:ScrollText,services:ConciergeBell,appliances:WashingMachine,waste:Recycle,parking:ParkingCircle,safety:FireExtinguisher};
const REC_ICON:Record<RecCategory,React.ComponentType>={restaurants:Utensils,cafes:Coffee,groceries:ShoppingBasket,culture:Landmark,beaches:Waves,activities:Mountain,shopping:ShoppingBag,transport:Bus,health:Cross};
/** "+351934929509" → "+351 934 929 509" para ler melhor; outros formatos ficam como estão. */
const phoneLabel=(v:string)=>{const d=v.replace(/[^\d+]/g,'');const m=d.match(/^(\+351)?(\d{3})(\d{3})(\d{3})$/);return m?[m[1],m[2],m[3],m[4]].filter(Boolean).join(' '):v};
const telHref=(v:string)=>'tel:'+v.replace(/[^\d+]/g,'');
const waHref=(v:string)=>{let d=v.replace(/\D/g,'');if(d.length===9)d='351'+d;return `https://wa.me/${d}`};
/** Os textos do livro podem trazer **negrito** (colado de mensagens): mostra-o como negrito em vez de asteriscos. */
const rich=(text:string)=>text.split(/\*\*([^*\n][^*]*?)\*\*/g).map((part,i)=>i%2?<strong key={i}>{part}</strong>:part);
const LOCALE:Record<Lang,string>={pt:'pt-PT',en:'en-GB',fr:'fr-FR',es:'es-ES',de:'de-DE'};
/** "350 m", "1,2 km", "12 km" (em linha reta a partir do alojamento). */
const distanceLabel=(m:number,lang:Lang)=>m<1000?`${Math.max(50,Math.round(m/50)*50)} m`:`${(m/1000).toLocaleString(LOCALE[lang],{maximumFractionDigits:m<10000?1:0})} km`;
const LANG_KEY='umbral-guestbook-lang';

/** Língua: ?lang= no link, depois a última escolhida neste telemóvel, depois a do telemóvel; por omissão português. */
function initialLang():Lang{
 try{const q=new URLSearchParams(location.search).get('lang');if(isLang(q))return q}catch{}
 try{const s=localStorage.getItem(LANG_KEY);if(isLang(s))return s}catch{}
 for(const l of (typeof navigator!=='undefined'?navigator.languages||[navigator.language]:[])){const c=(l||'').slice(0,2).toLowerCase();if(isLang(c))return c}
 return 'pt';
}

export default function PropertyBrochure({slug}:{slug:string}){
 const [data,setData]=useState<Data|null>(null),[state,setState]=useState<'loading'|'error'|'ready'>('loading'),[lang,setLang]=useState<Lang>('pt');
 useEffect(()=>{setLang(initialLang())},[]);
 useEffect(()=>{document.documentElement.lang=lang},[lang]);
 useEffect(()=>{let live=true;(async()=>{
  try{const r=await fetch('/api/guestbook?slug='+encodeURIComponent(slug),{cache:'no-store'});const d=await r.json().catch(()=>({})) as Partial<Data>;if(!live)return;
   if(!r.ok||!d.property)throw Error();setData(d as Data);setState('ready');document.title=`${d.property.name} · Umbral`;
  }catch{if(live)setState('error')}
 })();return()=>{live=false}},[slug]);
 const t=UI[lang];
 if(state==='loading')return <div className="bro-status"><LoaderCircle className="spin"/><span>{t.loading}</span></div>;
 if(state==='error'||!data)return <div className="bro-status"><BookOpen/><h1>{t.notFound}</h1><img src="/umbral-icon.png" alt="Umbral" className="bro-status-logo"/></div>;
 const choose=(l:Lang)=>{setLang(l);try{localStorage.setItem(LANG_KEY,l)}catch{};try{const u=new URL(location.href);u.searchParams.set('lang',l);history.replaceState(null,'',u)}catch{}};
 return <><BookView data={data} lang={lang} onLang={choose}/><Toaster position="bottom-center"/></>;
}

type Tab='inicio'|'guia'|'perto'|'emergencias'|'contactos';
type Sheet={kind:'wifi'}|{kind:'text',key:GuestTextKey}|{kind:'recs',cat:RecCategory};
const TABS:Tab[]=['inicio','guia','perto','emergencias','contactos'];
const tabFromHash=():Tab=>{const h=(typeof location!=='undefined'?location.hash.slice(1):'') as Tab;return TABS.includes(h)?h:'inicio'};

/** Livro de informações para quem já reservou (aberto pelo QR code): ecrã inicial com atalhos e barra de separadores em baixo, como uma app. */
function BookView({data,lang,onLang}:{data:Data,lang:Lang,onLang:(l:Lang)=>void}){
 const p=data.property,t=UI[lang];
 const [tab,setTab]=useState<Tab>('inicio'),[sheet,setSheet]=useState<Sheet|null>(null),[langOpen,setLangOpen]=useState(false),[moreWelcome,setMoreWelcome]=useState(false);
 const mapUrl=p.address||p.city?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name,p.address,p.postal,p.city].filter(Boolean).join(', '))}`:'';
 const texts=GUEST_TEXTS.map(g=>({key:g.key as GuestTextKey,body:pick(p.texts?.[g.key],lang)})).filter(x=>x.body);
 const welcome=texts.find(x=>x.key==='welcome'),guide=texts.filter(x=>x.key!=='welcome');
 const fee=(v?:string)=>{const n=Number((v||'').replace(',','.').replace(/[^\d.]/g,''));return v?.trim()?(n>0&&/^[\d\s.,€]+$/.test(v.trim())?n.toLocaleString(LOCALE[lang],{style:'currency',currency:'EUR',maximumFractionDigits:n%1?2:0}):v.trim()):''};
 const early=fee(p.earlyFee),late=fee(p.lateFee),cond=early||late?t.ifAvailable:'';
 const facts=[p.checkin&&{icon:<LogIn/>,label:t.checkin,value:`${t.from} ${p.checkin}`,extra:p.checkinEnd?[`${t.until} ${p.checkinEnd}`]:[],fee:early?{label:t.earlyFee,price:early}:null},p.checkout&&{icon:<LogOut/>,label:t.checkout,value:`${t.until} ${p.checkout}`,extra:[],fee:late?{label:t.lateFee,price:late}:null},p.quietFrom&&p.quietTo&&{icon:<Moon/>,label:t.quiet,value:`${p.quietFrom} – ${p.quietTo}`,extra:[],fee:null}].filter(Boolean) as {icon:React.ReactNode,label:string,value:string,extra:string[],fee:{label:string,price:string}|null}[];
 const recGroups=REC_CATEGORIES.map(c=>({c,items:data.recommendations.filter(r=>r.category===c)})).filter(g=>g.items.length);
 const tabs=([['inicio',t.home,Home],['guia',t.info,BookOpen],recGroups.length?['perto',t.nearby,MapPinned]:null,['emergencias',t.emergency,Siren],['contactos',t.contacts,Phone]].filter(Boolean)) as [Tab,string,React.ComponentType][];
 // Separador no endereço (#guia…): o botão "voltar" do telemóvel volta ao separador anterior.
 useEffect(()=>{const sync=()=>{const h=tabFromHash();setSheet(null);setTab(h==='perto'&&!recGroups.length?'inicio':h)};sync();window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync)
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 const go=(next:Tab)=>{setLangOpen(false);setSheet(null);if(next===tab){window.scrollTo({top:0,behavior:'smooth'});return}history.pushState(null,'','#'+next);setTab(next);window.scrollTo({top:0})};
 async function copy(v:string){try{await navigator.clipboard.writeText(v);toast.success(t.copied)}catch{}}
 async function share(){const url=location.href.split('#')[0];try{if(navigator.share){await navigator.share({title:p.name,url});return}await navigator.clipboard.writeText(url);toast.success(t.linkCopied)}catch{}}
 const wifiRows=p.wifiNetwork?<div className="bro-wifi-rows">
  <div><span>{t.network}</span><strong>{p.wifiNetwork}</strong><button type="button" aria-label={`${t.copy} ${t.network}`} onClick={()=>copy(p.wifiNetwork)}><Copy/></button></div>
  {p.wifiPassword&&<div><span>{t.password}</span><strong className="mono">{p.wifiPassword}</strong><button type="button" aria-label={`${t.copy} ${t.password}`} onClick={()=>copy(p.wifiPassword)}><Copy/></button></div>}
 </div>:null;
 const rulesExtra=(p.quietFrom&&p.quietTo||p.damageUrl)?<div className="bro-chips">{p.quietFrom&&p.quietTo&&<span><Moon/> {t.quietRule}: {p.quietFrom} – {p.quietTo}</span>}{p.damageUrl&&<a href={p.damageUrl} target="_blank" rel="noopener noreferrer"><ExternalLink/> {t.damage}</a>}</div>:null;
 const recCard=(r:Rec)=>{const note=pick(r.note,lang),d=r.distanceM;return <div key={r.id} className="bro-rec">
  <div className="bro-rec-head"><strong>{r.name}</strong>{d!=null&&<span className="bro-dist" title={t.straightLine}>{d<1500?<Footprints/>:<Car/>}{distanceLabel(d,lang)}</span>}</div>{note&&<p>{note}</p>}{r.address&&<small><MapPin/> {r.address}</small>}
  <div className="bro-rec-actions"><a href={recMapUrl(r,p.city)} target="_blank" rel="noopener noreferrer"><Navigation/> {t.openMap}</a>{r.phone&&<a href={telHref(r.phone)}><Phone/> {t.call}</a>}{r.website&&<a href={r.website} target="_blank" rel="noopener noreferrer"><Globe/> {t.website}</a>}</div>
 </div>};
 const longWelcome=(welcome?.body.length||0)>280;
 // O cartão de ajuda entra na grelha de atalhos e preenche o lugar vazio da última linha: no telemóvel (2 colunas) fica ao lado
 // do último atalho, com um só botão; no computador (3 colunas) ocupa 2 colunas. Se a linha estiver cheia, ocupa a linha toda.
 const tileCount=(p.wifiNetwork?1:0)+guide.length+(recGroups.length?1:0);
 // Telemóvel, sempre 2 a 2 com a ajuda ao lado do último cartão: se sobrar um lugar, o silêncio passa a cartão; sem ele, o primeiro ocupa a linha.
 const gap=tileCount>0&&tileCount%2===0,quietTile=gap&&facts.length===3,wideFirst=gap&&!quietTile;

 return <div className="bro">
  {data.preview&&<div className="bro-preview"><Eye/> {t.preview}</div>}
  <header className="bro-head">
   <div className="bro-head-inner">
    <div className="bro-head-bar">
     <img src="/umbral-logo-white.png" alt="Umbral" className="bro-logo" width="640" height="125"/>
     <div className="bro-head-actions">
      <div className="bro-lang"><button type="button" className="bro-pill" aria-label={t.language} aria-expanded={langOpen} onClick={()=>setLangOpen(o=>!o)}><Languages/><span>{lang.toUpperCase()}</span><ChevronDown className="bro-caret"/></button>
       {langOpen&&<div className="bro-lang-menu" role="menu">{LANGS.map(l=><button key={l} type="button" role="menuitemradio" aria-checked={l===lang} className={l===lang?'on':''} onClick={()=>{onLang(l);setLangOpen(false)}}><span>{l.toUpperCase()}</span>{LANG_LABEL[l]}{l===lang&&<Check/>}</button>)}</div>}</div>
      <button type="button" className="bro-pill icon" aria-label={t.share} onClick={share}><Share2/></button>
     </div>
    </div>
    <h1>{p.name}</h1>
    <p className="bro-sub">{t.welcomeHome}{p.city&&<span><MapPin/>{p.city}</span>}</p>
   </div>
  </header>

  <main className="bro-main">
   {tab==='inicio'&&<div className="bro-view">
    {facts.length>0&&<div className={'bro-facts'+(quietTile?' m-pair':'')}>{facts.map(f=><div key={f.label}>{f.icon}<span>{f.label}</span><div className="bro-fact-row"><strong>{f.value}</strong>{f.extra.map(x=><small key={x}>{x}</small>)}</div>{f.fee&&<i className="bro-fee-gap" aria-hidden="true"/>}{f.fee&&<p className="bro-fee"><b>+{f.fee.price}</b> {f.fee.label}<em>{cond}</em></p>}</div>)}</div>}
    {welcome&&<div className="bro-card bro-welcome"><Sparkles/><div><p className={longWelcome&&!moreWelcome?'clamp':''}>{rich(welcome.body)}</p>{longWelcome&&<button type="button" className="bro-link" onClick={()=>setMoreWelcome(v=>!v)}>{moreWelcome?t.readLess:t.readMore}</button>}</div></div>}
    <div className={'bro-tiles'+(wideFirst?' m-wide':'')}>
     {quietTile&&<div className="bro-tile bro-quiet"><span className="bro-tile-icon"><Moon/></span><strong>{t.quiet}</strong><small>{p.quietFrom} – {p.quietTo}</small></div>}
     {p.wifiNetwork&&<button type="button" className="bro-tile" onClick={()=>setSheet({kind:'wifi'})}><span className="bro-tile-icon"><Wifi/></span><strong>{t.wifi}</strong></button>}
     {guide.map(x=>{const Icon=TEXT_ICON[x.key];return <button type="button" key={x.key} className="bro-tile" onClick={()=>setSheet({kind:'text',key:x.key})}><span className="bro-tile-icon"><Icon/></span><strong>{TEXT_TITLE[x.key][lang]}</strong></button>})}
     {recGroups.length>0&&<button type="button" className="bro-tile" onClick={()=>go('perto')}><span className="bro-tile-icon"><MapPinned/></span><strong>{t.recommendations}</strong></button>}
    <div className={'bro-help'+(tileCount?' m-half':'')+(tileCount%3===2?' d-one':tileCount%3===1?' d-two':'')}><div><strong>{t.help}</strong><span>{t.helpText}</span></div>
     <div className="bro-help-actions"><button type="button" onClick={()=>go('contactos')}><Phone/> {t.contacts}</button></div></div>
    </div>
   </div>}

   {tab==='guia'&&<div className="bro-view">
    <div className="bro-view-head"><h2>{t.info}</h2><p>{t.infoIntro}</p></div>
    {p.wifiNetwork&&<section className="bro-wifi" aria-label={t.wifi}><div className="bro-wifi-icon"><Wifi/></div>{wifiRows}</section>}
    {guide.map(x=>{const Icon=TEXT_ICON[x.key];return <section key={x.key} id={x.key} className="bro-card bro-guide">
     <h3><span className="bro-tile-icon sm"><Icon/></span>{TEXT_TITLE[x.key][lang]}</h3><div className="bro-text">{rich(x.body)}</div>{x.key==='houseRules'&&rulesExtra}
    </section>})}
   </div>}

   {tab==='perto'&&<div className="bro-view">
    <div className="bro-view-head"><h2>{t.nearby}</h2><p>{t.nearbyIntro}</p></div>
    <div className="bro-tiles">{recGroups.map(({c,items})=>{const Icon=REC_ICON[c];return <button type="button" key={c} className="bro-tile" onClick={()=>setSheet({kind:'recs',cat:c})}><span className="bro-tile-icon"><Icon/></span><strong>{REC_LABEL[c][lang]}</strong><small>{items.length} {t.places}</small></button>})}</div>
   </div>}

   {tab==='emergencias'&&<div className="bro-view">
    <div className="bro-view-head"><h2>{t.emergency}</h2><p>{t.emergencyIntro}</p></div>
    <a href="tel:112" className="bro-line sos"><div><strong>112</strong><span>{t.e112}</span></div><span className="bro-line-icon"><Siren/></span></a>
    <a href="tel:808242424" className="bro-line"><div><strong>808 24 24 24</strong><span>{t.sns}</span></div><span className="bro-line-icon"><HeartPulse/></span></a>
    {p.phone&&<a href={telHref(p.phone)} className="bro-line"><div><strong>{phoneLabel(p.phone)}</strong><span>{t.host}</span></div><span className="bro-line-icon"><Phone/></span></a>}
    {p.address&&<div className="bro-card bro-addr"><MapPin/><div><span>{t.address}</span><strong>{[p.address,[p.postal,p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</strong></div><button type="button" aria-label={`${t.copy} ${t.address}`} onClick={()=>copy([p.address,[p.postal,p.city].filter(Boolean).join(' ')].filter(Boolean).join(', '))}><Copy/></button></div>}
   </div>}

   {tab==='contactos'&&<div className="bro-view">
    <div className="bro-view-head"><h2>{t.contacts}</h2></div>
    {p.phone&&p.whatsapp&&<a href={waHref(p.phone)} target="_blank" rel="noopener noreferrer" className="bro-line"><div><small>{t.whatsapp}</small><strong>{phoneLabel(p.phone)}</strong></div><span className="bro-line-icon wa"><MessageCircle/></span></a>}
    {p.phone&&<a href={telHref(p.phone)} className="bro-line"><div><small>{t.call}</small><strong>{phoneLabel(p.phone)}</strong></div><span className="bro-line-icon"><Phone/></span></a>}
    {p.email&&<a href={`mailto:${p.email}`} className="bro-line"><div><small>{t.email}</small><strong className="wrap">{p.email}</strong></div><span className="bro-line-icon"><Mail/></span></a>}
    {mapUrl&&<a href={mapUrl} target="_blank" rel="noopener noreferrer" className="bro-line"><div><small>{t.address}</small><strong className="wrap">{[p.address,[p.postal,p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')||p.city}</strong></div><span className="bro-line-icon"><Navigation/></span></a>}
    <div className="bro-legal"><h3><ShieldAlert/> {t.legal}</h3>
     {p.license&&<p><FileBadge/> {t.license}: {p.license}</p>}
     <p>{t.aima}</p>
     <a href={COMPLAINTS_URL} target="_blank" rel="noopener noreferrer"><BookOpen/> {t.complaints}</a>
    </div>
   </div>}
  </main>

  <nav className="bro-tabbar" aria-label={t.guide}><div>{tabs.map(([id,label,Icon])=><button key={id} type="button" className={tab===id?'on':''} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><Icon/><span>{label}</span></button>)}</div></nav>

  {sheet&&<SheetView t={t} onClose={()=>setSheet(null)} title={sheet.kind==='wifi'?t.wifi:sheet.kind==='text'?TEXT_TITLE[sheet.key][lang]:REC_LABEL[sheet.cat][lang]} icon={sheet.kind==='wifi'?Wifi:sheet.kind==='text'?TEXT_ICON[sheet.key]:REC_ICON[sheet.cat]}>
   {sheet.kind==='wifi'&&<div className="bro-wifi in-sheet">{wifiRows}</div>}
   {sheet.kind==='text'&&<><div className="bro-text">{rich(texts.find(x=>x.key===sheet.key)?.body||'')}</div>{sheet.key==='houseRules'&&rulesExtra}</>}
   {sheet.kind==='recs'&&<div className="bro-recs">{data.recommendations.filter(r=>r.category===sheet.cat).sort((a,b)=>(a.distanceM??Infinity)-(b.distanceM??Infinity)).map(recCard)}</div>}
  </SheetView>}
 </div>;
}

/** Janela que sobe do fundo no telemóvel (centrada no computador). Fecha com Esc, no X ou tocando fora. */
function SheetView({title,icon:Icon,t,onClose,children}:{title:string,icon:React.ComponentType,t:Record<string,string>,onClose:()=>void,children:React.ReactNode}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const prev=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';ref.current?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',key);return()=>{document.body.style.overflow='';window.removeEventListener('keydown',key);prev?.focus?.()}},[onClose]);
 return <div className="bro-sheet-wrap" onClick={onClose}>
  <div className="bro-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={e=>e.stopPropagation()}>
   <div className="bro-sheet-head"><span className="bro-tile-icon sm"><Icon/></span><h2>{title}</h2><button type="button" className="bro-x" aria-label={t.close} onClick={onClose}><X/></button></div>
   <div className="bro-sheet-body">{children}</div>
  </div>
 </div>;
}
