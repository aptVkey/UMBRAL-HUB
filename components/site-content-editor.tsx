"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {CircleCheck,ExternalLink,Languages,LoaderCircle,Save,UsersRound} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Skeleton} from '@/components/ui/skeleton';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {toast} from 'sonner';
import {translateTexts} from '@/components/site-texts';
import SiteMessages from '@/components/site-messages';
import {ImageField} from '@/components/site-image-field';
import {TextField} from '@/components/site-editor/text-field';
import {LogosEditor} from '@/components/site-editor/logos';
import {TeamEditor} from '@/components/site-editor/team';
import {JobsEditor} from '@/components/careers-jobs';
import {LandingEditor} from '@/components/site-editor/landing';
import {PAGES,getAt,setAt,normalize,pathsOf,statTexts,textsOf,type PageId,type Section,type TextSpec} from '@/components/site-editor/config';
import {href} from '@/components/site/links';
import {SITE_LANGS,SITE_LANG_LABEL,siteContentSchema,siteMediaUrl,type SiteContent,type SiteLang,type SiteText,type TeamMember} from '@/lib/site';

type Api={content?:SiteContent,error?:string};
type Confirm={title:string,desc:string,label:string,action:()=>void};
const OTHER=['en','es','fr'] as const;
const GROUPS=['Páginas','Campanhas','Todo o site','Caixa de entrada'] as const;
const STAT_SOURCES=[['','Escrito à mão'],['properties','Hub: nº de alojamentos'],['units','Hub: nº de quartos/unidades'],['cities','Hub: nº de localidades'],['reviews','Hub: nº de avaliações']] as const;
const same=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b);

/**
 * Área "Website" (só administradores): conteúdo geral do site, uma entrada por página. Os campos e a sua ordem estão em
 * site-editor/config.ts. Os alojamentos editam-se na ficha de cada um.
 */
