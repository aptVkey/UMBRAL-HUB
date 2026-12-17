"use client";
import {useEffect,useRef,useState} from 'react';
import {ExternalLink,LoaderCircle,Save,Upload,X,Globe,ImageIcon} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Skeleton} from '@/components/ui/skeleton';
import {toast} from 'sonner';
import {SiteTexts} from '@/components/site-texts';
import SiteMessages from '@/components/site-messages';
import {SITE_CONTENT_TEXTS,SITE_REGIONS,SITE_BASE,siteContentSchema,siteMediaUrl,type SiteContent,type SiteText} from '@/lib/site';

type Api={content?:SiteContent,error?:string};
const LINKS:{key:keyof SiteContent,label:string,placeholder?:string}[]=[
 {key:'email',label:'Email de reservas',placeholder:'reservations@byumbral.com'},{key:'phone',label:'Telefone',placeholder:'+351 …'},{key:'whatsapp',label:'WhatsApp',placeholder:'+351 …'},
 {key:'instagram',label:'Instagram',placeholder:'https://www.instagram.com/…'},{key:'facebook',label:'Facebook',placeholder:'https://www.facebook.com/…'},{key:'tiktok',label:'TikTok',placeholder:'https://www.tiktok.com/@…'},{key:'linkedin',label:'LinkedIn',placeholder:'https://www.linkedin.com/company/…'},
 {key:'termsUrl',label:'Termos e condições (link)'},{key:'privacyUrl',label:'Política de privacidade (link)'},{key:'cookiesUrl',label:'Política de cookies (link)'},{key:'complaintsUrl',label:'Livro de reclamações (link)'},{key:'fundingUrl',label:'Rodapé: documento PRR (link dos logótipos)'},{key:'clubRulesUrl',label:'Regulamento do Club (link)'},
];
const STAT_SOURCES=[['','Escrito à mão'],['properties','Hub: nº de alojamentos'],['units','Hub: nº de quartos/unidades'],['cities','Hub: nº de localidades'],['reviews','Hub: nº de avaliações']] as const;
/** Área "Website" (só administradores): conteúdo geral do site. Os alojamentos editam-se na ficha de cada um. */
export default function SiteContentEditor(){
 const [c,setC]=useState<SiteContent|null>(null),[base,setBase]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{setError('');try{const r=await fetch('/api/site/content',{cache:'no-store'});const d=await r.json() as Api;if(!r.ok||!d.content)throw Error(d.error||'Não foi possível carregar.');setC(d.content);setBase(JSON.stringify(d.content))}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar.')}};
 useEffect(()=>{load()},[]);
 const dirty=!!c&&JSON.stringify(c)!==base;
 useEffect(()=>{if(!dirty)return;const h=(e:BeforeUnloadEvent)=>{e.preventDefault()};window.addEventListener('beforeunload',h);return ()=>window.removeEventListener('beforeunload',h)},[dirty]);
 async function save(){if(!c||busy)return;const v=siteContentSchema.safeParse(c);if(!v.success){toast.error(v.error.issues[0]?.message||'Revê os campos.');return}
  setBusy(true);try{const r=await fetch('/api/site/content',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)});const d=await r.json() as Api;if(!r.ok||!d.content)throw Error(d.error||'Não foi possível guardar.');setC(d.content);setBase(JSON.stringify(d.content));toast.success('Site atualizado.')}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível guardar.')}finally{setBusy(false)}}
 if(error)return <div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>;
 if(!c)return <div className="loading-list"><Skeleton className="h-24"/><Skeleton className="h-64"/></div>;
 const set=(v:Partial<SiteContent>)=>setC({...c,...v});
 const stats=[0,1,2,3].map(i=>c.aboutStats[i]??{source:'' as const,value:'',label:{pt:'',en:'',es:'',fr:''}});
 const setStat=(i:number,v:Partial<SiteContent['aboutStats'][number]>)=>set({aboutStats:stats.map((s,k)=>k===i?{...s,...v}:s)});
 return <>
  <div className="page-heading"><div><div className="eyebrow">BYUMBRAL.COM</div><h1>Website</h1><p>Conteúdo geral do site. Cada alojamento edita-se na respetiva ficha, no separador Website.</p></div>
   <div className="heading-actions"><Button variant="outline" asChild><a href={SITE_BASE} target="_blank" rel="noopener"><ExternalLink/> Abrir o site</a></Button><Button onClick={save} disabled={!dirty||busy}>{busy?<LoaderCircle className="spin"/>:<Save/>} Guardar</Button></div></div>
  <section className="panel form-panel gb-editor site-editor">
   <div className="gb-publish"><label className="gb-switch"><Switch checked={c.indexable} onCheckedChange={v=>set({indexable:v===true})}/><div><strong>{c.indexable?'Visível no Google':'Escondido do Google'}</strong><span>{c.indexable?'Os motores de pesquisa podem indexar o site.':'Enquanto o site estiver em testes, fica fora do Google para não competir com o site atual.'} Liga só depois de o domínio byumbral.com apontar para aqui.</span></div></label></div>
   <div className="policy-group"><h3>Imagens</h3><div className="site-images">
    <ImageField label="Capa da página inicial" value={c.heroImage} onChange={v=>set({heroImage:v})} help="Horizontal, pelo menos 1920 px de largura. Se vazia, usa a capa do primeiro alojamento em destaque."/>
    <ImageField label="Imagem de &quot;Quem somos&quot;" value={c.aboutImage} onChange={v=>set({aboutImage:v})} help="PNG com fundo transparente, ao lado do texto na página inicial. As avaliações aparecem por cima, num cartão."/>
    {SITE_REGIONS.map(r=><ImageField key={r.key} label={`Região: ${r.label.pt}`} value={c.regions[r.key].image} onChange={v=>set({regions:{...c.regions,[r.key]:{...c.regions[r.key],image:v}}})} help="Se vazia, usa a capa de um alojamento da região."/>)}
    <ImageField label="Rodapé: logótipos de financiamento" value={c.footerImage} onChange={v=>set({footerImage:v})} help="Ex.: barra PRR / República Portuguesa / UE."/>
   </div></div>
   <div className="policy-group"><h3>Contactos, redes sociais e documentos</h3><div className="form-grid">{LINKS.map(l=><div className="field" key={l.key}><label htmlFor={`sc-${l.key}`}>{l.label}</label><Input id={`sc-${l.key}`} value={String(c[l.key]??'')} placeholder={l.placeholder||'https://…'} maxLength={500} onChange={e=>set({[l.key]:e.target.value} as Partial<SiteContent>)}/></div>)}
    <div className="field"><label htmlFor="sc-promo">Código promocional</label><Input id="sc-promo" value={c.promoCode} maxLength={40} placeholder="STAYSOCIAL" onChange={e=>set({promoCode:e.target.value.toUpperCase()})}/></div></div></div>
   <div className="policy-group"><h3><Globe size={16}/> Números de &quot;Quem somos&quot;</h3><p className="field-help">Os 4 números da caixa na página inicial. Cada um pode vir do Hub (atualiza-se sozinho quando os alojamentos mudam) ou ser escrito à mão como deve aparecer (ex.: +100K, 7.9).</p>
    <div className="form-grid">{[0,1,2,3].map(i=><div className="field" key={i}><label htmlFor={`sc-stat-${i}`}>Número {i+1}</label>
     <select aria-label={`Origem do número ${i+1}`} className="native-select" value={stats[i].source} onChange={e=>setStat(i,{source:e.target.value as SiteContent['aboutStats'][number]['source']})}>{STAT_SOURCES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
     {!stats[i].source&&<Input id={`sc-stat-${i}`} value={stats[i].value} maxLength={12} placeholder={['+25','+100K','7.9','+400'][i]} onChange={e=>setStat(i,{value:e.target.value})}/>}</div>)}</div>
    <SiteTexts fields={[0,1,2,3].map(i=>({key:`s${i}`,label:`Legenda do número ${i+1}`,rows:1,max:30}))} values={Object.fromEntries(stats.map((s,i)=>[`s${i}`,s.label]))} canEdit idPrefix="sc-stat-label" onChange={next=>set({aboutStats:stats.map((s,i)=>({...s,label:next[`s${i}`]??s.label}))})}/></div>
   {SITE_CONTENT_TEXTS.map(g=><div className="policy-group" key={g.group}><h3><Globe size={16}/> {g.group}</h3>
    <SiteTexts fields={g.items} values={Object.fromEntries(g.items.map(i=>[i.key,c[i.key]])) as Record<string,SiteText>} canEdit idPrefix={`sc-${g.group}`} onChange={next=>set(next as Partial<SiteContent>)}/></div>)}
   <div className="policy-group"><h3><Globe size={16}/> Texto de cada região</h3><p className="field-help">Aparece no topo da página de cada região, por baixo do nome.</p>
    <SiteTexts fields={SITE_REGIONS.map(r=>({key:r.key,label:r.label.pt,rows:3,max:2000}))} values={Object.fromEntries(SITE_REGIONS.map(r=>[r.key,c.regions[r.key].intro]))} canEdit idPrefix="sc-region" onChange={next=>set({regions:Object.fromEntries(SITE_REGIONS.map(r=>[r.key,{...c.regions[r.key],intro:next[r.key]}])) as SiteContent['regions']})}/></div>
  </section>
  <SiteMessages/>
  {dirty&&<div className="site-savebar"><span>Tens alterações por guardar.</span><Button onClick={save} disabled={busy}>{busy?<LoaderCircle className="spin"/>:<Save/>} Guardar</Button></div>}
 </>;
}

function ImageField({label,value,onChange,help}:{label:string,value:string,onChange:(v:string)=>void,help?:string}){
 const [busy,setBusy]=useState(false),input=useRef<HTMLInputElement>(null);
 async function upload(file:File){setBusy(true);try{const f=new FormData();f.append('file',file);const r=await fetch('/api/site/media',{method:'POST',body:f});const d=await r.json() as {key?:string,error?:string};if(!r.ok||!d.key)throw Error(d.error||'Não foi possível carregar.');onChange(d.key);toast.success('Imagem carregada. Guarda para aplicar.')}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível carregar.')}finally{setBusy(false);if(input.current)input.current.value=''}}
 const src=siteMediaUrl(value);
 return <div className="site-image"><span className="field-label">{label}</span>
  <div className="site-image-box">{src?<img src={src} alt=""/>:<ImageIcon/>}</div>
  <div className="site-image-actions"><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{const f=e.target.files?.[0];if(f)upload(f)}}/>
   <Button variant="outline" size="sm" disabled={busy} onClick={()=>input.current?.click()}>{busy?<LoaderCircle className="spin"/>:<Upload/>} {value?'Substituir':'Carregar'}</Button>
   {value&&<Button variant="ghost" size="sm" onClick={()=>onChange('')}><X/> Remover</Button>}</div>
  {help&&<p className="field-help">{help}</p>}
 </div>;
}
