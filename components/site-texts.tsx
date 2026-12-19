"use client";
import {useState} from 'react';
import {Languages,LoaderCircle} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {toast} from 'sonner';
import {SITE_LANGS,SITE_LANG_LABEL,type SiteLang,type SiteText} from '@/lib/site';

const OTHER:SiteLang[]=['en','es','fr'];
export type SiteTextField={key:string,label:string,hint?:string,rows:number,max?:number};
/** Traduz de PT para EN/ES/FR com o mesmo serviço do livro de informações (fornecedor de IA do hub). */
export async function translateTexts(items:{id:string,text:string}[]){
 const r=await fetch('/api/guestbook/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items,langs:OTHER})});
 const d=await r.json().catch(()=>({})) as {error?:string,translations?:Record<string,Partial<SiteText>>,failed?:SiteLang[]};
 if(!r.ok)throw Error(d.error||'Não foi possível traduzir.');
 if(d.failed?.length)toast.warning(`Não foi possível traduzir para: ${d.failed.map(l=>SITE_LANG_LABEL[l]).join(', ')}. Tenta de novo daqui a pouco.`);
 return d.translations||{};
}
/** Textos do site nas 4 línguas, com separadores por língua e tradução automática a partir do português. */
export function SiteTexts({fields,values,onChange,canEdit,idPrefix}:{fields:readonly SiteTextField[],values:Record<string,SiteText>,onChange:(next:Record<string,SiteText>)=>void,canEdit:boolean,idPrefix:string}){
 const [lang,setLang]=useState<SiteLang>('pt'),[busy,setBusy]=useState(false);
 const withPt=fields.filter(f=>values[f.key]?.pt.trim());
 const filled=(l:SiteLang)=>l==='pt'?withPt.length:withPt.filter(f=>values[f.key][l].trim()).length;
 /** Com muitos textos longos, divide em pedidos mais pequenos (o serviço aceita até 40.000 caracteres de cada vez). */
 async function run(overwrite:boolean){
  const items=withPt.filter(f=>overwrite||OTHER.some(l=>!values[f.key][l].trim())).map(f=>({id:f.key,text:values[f.key].pt}));
  if(!items.length){toast.info(overwrite?'Escreve primeiro os textos em português.':'Já está tudo traduzido.');return}
  const chunks:typeof items[]=[];let cur:typeof items=[],size=0;
  for(const i of items){if(cur.length&&(size+i.text.length>12000||cur.length>=20)){chunks.push(cur);cur=[];size=0}cur.push(i);size+=i.text.length}if(cur.length)chunks.push(cur);
  setBusy(true);
  try{const next={...values};let n=0;
   for(const c of chunks){const out=await translateTexts(c);for(const [k,tr] of Object.entries(out)){const v={...next[k]};for(const l of OTHER){if(tr[l]&&(overwrite||!v[l].trim())){v[l]=tr[l]!;n++}}next[k]=v}}
   onChange(next);toast.success(n?`${n} traduções preenchidas. Revê-as e guarda.`:'Nada para atualizar.')}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível traduzir.')}finally{setBusy(false)}
 }
 const set=(k:string,v:string)=>onChange({...values,[k]:{...values[k],[lang]:v}});
 return <div className="site-texts">
  <div className="gb-actions">
   <Button variant="outline" size="sm" disabled={!canEdit||busy||!withPt.length} onClick={()=>run(false)}>{busy?<LoaderCircle className="spin"/>:<Languages/>} Traduzir o que falta</Button>
   <Button variant="ghost" size="sm" disabled={!canEdit||busy||!withPt.length} onClick={()=>run(true)}>Traduzir tudo de novo</Button>
  </div>
  <div className="gb-langs" role="tablist">{SITE_LANGS.map(l=><button key={l} type="button" role="tab" aria-selected={lang===l} className={lang===l?'on':''} onClick={()=>setLang(l)}><span>{l.toUpperCase()}</span>{SITE_LANG_LABEL[l]}<em className={filled(l)>=withPt.length&&withPt.length>0?'ok':''}>{filled(l)}/{l==='pt'?fields.length:withPt.length}</em></button>)}</div>
  <div className="gb-texts">{fields.map(f=>{const v=values[f.key]||{pt:'',en:'',es:'',fr:''},id=`${idPrefix}-${f.key}-${lang}`;
   return <div className="field wide" key={f.key}>
    <label htmlFor={id}>{f.label}{lang!=='pt'&&!v[lang].trim()&&v.pt.trim()&&<span className="gb-missing">por traduzir</span>}</label>
    {f.rows===1?<Input id={id} value={v[lang]} maxLength={f.max} disabled={!canEdit} placeholder={lang==='pt'?(f.hint||''):(v.pt||f.hint||'')} onChange={e=>set(f.key,e.target.value)}/>
     :<Textarea id={id} value={v[lang]} maxLength={f.max} rows={f.rows} disabled={!canEdit} placeholder={lang==='pt'?(f.hint||''):(v.pt||f.hint||'')} onChange={e=>set(f.key,e.target.value)}/>}
    {f.hint&&lang==='pt'&&f.rows>1&&<p className="field-help">{f.hint}</p>}
   </div>})}</div>
 </div>;
}
