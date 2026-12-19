import {ArrowRight,BadgePercent,BedDouble,Check,ChevronDown,Clock,Coffee,KeyRound,MapPin,PawPrint,Phone,Star,Users,Wallet} from 'lucide-react';
import {HIGHLIGHTS,SITE_CATEGORIES,SITE_REGIONS,pickText} from '@/lib/site';
import {SITE_UI,amenityLabel} from '@/lib/site-i18n';
import {highlightsOf,type SiteProperty,type SiteQuote,type SiteRating} from '@/lib/site-server';
import {draftNear,draftPhotos,draftPicked} from '@/lib/site-draft';
import {fmtRating} from '@/lib/draft-format';
import type {Property} from '@/lib/property';
import {Shell,Rich,displayName,categoryOf,type SiteData} from '../views';
import {Gallery,MapBox,ShareButton} from '../bits';
import {MiraiFinder} from '../mirai';
import {href,photoSrc} from '../links';
import {DraftListing} from './listing';
import {DraftCard,NearIcon,type DraftCardData} from './card';

/** ESBOÇO da nova lista e da nova página de alojamento. Vive em /site/esboco, ao lado das páginas atuais, até ser aprovado. */
const BASE='esboco';
/** A nota só aparece a partir de 4,0 e com pelo menos 10 avaliações (a decidir com a equipa). */
const MIN_AVG=4,MIN_COUNT=10;
const shown=(r:SiteRating|undefined)=>r&&Math.round(r.avg*10)/10>=MIN_AVG&&r.count>=MIN_COUNT?r:null;
type Room=Property['rooms'][number];

const sleepsOf=(x:SiteProperty)=>Math.max(0,...x.p.rooms.map(r=>r.capacity||0))||x.p.site.capacity;
const isFlat=(r:Room)=>/^(Apartamento|Estúdio)/.test(r.category);
const tOf=(r:Room)=>r.category==='Estúdio (T0)'?0:Number(r.category.match(/T(\d)/)?.[1]??-1);
/** "Apartamentos T0 a T2, até 6 pessoas" / "Quartos para 1 a 4 pessoas" */
function roomsLine(x:SiteProperty){
 const flats=x.p.rooms.filter(isFlat),n=sleepsOf(x),up=`até ${n} ${n===1?'pessoa':'pessoas'}`;
 if(flats.length===x.p.rooms.length&&flats.length){const t=flats.map(tOf).filter(v=>v>=0),a=Math.min(...t),b=Math.max(...t);return `${a===b?`T${a}`:`T${a} a T${b}`}, ${up}`}
 return flats.length?`Quartos e apartamentos, ${up}`:`Quartos ${up}`;
}
const EN:[RegExp,string][]=[[/^Superior (Twin|Double|Triple) Room$/i,'$1 Room Superior'],[/^Eco (Twin|Double) Room$/i,'$1 Room Eco'],[/Studio Apartment T0/i,'Estúdio T0'],[/1 Bedroom Apartment( T1)?/i,'Apartamento T1'],[/2 Bedroom Apartment/i,'Apartamento T2'],[/Studio Family/i,'Estúdio familiar'],[/Studio/i,'Estúdio'],[/Double Room/i,'Quarto duplo'],[/Twin Room/i,'Quarto twin'],[/Triple Room/i,'Quarto triplo'],[/Quadruple Room/i,'Quarto quádruplo'],[/Family Room/i,'Quarto familiar'],[/Single Room/i,'Quarto individual'],[/\+ 1 Single Bed/i,'+ cama individual'],[/Economic\b/i,'económico'],[/Superior/,'superior'],[/^T(\d)/,'Apartamento T$1'],[/^Apartamento T0\s*\/\s*/,'']];
/** Nome da tipologia em português (no hub muitas estão em inglês). */
const roomName=(n:string)=>EN.reduce((s,[a,b])=>s.replace(a,b),n.trim());
const BEDS:Record<string,[string,string]>={double:['cama de casal','camas de casal'],single:['cama individual','camas individuais'],sofa_double:['sofá-cama de casal','sofás-cama de casal'],sofa_single:['sofá-cama individual','sofás-cama individuais'],bunk:['beliche','beliches'],extra:['cama extra','camas extra']};
const bedsOf=(r:Room)=>(r.bedding||[]).filter(b=>BEDS[b.type]&&Number(b.count)>0).map(b=>`${b.count} ${BEDS[b.type][Number(b.count)===1?0:1]}`).join(' + ');
const hasBreakfast=(x:SiteProperty)=>x.p.amenities.some(a=>a.enabled&&/^pequeno[- ]almo/i.test(a.label.trim()));
const TAGS=['pool','parking','kitchenette','ac','natureview','heating'] as const;
const TAG_LABEL:Record<string,string>={pool:'Piscina',parking:'Estacionamento',kitchenette:'Kitchenette',ac:'Ar condicionado',natureview:'Vista natureza',heating:'Aquecimento',beach:'Perto da praia',breakfast:'Pequeno-almoço'};

