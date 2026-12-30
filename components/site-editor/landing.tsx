"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowLeft,ArrowUp,CalendarDays,Copy,ExternalLink,Eye,Hotel,Languages,LoaderCircle,Megaphone,PencilLine,Plus,Save,Search,Trash2,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Skeleton} from '@/components/ui/skeleton';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {toast} from 'sonner';
import {translateTexts} from '@/components/site-texts';
import {ImageField} from '@/components/site-image-field';
import {TextField} from './text-field';
import {getAt,setAt,type TextSpec} from './config';
import {href,photoSrc} from '@/components/site/links';
import {slugify} from '@/lib/careers';
import {lisbonToday} from '@/lib/wallet';
import {SITE_LANGS,SITE_LANG_LABEL,SITE_REGIONS,siteMediaUrl,type SiteLang,type SiteText} from '@/lib/site';
import {LANDING_PRESETS,LANDING_SKINS,LANDING_STATUS_LABEL,duplicateLanding,landingSchema,landingStatus,newLanding,type Landing,type LandingProperty} from '@/lib/landing';

type Api={landings?:Landing[],properties?:LandingProperty[],landing?:Landing,error?:string,path?:string};
const OTHER=['en','es','fr'] as const;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const publicUrl=(l:Landing,lang:SiteLang='pt')=>href(lang,l.slug),previewUrl=(l:Landing,lang:SiteLang='pt')=>`/site/previsualizar/${l.id}?lang=${lang}`;
const day=(v:string)=>v?v.split('-').reverse().join('/'):'';
const period=(l:Landing)=>l.startDay&&l.endDay?`${day(l.startDay)} a ${day(l.endDay)}`:l.endDay?`Até ${day(l.endDay)}`:l.startDay?`Desde ${day(l.startDay)}`:'Sem datas';
type Block={title:string,desc?:string,image?:{path:'heroImage'|'storyImage',label:string,help:string},texts:TextSpec[]};
/** Secções com texto, pela ordem em que aparecem na página. */
const BLOCKS:Block[]=[
 {title:'Skin',desc:'O desenho que veste o topo e os lados da página. O selo do desconto, a contagem e o código aparecem sozinhos.',image:{path:'heroImage',label:'Imagem própria (opcional)',help:'Substitui os azulejos. Na horizontal, com pelo menos 1920 px; o centro fica tapado pelos alojamentos.'},
  texts:[{path:'kicker',label:'Antetítulo',rows:1,max:80},{path:'title',label:'Título',rows:2,max:120,hint:'Fica melhor em duas linhas curtas.'},{path:'subtitle',label:'Subtítulo',rows:2,max:240}]},
 {title:'Título dos alojamentos',desc:'Aparece por cima dos cartões dos alojamentos em destaque.',texts:[{path:'offersTitle',label:'Título',rows:1,max:120},{path:'offersText',label:'Texto (opcional)',rows:2,max:600}]},
 {title:'Texto da campanha',desc:'Bloco com texto e imagem. Sem título nem texto, não aparece.',image:{path:'storyImage',label:'Imagem ao lado do texto',help:'Opcional. Sem imagem, o texto fica centrado.'},
  texts:[{path:'storyKicker',label:'Antetítulo',rows:1,max:60},{path:'storyTitle',label:'Título',rows:1,max:120},{path:'storyText',label:'Texto',rows:6,max:3000,hint:'Uma linha em branco separa parágrafos.',tools:['bold','list']}]},
 {title:'Passos',desc:'Até 3 passos numerados. Os que ficarem vazios não aparecem.',texts:[{path:'stepsTitle',label:'Título da secção',rows:1,max:120},...[0,1,2].flatMap((i):TextSpec[]=>[{path:`steps.${i}.title`,label:`Passo ${i+1}: título`,rows:1,max:80},{path:`steps.${i}.text`,label:`Passo ${i+1}: texto`,rows:2,max:240}])]},
 {title:'Condições',desc:'Letras pequenas no fim da página. Confirma-as em cada campanha.',texts:[{path:'conditions',label:'Condições da campanha',rows:5,max:3000,tools:['bold','list']}]},
 {title:'Google e partilhas',desc:'O que aparece no separador do browser e quando alguém partilha o link. Vazio: usa o título e o subtítulo.',texts:[{path:'seoTitle',label:'Título',rows:1,max:120},{path:'seoDescription',label:'Descrição',rows:2,max:320}]},
];
const TEXTS=BLOCKS.flatMap(b=>b.texts);