export default function SiteContentEditor({onStateChange}:{onStateChange:(s:{dirty:boolean,busy:boolean})=>void}){
 const [c,setC]=useState<SiteContent|null>(null),[base,setBase]=useState<SiteContent|null>(null),[loadError,setLoadError]=useState(''),[busy,setBusy]=useState(false);
 const [pageId,setPageId]=useState<PageId>('home'),[lang,setLang]=useState<SiteLang>('pt'),[translating,setTranslating]=useState(false),[unread,setUnread]=useState(0);
 const [errors,setErrors]=useState<Record<string,string>>({}),[confirm,setConfirm]=useState<Confirm|null>(null),[asking,setAsking]=useState(false),[landing,setLanding]=useState({dirty:false,busy:false});
 const top=useRef<HTMLDivElement>(null);
 const load=useCallback(async()=>{setLoadError('');try{const r=await fetch('/api/site/content',{cache:'no-store'});const d=await r.json() as Api;if(!r.ok||!d.content)throw Error(d.error||'Não foi possível carregar.');const n=normalize(d.content);setC(n);setBase(n)}catch(e){setLoadError(e instanceof Error?e.message:'Não foi possível carregar.')}},[]);
 useEffect(()=>{load()},[load]);
 const dirtyPages=useMemo(()=>c&&base?PAGES.filter(p=>pathsOf(p).some(k=>!same(getAt(c,k),getAt(base,k)))):[],[c,base]);
 const dirty=dirtyPages.length>0;
 useEffect(()=>{onStateChange({dirty:dirty||landing.dirty,busy:busy||translating||landing.busy})},[dirty,busy,translating,landing,onStateChange]);
 useEffect(()=>()=>onStateChange({dirty:false,busy:false}),[onStateChange]);
 useEffect(()=>{if(!dirty)return;const h=(e:BeforeUnloadEvent)=>{e.preventDefault()};window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h)},[dirty]);
 // No telemóvel o menu desliza na horizontal: o separador ativo fica sempre à vista.
 useEffect(()=>{const nav=top.current?.querySelector<HTMLElement>('.se-nav'),b=nav?.querySelector<HTMLElement>('[aria-current]');if(nav&&b&&nav.scrollWidth>nav.clientWidth)nav.scrollTo({left:b.offsetLeft-nav.offsetLeft-16})},[pageId]);
 const saveRef=useRef<()=>void>(()=>{});
 useEffect(()=>{saveRef.current=save});
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveRef.current()}};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[]);

 /** O texto fica guardado até à próxima pergunta, para a janela não esvaziar enquanto fecha. */
 const ask=(q:Confirm)=>{setConfirm(q);setAsking(true)};
 /** A landing page em edição só existe enquanto se está nela: sair com alterações por guardar pede confirmação. */
 function go(id:PageId){
  if(pageId==='landing'&&id!=='landing'&&landing.busy)return;
  if(pageId==='landing'&&id!=='landing'&&landing.dirty){ask({title:'Sair sem guardar?',desc:'As alterações desta landing page ainda não foram guardadas.',label:'Sair sem guardar',action:()=>{setLanding({dirty:false,busy:false});open(id)}});return}
  open(id);
 }
 function open(id:PageId){setPageId(id);requestAnimationFrame(()=>{const el=top.current;if(el&&el.getBoundingClientRect().top<0)el.scrollIntoView({block:'start'})})}
 /** Envia uma versão completa do conteúdo. O servidor recusa se entretanto alguém gravou noutra janela. */
 async function put(next:SiteContent):Promise<SiteContent|null>{
  setBusy(true);
  try{const r=await fetch('/api/site/content',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});const d=await r.json().catch(()=>({})) as Api;if(!r.ok||!d.content)throw Error(d.error||'Não foi possível guardar.');return normalize(d.content)}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível guardar.');return null}finally{setBusy(false)}
 }
 /** Mostra o primeiro erro no próprio campo, mesmo que esteja noutra página. */
 function showIssues(issues:{path:PropertyKey[],message:string}[]){
  const map:Record<string,string>={};let first:{page:PageId,path:string}|null=null;
  for(const i of issues){const full=i.path.join('.');const page=PAGES.find(p=>pathsOf(p).some(k=>full===k||full.startsWith(k+'.')));if(!page)continue;const key=pathsOf(page).find(k=>full===k||full.startsWith(k+'.'))!;map[key]=i.message;first??={page:page.id,path:key}}
  setErrors(map);toast.error(first?`${PAGES.find(p=>p.id===first.page)!.label}: ${issues[0].message}`:issues[0]?.message||'Revê os campos.');
  if(first){const {page,path}=first;setPageId(page);setTimeout(()=>{const el=document.getElementById(`se-${path.replace(/\./g,'-')}`);el?.scrollIntoView({block:'center'});el?.focus()},60)}
 }
 async function save(){
  if(!c||!base||busy||translating||!dirty)return;
  const v=siteContentSchema.safeParse(c);if(!v.success){showIssues(v.error.issues);return}
  setErrors({});const sent=c,saved=await put(c);if(!saved)return;
  setBase(saved);setC(cur=>cur===sent?saved:cur&&{...cur,version:saved.version});toast.success('Alterações publicadas no site.');
 }
 /** A equipa grava sozinha: parte do que está guardado, para não publicar textos ainda em edição noutras páginas. */
 const saveTeam=async(team:TeamMember[],done:string)=>{
  if(!base||busy)return false;const saved=await put({...base,about:{...base.about,team}});if(!saved)return false;
  setBase(saved);setC(cur=>cur&&{...cur,version:saved.version,about:{...cur.about,team:saved.about.team}});toast.success(done);return true;
 };
 if(loadError)return <div className="error-banner" role="alert">{loadError}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>;
 if(!c||!base)return <div className="loading-list"><Skeleton className="h-24"/><Skeleton className="h-64"/></div>;

 const page=PAGES.find(p=>p.id===pageId)!,texts=textsOf(page);
 const set=(path:string,value:unknown)=>{setC(cur=>cur&&setAt(cur,path,value));if(errors[path])setErrors(({[path]:_,...rest})=>rest)};
 const textAt=(o:SiteContent,path:string)=>getAt(o,path) as SiteText;
 /** Por traduzir: vazio numa língua. Desatualizado: o português mudou desde a última gravação e a tradução não. */
 const stateOf=(path:string,l:SiteLang):'ok'|'missing'|'stale'=>{const t=textAt(c,path),b=textAt(base,path);if(l==='pt'||!t.pt.trim())return 'ok';if(!t[l].trim())return 'missing';return t.pt!==b.pt&&t[l]===b[l]?'stale':'ok'};
 const todo=(specs:TextSpec[],l:SiteLang)=>specs.filter(t=>stateOf(t.path,l)!=='ok').length;
 const toTranslate=texts.filter(t=>OTHER.some(l=>stateOf(t.path,l)!=='ok'));
 async function translate(specs:TextSpec[],all:boolean){
  if(!c||translating)return;
  const items=specs.map(t=>({id:t.path,text:textAt(c,t.path).pt,langs:all?[...OTHER]:OTHER.filter(l=>stateOf(t.path,l)!=='ok')})).filter(i=>i.text.trim()&&i.langs.length);if(!items.length)return;
  const chunks:typeof items[]=[];let size=0;for(const i of items){if(!chunks.length||size+i.text.length>12000||chunks.at(-1)!.length>=20){chunks.push([]);size=0}chunks.at(-1)!.push(i);size+=i.text.length}
  const limits=new Map(specs.map(t=>[t.path,t.max]));let n=0;setTranslating(true);
  try{for(const part of chunks){const out=await translateTexts(part.map(({id,text})=>({id,text})));
    const done=part.flatMap(i=>i.langs.flatMap(l=>{const v=out[i.id]?.[l];return v?[{path:i.id,l,v:v.slice(0,limits.get(i.id)),pt:i.text}]:[]}));n+=done.length;
    setC(cur=>done.reduce<SiteContent|null>((o,d)=>o&&textAt(o,d.path).pt===d.pt?setAt(o,`${d.path}.${d.l}`,d.v):o,cur))}
   if(n)toast.success('Traduções preenchidas. Revê e guarda.')}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível traduzir.')}finally{setTranslating(false)}
 }
 const field=(t:TextSpec)=><TextField key={t.path} spec={t} value={textAt(c,t.path)} lang={lang} state={stateOf(t.path,lang)} error={errors[t.path]} onChange={v=>set(`${t.path}.${lang}`,v)}/>;

 function extra(s:Section){
  if(!c)return null;
  if(s.extra==='logos')return <LogosEditor logos={c.about.logos} onChange={l=>set('about.logos',l)}/>;
  if(s.extra==='team')return <div className="se-team-link"><div className="se-faces">{c.about.team.filter(m=>m.visible).slice(0,6).map((m,i)=>m.photo?<img key={i} src={siteMediaUrl(m.photo)} alt=""/>:<span key={i}>{m.name.slice(0,1)}</span>)}</div><span>{c.about.team.filter(m=>m.visible).length} pessoas no site</span><Button variant="outline" size="sm" onClick={()=>go('equipa')}><UsersRound/> Gerir equipa</Button></div>;
  if(s.extra==='indexable')return <label className="gb-switch se-index"><Switch checked={c.indexable} onCheckedChange={v=>set('indexable',v===true)}/><div><strong>{c.indexable?'Visível no Google':'Escondido do Google'}</strong><span>{c.indexable?'Os motores de pesquisa podem mostrar o site.':'Enquanto o site está em testes, fica fora do Google para não competir com o site atual.'} Liga só depois de o domínio byumbral.com apontar para aqui.</span></div></label>;
  if(s.extra==='stats')return <div className="se-stats">{c.aboutStats.map((st,i)=><div key={i} className="se-stat"><div className="field"><label htmlFor={`se-stat-${i}`}>Número {i+1}</label>
    <select id={`se-stat-${i}`} className="native-select" value={st.source} onChange={e=>set(`aboutStats.${i}.source`,e.target.value)}>{STAT_SOURCES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
    {!st.source&&<Input aria-label={`Valor do número ${i+1}`} value={st.value} maxLength={12} placeholder="Ex.: +100K" onChange={e=>set(`aboutStats.${i}.value`,e.target.value)}/>}</div>{field({...statTexts[i],label:'Legenda'})}</div>)}</div>;
  return null;
 }
 return <div className="se" ref={top}>
  <div className="page-heading"><div><div className="eyebrow">BYUMBRAL.COM</div><h1>Website</h1><p>As páginas gerais do site. Cada alojamento edita-se na respetiva ficha, no separador Website.</p></div></div>
  <div className="se-layout">
   <nav className="se-nav" aria-label="Páginas do site">{GROUPS.map(g=><div key={g}><h2>{g}</h2>{PAGES.filter(p=>p.group===g).map(p=>{const Icon=p.icon,changed=dirtyPages.includes(p),missing=Math.max(...OTHER.map(l=>todo(textsOf(p),l)));
     return <button key={p.id} type="button" aria-current={p.id===pageId?'page':undefined} onClick={()=>go(p.id)}><Icon/><span>{p.label}</span>{p.id==='mensagens'&&unread>0&&<em className="count" title={`${unread} por ler`}>{unread}</em>}{changed?<i title="Alterações por guardar" aria-label="Alterações por guardar"/>:missing>0&&<em title={`${missing} por traduzir`}><Languages/>{missing}</em>}</button>})}</div>)}</nav>
   <div className="se-main">
    <header className="se-head"><div><h2>{page.label}</h2><p>{page.desc}</p></div>
     {page.sitePath!==undefined&&<Button variant="outline" asChild><a href={href(lang,page.sitePath)} target="_blank" rel="noopener"><ExternalLink/> Ver no site</a></Button>}</header>
    {texts.length>0&&<div className="se-langbar"><div className="se-langs" role="group" aria-label="Língua dos textos">{SITE_LANGS.map(l=>{const n=todo(texts,l);return <button key={l} type="button" aria-pressed={lang===l} title={n?`${n} por traduzir`:undefined} onClick={()=>setLang(l)}>{SITE_LANG_LABEL[l]}{n>0&&<em>{n}</em>}</button>})}</div>
     {translating?<Button variant="outline" size="sm" disabled><LoaderCircle className="spin"/> A traduzir…</Button>
     :toTranslate.length?<Button variant="outline" size="sm" onClick={()=>translate(toTranslate,false)}><Languages/> Traduzir {toTranslate.length} {toTranslate.length===1?'texto':'textos'}</Button>
     :<button type="button" className="se-retranslate" onClick={()=>ask({title:'Traduzir esta página de novo?',desc:'As traduções atuais em inglês, espanhol e francês são substituídas, incluindo as que foram corrigidas à mão. Só ficam no site quando guardares.',label:'Traduzir de novo',action:()=>translate(texts,true)})}><CircleCheck/> Tudo traduzido. Traduzir de novo</button>}</div>}
    {page.id==='equipa'&&<TeamEditor team={base.about.team} onSave={saveTeam}/>}
    {page.id==='carreiras'&&<JobsEditor/>}
    {page.id==='landing'&&<LandingEditor onStateChange={setLanding}/>}
    <div hidden={page.id!=='mensagens'}><SiteMessages onUnread={setUnread}/></div>
    {page.sections.map(s=><section className="panel se-section" key={`${page.id}-${s.title}`}>
     <div className="se-section-head"><h3>{s.title}</h3>{s.desc&&<p>{s.desc}</p>}</div>
     {s.note&&<p className="se-note">{s.note}</p>}
     {(s.images||s.texts||s.inputs)&&<div className={`se-body${s.images?' has-media':''}`}>
      {s.images&&<div className={`se-media n${s.images.length}`}>{s.images.map(im=><ImageField key={im.path} label={im.label} help={im.help} fit={im.fit} ratio={im.ratio} error={errors[im.path]} value={String(getAt(c,im.path)||'')} onChange={v=>set(im.path,v)}/>)}</div>}
      {(s.texts||s.inputs)&&<div className="se-fields">{s.texts?.map(field)}
       {s.inputs&&<div className="form-grid">{s.inputs.map(i=>{const id=`se-${i.path}`;return <div className="field" key={i.path}><label htmlFor={id}>{i.label}</label><Input id={id} type={i.type} value={String(getAt(c,i.path)||'')} placeholder={i.placeholder||'https://…'} maxLength={500} aria-invalid={!!errors[i.path]} onChange={e=>set(i.path,e.target.value)}/>{errors[i.path]&&<p className="field-error" role="alert">{errors[i.path]}</p>}</div>})}</div>}</div>}
     </div>}
     {s.extra&&extra(s)}
    </section>)}
   </div>
  </div>
  {dirty&&<div className="site-savebar se-savebar" role="status"><span>Por guardar: {dirtyPages.map(p=>p.label).join(', ')}</span><div><button type="button" disabled={busy} onClick={()=>ask({title:'Descartar as alterações?',desc:`Voltas à versão que está no site em: ${dirtyPages.map(p=>p.label).join(', ')}.`,label:'Descartar',action:()=>{setC(base);setErrors({})}})}>Descartar</button><Button onClick={save} disabled={busy||translating}>{busy?<LoaderCircle className="spin"/>:<Save/>} Guardar</Button></div></div>}
  <AlertDialog open={asking} onOpenChange={setAsking}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.desc}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="confirm-action" onClick={()=>confirm?.action()}>{confirm?.label}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </div>;
}