function draftCard(x:SiteProperty,ratings:Map<string,SiteRating>):DraftCardData{
 const hl=highlightsOf(x.p),breakfast=hasBreakfast(x),photos=draftPhotos(x.slug,x.photos),near=draftNear(x.slug)[0];
 const keys=[...(hl.includes('pool')?['pool']:[]),...(breakfast?['breakfast']:[]),...TAGS.filter(k=>k!=='pool'&&hl.includes(k))].slice(0,3);
 return {slug:x.slug,href:href('pt',`${BASE}/${x.slug}`),name:displayName(x.p.name),city:x.p.city.trim(),region:x.region||'',regionLabel:SITE_REGIONS.find(r=>r.key===x.region)?.label.pt||'',category:categoryOf(x),photos:photos.slice(0,draftPicked(x.slug,x.photos)||5),near:near&&near.kind!=='a'?near:null,sleeps:sleepsOf(x),rooms:roomsLine(x),tags:keys.map(key=>({key,label:TAG_LABEL[key]})),highlights:hl,breakfast,rating:shown(ratings.get(x.p.id))};
}
const Notice=({to,children}:{to:string,children:React.ReactNode})=><div className="wd-notice"><p><b>Esboço.</b> {children}</p><a href={to}>Ver a versão atual<ArrowRight/></a></div>;

export function DraftListingPage({data,ratings}:{data:SiteData,ratings:Map<string,SiteRating>}){
 const cards=data.props.map(x=>draftCard(x,ratings));
 const regions=SITE_REGIONS.filter(r=>cards.some(c=>c.region===r.key)).map(r=>({value:r.key,label:r.label.pt}));
 const types=SITE_CATEGORIES.filter(t=>cards.some(c=>c.category===t)).map(t=>({value:t,label:t}));
 const tags=['pool','beach','parking','ac','kitchenette','breakfast'].filter(k=>cards.some(c=>k==='breakfast'?c.breakfast:c.highlights.includes(k))).map(k=>({value:k,label:TAG_LABEL[k]}));
 return <Shell data={data} path="propriedades"><div className="wd">
  <Notice to={href('pt','propriedades')}>Proposta para a lista e para o cartão dos alojamentos.</Notice>
  <header className="wd-head"><h1>Onde queres ficar?</h1><p>Escolhe as datas para veres preços, ou explora os alojamentos.</p><div className="wd-finder"><MiraiFinder/></div></header>
  <DraftListing cards={cards} regions={regions} types={types} tags={tags}/>
 </div></Shell>;
}