/** Website → Landing pages: lista das campanhas e editor do modelo único (só administradores). */
export function LandingEditor({onStateChange}:{onStateChange:(s:{dirty:boolean,busy:boolean})=>void}){
 const [list,setList]=useState<Landing[]|null>(null),[props,setProps]=useState<LandingProperty[]>([]),[error,setError]=useState(''),[edit,setEdit]=useState<Landing|null>(null),[choosing,setChoosing]=useState(false),[removing,setRemoving]=useState<Landing|null>(null);
 const load=useCallback(async()=>{setError('');try{const r=await fetch('/api/site/landing',{cache:'no-store'});const d=await r.json() as Api;if(!r.ok||!d.landings)throw Error(d.error||'Não foi possível carregar.');setList(d.landings);setProps(d.properties||[])}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar.')}},[]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>()=>onStateChange({dirty:false,busy:false}),[onStateChange]);
 async function remove(l:Landing){
  try{const r=await fetch(`/api/site/landing?id=${l.id}&version=${l.version}`,{method:'DELETE'});const d=await r.json().catch(()=>({})) as Api;if(!r.ok)throw Error(d.error);toast.success('Landing page eliminada.')}
  catch(e){toast.error(e instanceof Error&&e.message?e.message:'Não foi possível eliminar.')}finally{load()}
 }
 if(error)return <div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>;
 if(!list)return <div className="loading-list"><Skeleton className="h-24"/><Skeleton className="h-24"/></div>;
 const taken=list.map(l=>l.slug);
 if(edit)return <LandingForm key={edit.id} value={edit} props={props} onStateChange={onStateChange} onClose={()=>{setEdit(null);load()}} onSaved={l=>setList(v=>[l,...(v||[]).filter(x=>x.id!==l.id)])}/>;
 const cover=(l:Landing)=>{const id=props.find(p=>p.id===l.items[0]?.propertyId)?.cover;return siteMediaUrl(l.heroImage)||(id?photoSrc(id,480):'')};
 const presets=<div className="lp-presets">{LANDING_PRESETS.map(p=><button key={p.id} type="button" onClick={()=>{setChoosing(false);setEdit(newLanding(crypto.randomUUID(),p.id,lisbonToday(),taken))}}><strong>{p.label}</strong><span>{p.desc}</span></button>)}</div>;
 return <>
  {(choosing||!list.length)&&<section className="panel se-section"><div className="se-section-head lp-choose"><div><h3>{list.length?'Nova landing page':'Cria a primeira landing page'}</h3><p>Escolhe um ponto de partida. Os textos vêm preenchidos nas 4 línguas e podes mudar tudo. Fica em rascunho até a publicares.</p></div>{list.length>0&&<Button variant="ghost" size="icon" aria-label="Fechar" onClick={()=>setChoosing(false)}><X/></Button>}</div>{presets}</section>}
  {list.length>0&&<section className="panel lp-list"><div className="panel-heading"><h2>{list.length} {list.length===1?'landing page':'landing pages'}</h2>{!choosing&&<Button size="sm" onClick={()=>setChoosing(true)}><Plus/> Nova landing page</Button>}</div>
   <ul>{list.map(l=>{const s=landingStatus(l),img=cover(l);return <li key={l.id}>
    <button type="button" className="lp-row" onClick={()=>setEdit(l)}><span className="lp-thumb">{img?<img src={img} alt="" loading="lazy"/>:<Megaphone/>}</span>
     <span className="lp-info"><span className="lp-name"><strong>{l.name}</strong><em className={`lp-tag ${s}`}>{LANDING_STATUS_LABEL[s]}</em></span><span className="lp-meta"><span><CalendarDays/>{period(l)}</span><span><Hotel/>{l.items.length} {l.items.length===1?'alojamento':'alojamentos'}</span>{l.discount>0&&<span className="lp-pct">{l.upTo?'até ':''}-{l.discount}%</span>}</span></span></button>
    <span className="lp-actions"><Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${l.name}`} onClick={()=>setEdit(l)}><PencilLine/></Button><Button variant="ghost" size="icon" asChild><a href={l.published?publicUrl(l):previewUrl(l)} target="_blank" rel="noopener" title={l.published?'Ver no site':'Pré-visualizar'} aria-label={`${l.published?'Ver no site':'Pré-visualizar'}: ${l.name}`}>{l.published?<ExternalLink/>:<Eye/>}</a></Button><Button variant="ghost" size="icon" title="Duplicar" aria-label={`Duplicar ${l.name}`} onClick={()=>setEdit(duplicateLanding(l,crypto.randomUUID(),taken))}><Copy/></Button><Button variant="ghost" size="icon" title="Eliminar" aria-label={`Eliminar ${l.name}`} onClick={()=>setRemoving(l)}><Trash2/></Button></span>
   </li>})}</ul></section>}
  <AlertDialog open={!!removing} onOpenChange={o=>!o&&setRemoving(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Eliminar “{removing?.name}”?</AlertDialogTitle><AlertDialogDescription>A página deixa de existir e o link deixa de funcionar. Não dá para recuperar. Para a esconder só por agora, edita-a e tira-a do site.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="confirm-action" onClick={()=>{if(removing)remove(removing);setRemoving(null)}}>Eliminar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </>;
}

function LandingForm({value,props,onStateChange,onClose,onSaved}:{value:Landing,props:LandingProperty[],onStateChange:(s:{dirty:boolean,busy:boolean})=>void,onClose:()=>void,onSaved:(l:Landing)=>void}){
 const [l,setL]=useState(value),[base,setBase]=useState(value),[lang,setLang]=useState<SiteLang>('pt'),[busy,setBusy]=useState(false),[translating,setTranslating]=useState(false),[errors,setErrors]=useState<Record<string,string>>({}),[leaving,setLeaving]=useState(false);
 const slugTouched=useRef(!!value.slug),isNew=base.version===0,dirty=isNew||!same(l,base),status=landingStatus(base);
 useEffect(()=>{onStateChange({dirty,busy:busy||translating})},[dirty,busy,translating,onStateChange]);
 useEffect(()=>{if(!dirty)return;const h=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h)},[dirty]);
 const saveRef=useRef<()=>void>(()=>{});
 useEffect(()=>{saveRef.current=()=>{if(dirty)save()}});
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveRef.current()}};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[]);
 const top=useRef<HTMLDivElement>(null);useEffect(()=>{const el=top.current;if(el&&el.getBoundingClientRect().top<0)el.scrollIntoView({block:'start'})},[]);
 const set=(path:string,v:unknown)=>{setL(cur=>setAt(cur,path,v));setErrors(e=>{const k=Object.keys(e).filter(x=>!(x===path||path.startsWith(x+'.')));return k.length===Object.keys(e).length?e:Object.fromEntries(k.map(x=>[x,e[x]]))})};
 function fail(path:string,message:string){
  setErrors({[path]:message});toast.error(message);if(path==='title')setLang('pt');
  setTimeout(()=>{const el=document.getElementById(`lp-${path}`)||document.getElementById(`se-${path.replace(/\./g,'-')}`);el?.scrollIntoView({block:'center'});el?.focus()},60);
 }
 async function save(published=l.published){
  if(busy||translating)return;const next={...l,published},v=landingSchema.safeParse(next);
  if(!v.success){const i=v.error.issues[0],full=i.path.join('.');fail(TEXTS.find(t=>full===t.path||full.startsWith(t.path+'.'))?.path||(full.startsWith('items')?'items':full),i.message);return}
  setBusy(true);setErrors({});
  try{const r=await fetch('/api/site/landing',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});const d=await r.json().catch(()=>({})) as Api;
   if(!r.ok||!d.landing){if(d.path)fail(d.path,d.error||'Revê os campos.');else throw Error(d.error||'Não foi possível guardar.');return}
   const saved=d.landing;setL(saved);setBase(saved);onSaved(saved);toast.success(published&&!base.published?'Landing page publicada.':!published&&base.published?'Landing page retirada do site.':published?'Alterações publicadas no site.':'Rascunho guardado.')}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível guardar.')}finally{setBusy(false)}
 }
 const textAt=(o:Landing,path:string)=>getAt(o,path) as SiteText;
 const stateOf=(path:string,x:SiteLang):'ok'|'missing'|'stale'=>{const t=textAt(l,path),b=textAt(base,path);if(x==='pt'||!t.pt.trim())return 'ok';if(!t[x].trim())return 'missing';return t.pt!==b.pt&&t[x]===b[x]?'stale':'ok'};
 const todo=(x:SiteLang)=>TEXTS.filter(t=>stateOf(t.path,x)!=='ok').length,pending=TEXTS.filter(t=>OTHER.some(x=>stateOf(t.path,x)!=='ok'));
 async function translate(){
  if(translating||busy)return;const items=pending.map(t=>({id:t.path,max:t.max,text:textAt(l,t.path).pt,langs:OTHER.filter(x=>stateOf(t.path,x)!=='ok')}));if(!items.length)return;setTranslating(true);
  try{const out=await translateTexts(items.map(({id,text})=>({id,text})));
   setL(cur=>items.reduce((o,i)=>textAt(o,i.id).pt!==i.text?o:i.langs.reduce((q,x)=>{const v=out[i.id]?.[x];return v?setAt(q,`${i.id}.${x}`,v.slice(0,i.max)):q},o),cur));toast.success('Traduções preenchidas. Revê e guarda.')}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível traduzir.')}finally{setTranslating(false)}
 }
 const err=(p:string)=>errors[p]&&<p className="field-error" role="alert">{errors[p]}</p>;
 const number=(v:string,max=90)=>Math.min(max,Number(v.replace(/\D/g,'').slice(0,2)||0));
 const dateField=(p:'startDay'|'endDay'|'stayFrom'|'stayTo',label:string)=><div className="field"><label htmlFor={`lp-${p}`}>{label}</label><Input id={`lp-${p}`} type="date" value={l[p]} aria-invalid={!!errors[p]} onChange={e=>set(p,e.target.value)}/>{err(p)}</div>;
 return <div className="lp-form" ref={top}>
  <header className="lp-head"><Button variant="ghost" disabled={busy} onClick={()=>dirty?setLeaving(true):onClose()}><ArrowLeft/> Landing pages</Button>
   <div className="lp-title"><h3>{l.name||'Nova landing page'}</h3><em className={`lp-tag ${status}`}>{LANDING_STATUS_LABEL[status]}</em></div>
   <div className="lp-head-actions">{!isNew&&<Button variant="outline" disabled={dirty} asChild={!dirty} title={dirty?'Guarda primeiro para veres as alterações':undefined}>{dirty?<><Eye/> Pré-visualizar</>:<a href={base.published?publicUrl(base,lang):previewUrl(base,lang)} target="_blank" rel="noopener">{base.published?<ExternalLink/>:<Eye/>} {base.published?'Ver no site':'Pré-visualizar'}</a>}</Button>}
    {base.published?<Button variant="outline" disabled={busy||translating} onClick={()=>save(false)}>Tirar do site</Button>:<Button disabled={busy||translating} onClick={()=>save(true)}>{busy?<LoaderCircle className="spin"/>:<Megaphone/>} Publicar</Button>}</div></header>
  <section className="panel se-section"><div className="se-section-head"><h3>Oferta</h3><p>O desconto é mostrado na página, mas o preço é calculado pela Mirai: cria lá a promoção ou o código antes de publicares.</p></div>
   <div className="lp-grid">
    <div className="field"><label htmlFor="lp-name">Nome da campanha</label><Input id="lp-name" maxLength={80} value={l.name} placeholder="Ex.: Deals of the Week" aria-invalid={!!errors.name} onChange={e=>{const n=e.target.value;set('name',n);if(!slugTouched.current)set('slug',slugify(n))}}/>{err('name')||<p className="field-help">Só para vocês, no Hub.</p>}</div>
    <div className="field"><label htmlFor="lp-slug">Endereço</label><div className="lp-slug"><span>/</span><Input id="lp-slug" maxLength={80} value={l.slug} aria-invalid={!!errors.slug} onChange={e=>{slugTouched.current=true;set('slug',e.target.value.toLowerCase().replace(/\s+/g,'-'))}}/></div>{err('slug')||(base.published&&l.slug!==base.slug?<p className="field-help">O link antigo deixa de funcionar.</p>:null)}</div>
    <div className="field"><label htmlFor="lp-discount">Desconto (%)</label><div className="lp-discount"><Input id="lp-discount" inputMode="numeric" value={l.discount||''} placeholder="0" aria-invalid={!!errors.discount} onChange={e=>set('discount',number(e.target.value))}/><label className="check-line"><input type="checkbox" checked={l.upTo} onChange={e=>set('upTo',e.target.checked)}/> Mostrar “até”</label></div>{err('discount')}</div>
    <div className="field"><label htmlFor="lp-promoCode">Código promocional (opcional)</label><Input id="lp-promoCode" maxLength={40} value={l.promoCode} placeholder="Ex.: UMBRAL20" aria-invalid={!!errors.promoCode} onChange={e=>set('promoCode',e.target.value.trim())}/>{err('promoCode')||<p className="field-help">Vai já preenchido no motor de reservas.</p>}</div>
    {dateField('startDay','Primeiro dia')}{dateField('endDay','Último dia')}
    {dateField('stayFrom','Estadias desde')}{dateField('stayTo','Estadias até')}
   </div>
   <p className="field-help">Primeiro e último dia: quando a campanha está no ar. Estadias: datas em que se pode dormir com este preço (opcional).</p>
   <label className="gb-switch lp-timer"><Switch checked={l.showTimer} onCheckedChange={v=>set('showTimer',v===true)}/><div><strong>Contagem decrescente</strong><span>{l.endDay?`Conta até às 23:59 de ${day(l.endDay)}, hora de Lisboa. Depois, a página passa sozinha a “campanha terminada”.`:'Escolhe o último dia da campanha para a contagem aparecer.'}</span></div></label>
   <label className="gb-switch lp-engine"><input type="checkbox" checked={l.showFinder} onChange={e=>set('showFinder',e.target.checked)}/><div><strong>Mostrar o motor de reservas da Mirai</strong><span>{l.showFinder?'A pesquisa de datas e hóspedes aparece por cima dos alojamentos.':'A página mostra só os alojamentos. Quem quiser reservar abre um deles e escolhe lá as datas.'}</span></div></label>
  </section>
  <PropertyPicker l={l} props={props} error={errors.items} onChange={items=>set('items',items)} parse={number}/>
  <div className="se-langbar"><div className="se-langs" role="group" aria-label="Língua dos textos">{SITE_LANGS.map(x=>{const n=todo(x);return <button key={x} type="button" aria-pressed={lang===x} title={n?`${n} por traduzir`:undefined} onClick={()=>setLang(x)}>{SITE_LANG_LABEL[x]}{n>0&&<em>{n}</em>}</button>})}</div>
   {translating?<Button variant="outline" size="sm" disabled><LoaderCircle className="spin"/> A traduzir…</Button>:pending.length>0&&<Button variant="outline" size="sm" onClick={translate}><Languages/> Traduzir {pending.length} {pending.length===1?'texto':'textos'}</Button>}</div>
  {BLOCKS.map(b=><section className="panel se-section" key={b.title}><div className="se-section-head"><h3>{b.title}</h3>{b.desc&&<p>{b.desc}</p>}</div>
   {b.title==='Skin'&&<div className="lp-skins" role="group" aria-label="Cor da skin">{LANDING_SKINS.map(k=><button key={k.id} type="button" aria-pressed={l.skin===k.id} onClick={()=>set('skin',k.id)}><i className={k.id}/>{k.label}</button>)}</div>}
   <div className={`se-body${b.image?' has-media':''}`}>{b.image&&<div className="se-media n1"><ImageField label={b.image.label} help={b.image.help} value={l[b.image.path]} error={errors[b.image.path]} onChange={v=>set(b.image!.path,v)}/></div>}
    <div className={`se-fields${b.title==='Passos'?' lp-steps':''}`}>{b.texts.map(t=><TextField key={t.path} spec={t} value={textAt(l,t.path)} lang={lang} state={stateOf(t.path,lang)} error={errors[t.path]} onChange={v=>set(`${t.path}.${lang}`,v)}/>)}</div></div></section>)}
  {dirty&&<div className="site-savebar se-savebar" role="status"><span>{isNew?'Esta página ainda não foi guardada':'Alterações por guardar'}</span><div><button type="button" disabled={busy} onClick={()=>isNew?setLeaving(true):(setL(base),setErrors({}))}>Descartar</button><Button onClick={()=>save()} disabled={busy||translating}>{busy?<LoaderCircle className="spin"/>:<Save/>} {l.published?'Guardar':'Guardar rascunho'}</Button></div></div>}
  <AlertDialog open={leaving} onOpenChange={setLeaving}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Sair sem guardar?</AlertDialogTitle><AlertDialogDescription>{isNew?'Esta landing page ainda não foi guardada e vai perder-se.':'As alterações desta landing page vão perder-se.'}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Continuar a editar</AlertDialogCancel><AlertDialogAction className="confirm-action" onClick={onClose}>Sair sem guardar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </div>;
}

/** Escolha dos alojamentos em destaque: os escolhidos em cima, por ordem e com desconto próprio; os outros em baixo, com pesquisa. */
function PropertyPicker({l,props,error,onChange,parse}:{l:Landing,props:LandingProperty[],error?:string,onChange:(items:Landing['items'])=>void,parse:(v:string)=>number}){
 const [q,setQ]=useState(''),[region,setRegion]=useState('');
 const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),picked=useMemo(()=>new Set(l.items.map(i=>i.propertyId)),[l.items]);
 const rest=props.filter(p=>!picked.has(p.id)&&(!region||p.region===region)&&norm(`${p.name} ${p.city}`).includes(norm(q.trim())));
 const move=(i:number,d:-1|1)=>{const n=[...l.items];[n[i],n[i+d]]=[n[i+d],n[i]];onChange(n)};
 const thumb=(p?:LandingProperty)=>p?.cover?<img src={photoSrc(p.cover,480)} alt="" loading="lazy"/>:<span className="lp-nophoto"><Hotel/></span>;
 return <section className="panel se-section" id="lp-items" tabIndex={-1}><div className="se-section-head"><h3>Alojamentos em destaque{l.items.length>0&&` (${l.items.length})`}</h3><p>Aparecem por esta ordem. Deixa o desconto vazio para usar o da campanha{l.discount?` (${l.discount}%)`:''}, ou escreve outro só para esse alojamento.</p></div>
  {error&&<p className="field-error" role="alert">{error}</p>}
  {l.items.length>0&&<ol className="lp-picked">{l.items.map((it,i)=>{const p=props.find(x=>x.id===it.propertyId),name=p?.name||'Alojamento fora do site';return <li key={it.propertyId}>{thumb(p)}<div><strong>{name}</strong><span>{p?p.city:'Não aparece na página até voltar a ser publicado no site.'}</span></div>
   <label className="lp-own"><span className="sr-only">Desconto de {name}</span><Input inputMode="numeric" value={it.discount===null?'':String(it.discount)} placeholder={String(l.discount)} onChange={e=>onChange(l.items.map((x,j)=>j===i?{...x,discount:e.target.value.trim()===''?null:parse(e.target.value)}:x))}/>%</label>
   <span className="lp-move"><Button variant="ghost" size="icon" disabled={i===0} aria-label={`Subir ${name}`} onClick={()=>move(i,-1)}><ArrowUp/></Button><Button variant="ghost" size="icon" disabled={i===l.items.length-1} aria-label={`Descer ${name}`} onClick={()=>move(i,1)}><ArrowDown/></Button><Button variant="ghost" size="icon" aria-label={`Retirar ${name}`} onClick={()=>onChange(l.items.filter((_,j)=>j!==i))}><X/></Button></span></li>})}</ol>}
  <div className="lp-find"><div className="lp-search"><Search/><Input aria-label="Procurar alojamento" placeholder="Procurar por nome ou localidade" value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className="se-langs" role="group" aria-label="Região">{[{key:'',name:'Todas'},...SITE_REGIONS.map(r=>({key:r.key as string,name:r.label.pt as string}))].map(r=><button key={r.key} type="button" aria-pressed={region===r.key} onClick={()=>setRegion(r.key)}>{r.name}</button>)}</div></div>
  {rest.length?<ul className="lp-options">{rest.map(p=><li key={p.id}><button type="button" onClick={()=>onChange([...l.items,{propertyId:p.id,discount:null}])} aria-label={`Adicionar ${p.name}`}>{thumb(p)}<span><strong>{p.name}</strong><small>{p.city}</small></span><Plus/></button></li>)}</ul>:<p className="muted lp-none">{props.length?'Nenhum alojamento com esta pesquisa.':'Ainda não há alojamentos publicados no site.'}</p>}
 </section>;
}