export function DraftPropertyPage({data,x,ratings,quotes}:{data:SiteData,x:SiteProperty,ratings:Map<string,SiteRating>,quotes:SiteQuote[]}){
 const {props}=data,t=SITE_UI.pt,p=x.p,s=p.site,name=displayName(p.name),near=draftNear(x.slug),photos=draftPhotos(x.slug,x.photos),rating=shown(ratings.get(p.id)),region=SITE_REGIONS.find(r=>r.key===x.region);
 const tx=(k:'description'|'notes'|'deposit'|'rules'|'children')=>pickText(s[k],'pt');
 const hl=highlightsOf(p),hub=new Set<string>(HIGHLIGHTS.filter(h=>hl.includes(h.key)&&h.hub).map(h=>h.hub.toLowerCase()));
 const offers=[...new Map([...HIGHLIGHTS.filter(h=>hl.includes(h.key)&&h.key!=='location'&&h.key!=='beach').map(h=>({label:h.label.pt as string,icon:h.key as string})),...p.amenities.filter(a=>a.enabled&&!hub.has(a.label.toLowerCase())).map(a=>({label:amenityLabel(a.label,'pt'),icon:''}))].map(o=>[o.label.toLowerCase(),o])).values()];
 const address=[p.address,p.postal,p.city].map(v=>v.trim()).filter(Boolean).join(', ')||`${p.name}, ${p.city}`,phone=p.phone.trim(),tel=phone.replace(/[^\d+]/g,'');
 const paras=(tx('description')||p.description).split(/\n{2,}/).filter(v=>v.trim()),intro=paras.slice(0,2).join('\n\n'),rest=paras.slice(2).join('\n\n');
 const deposit=tx('deposit'),noPets=/^\s*(not|n[ãa]o)\b/i.test(p.policies?.pets||'')||/animais[^.]*n[ãa]o s[ãa]o permitidos/i.test(tx('rules'));
 const facts:[React.ReactNode,string,string][]=[[<Users key="i"/>,'Lotação',roomsLine(x)]];
 if(near[0]&&near[0].kind!=='a')facts.push([<NearIcon key="i" kind={near[0].kind}/>,near[0].label,`a ${near[0].distance}`]);
 if(x.checkin)facts.push([<KeyRound key="i"/>,'Check-in',`a partir das ${x.checkin}`]);
 if(hasBreakfast(x))facts.push([<Coffee key="i"/>,'Pequeno-almoço','disponível no local']);
 else if(hl.includes('parking'))facts.push([<MapPin key="i"/>,'Estacionamento','gratuito']);
 const know:[React.ReactNode,string,string][]=[];
 if(x.checkin)know.push([<KeyRound key="i"/>,'Check-in',`${x.checkin}${x.checkinEnd?` às ${x.checkinEnd}`:''}`]);
 if(x.checkout)know.push([<Clock key="i"/>,'Check-out',`até às ${x.checkout}`]);
 if(deposit)know.push([<Wallet key="i"/>,'Caução',/^n[ãa]o é exigida/i.test(deposit)?'Não é pedida':deposit.match(/\d+\s*€(\s*por pessoa)?/)?.[0]||'Sob condições']);
 if(noPets)know.push([<PawPrint key="i"/>,'Animais','Não são permitidos']);
 const more=([['Notas',tx('notes')],['Caução',deposit],['Regras de convivência',tx('rules')],['Crianças e ocupação',tx('children')],['Licença',p.license.trim()]] as const).filter(([,v])=>v);
 const picked=photos.slice(0,draftPicked(x.slug,x.photos)),rooms=p.rooms.map(r=>({id:r.id,name:roomName(r.name),beds:bedsOf(r),sleeps:r.capacity,area:String(r.area||'').replace(/[^\d.,]/g,''),photo:picked.find(id=>x.roomPhotos[r.id]?.includes(id))||x.roomPhotos[r.id]?.[0]}));
 const RoomRow=({r}:{r:typeof rooms[number]})=><li><div className="wd-room-img">{r.photo?<img src={photoSrc(r.photo,480)} alt="" loading="lazy"/>:<BedDouble/>}</div><div><h3>{r.name}</h3><p><Users/>Até {r.sleeps} {r.sleeps===1?'pessoa':'pessoas'}{r.area&&` · ${r.area} m²`}</p>{r.beds&&<p><BedDouble/>{r.beds}</p>}</div><a className="wd-cta" href="#reservar" aria-label={`Ver preços: ${r.name}`}>Ver preços</a></li>;
 const same=props.filter(o=>o.slug!==x.slug&&o.region===x.region),flat=categoryOf(x);
 const similar=[...same].sort((a,b)=>Number(b.p.city===p.city)-Number(a.p.city===p.city)||Number(categoryOf(b)===flat)-Number(categoryOf(a)===flat)).slice(0,3);
 const links:[string,string][]=[['sobre','Sobre'],['quartos',p.rooms.every(isFlat)?'Apartamentos':'Quartos'],['comodidades','Comodidades'],['localizacao','Localização'],...(rating&&quotes.length?[['comentarios','Comentários'] as [string,string]]:[]),['saber','Antes de reservar']];
 return <Shell data={data} path={`propriedades/${x.slug}`} hotelId={s.miraiId||undefined}><div className="wd wd-prop">
  <Notice to={href('pt',`propriedades/${x.slug}`)}>Proposta para a página do alojamento.</Notice>
  <header className="wd-phead"><div><nav aria-label="Caminho"><a href={href('pt',BASE)}>Alojamentos</a>{region&&<><span>/</span><a href={`${href('pt',BASE)}?regiao=${region.key}`}>{region.label.pt}</a></>}</nav>
   <h1>{name}</h1><p>{rating&&<a href="#comentarios" className="wd-rate"><Star/><b>{fmtRating(rating.avg)}</b> ({rating.count} avaliações)</a>}<a href="#localizacao"><MapPin/>{[p.address.trim(),p.city.trim()].filter(Boolean).join(', ')}</a></p></div><ShareButton label={t.share} copied={t.copied} title={name}/></header>
  <Gallery tiles={5} photos={photos} name={name} labels={{gallery:t.gallery,close:t.close,prev:t.prev,next:t.next,count:t.photos(photos.length),photoOf:photos.map((_,i)=>t.photoOf(i+1,photos.length))}}/>
  <div className="wd-layout">
   <aside className="wd-book" id="reservar"><div><h2>Reserva direta</h2><MiraiFinder layout="column"/>
    <ul><li><BadgePercent/><span>6% de desconto para membros do Club. <a href={href('pt','signup')}>Aderir é gratuito</a></span></li><li><Check/><span>Upgrade de categoria para membros, se houver disponibilidade e fora da época alta</span></li>{phone&&<li><Phone/><span>Falas com quem te vai receber: <a href={`tel:${tel}`}>{phone}</a></span></li>}</ul></div></aside>
   <div className="wd-main">
    <ul className="wd-facts">{facts.map(([i,a,b])=><li key={a}>{i}<span><b>{a}</b>{b}</span></li>)}</ul>
    <nav className="wd-jump" aria-label="Nesta página">{links.map(([id,l])=><a key={id} href={`#${id}`}>{l}</a>)}</nav>
    <section id="sobre"><h2>Sobre o alojamento</h2><Rich text={intro}/>{rest&&<details className="wd-more"><summary>Ler a descrição completa<ChevronDown/></summary><Rich text={rest}/></details>}</section>
    {rooms.length>0&&<section id="quartos"><h2>{links[1][1]}</h2><ul className="wd-rooms">{rooms.slice(0,5).map(r=><RoomRow key={r.id} r={r}/>)}</ul>{rooms.length>5&&<details className="wd-more"><summary>Ver mais {rooms.length-5} {rooms.length===6?'opção':'opções'}<ChevronDown/></summary><ul className="wd-rooms">{rooms.slice(5).map(r=><RoomRow key={r.id} r={r}/>)}</ul></details>}</section>}
    {offers.length>0&&<section id="comodidades"><h2>Comodidades</h2><ul className="wd-offers">{offers.map(o=><li key={o.label}>{o.icon?<img src={`/site-icons/${o.icon}.svg`} alt="" width="24" height="24"/>:<Check/>}{o.label}</li>)}</ul></section>}
    <section id="localizacao"><h2>Localização</h2>{near.length>0&&<ul className="wd-dist">{near.map(n=><li key={n.label}><NearIcon kind={n.kind}/><span>{n.label}</span><b>{n.distance}</b></li>)}</ul>}<p className="wd-address"><MapPin/>{address}</p><MapBox query={address} show={t.showMap} note={t.mapNote} open={t.openMaps}/></section>
    {rating&&quotes.length>0&&<section id="comentarios"><h2>O que dizem os hóspedes</h2><div className="wd-score"><b>{fmtRating(rating.avg)}</b><span>Média de {rating.count} avaliações feitas no Google.<br/>Em baixo, os comentários de 5 estrelas mais recentes.</span></div><ul className="wd-quotes">{quotes.map((q,i)=><li key={i}><blockquote>{q.body}</blockquote><p><b>{q.author}</b>{/^\d{4}-\d{2}/.test(q.date)&&new Intl.DateTimeFormat('pt-PT',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(q.date))}</p></li>)}</ul></section>}
    <section id="saber"><h2>Antes de reservar</h2><ul className="wd-know">{know.map(([i,a,b])=><li key={a}>{i}<span>{a}</span><b>{b}</b></li>)}</ul>{more.map(([l,v])=><details className="wd-acc" key={l}><summary>{l}<ChevronDown/></summary><Rich text={v}/></details>)}</section>
   </div>
  </div>
  {similar.length>0&&<section className="wd-similar"><h2>Outras opções {region?.key==='fatima'?'em Fátima':region?.key==='alentejo'?'no Alentejo':'no Algarve'}</h2><div className="wd-grid">{similar.map(o=><DraftCard key={o.slug} c={draftCard(o,ratings)}/>)}</div></section>}
  <div className="wd-fab"><span><b>{name}</b>{roomsLine(x)}</span><a href="#reservar">Ver preços</a></div>
 </div></Shell>;
}
