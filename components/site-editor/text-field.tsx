"use client";
import {useRef} from 'react';
import {Bold,Heading,List} from 'lucide-react';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import type {SiteLang,SiteText} from '@/lib/site';
import type {TextSpec} from './config';

const NUMBERS=[['{quartos}','Nº de quartos'],['{alojamentos}','Nº de alojamentos'],['{localidades}','Nº de localidades']] as const;
/** Um texto do site na língua escolhida, com formatação simples e o original em português à mão quando se traduz. */
export function TextField({spec,value,lang,state,error,onChange}:{spec:TextSpec,value:SiteText,lang:SiteLang,state:'ok'|'missing'|'stale',error?:string,onChange:(v:string)=>void}){
 const area=useRef<HTMLTextAreaElement>(null),id=`se-${spec.path.replace(/\./g,'-')}`,v=value[lang];
 /** Aplica a marcação à seleção e volta a colocar o cursor no sítio certo. */
 function edit(kind:'bold'|'title'|'list'|string){
  const el=area.current;if(!el)return;let from=el.selectionStart,to=el.selectionEnd,out:string;
  if(kind==='bold')out=`**${v.slice(from,to)||'texto'}**`;
  else if(kind==='title'||kind==='list'){from=v.lastIndexOf('\n',from-1)+1;const end=v.indexOf('\n',to);to=end<0?v.length:end;const mark=kind==='title'?'## ':'- ';
   const lines=(v.slice(from,to)||(kind==='title'?'Título':'Ponto da lista')).split('\n'),on=lines.every(l=>l.startsWith(mark));out=lines.map(l=>on?l.slice(mark.length):mark+l.replace(/^(## |- )/,'')).join('\n')}
  else out=kind;
  const next=v.slice(0,from)+out+v.slice(to);if(next.length>spec.max)return;
  onChange(next);requestAnimationFrame(()=>{el.focus();const inner=kind==='bold'?2:0;el.setSelectionRange(from+inner,from+out.length-inner)});
 }
 return <div className="field se-field" id={`${id}-wrap`}>
  <div className="se-field-head"><label htmlFor={id}>{spec.label}</label>{state!=='ok'&&<span className={`se-tag ${state}`}>{state==='missing'?'Por traduzir':'O português mudou'}</span>}
   {spec.tools&&<div className="se-tools" role="group" aria-label={`Formatar: ${spec.label}`}>
    {spec.tools.includes('bold')&&<button type="button" title="Negrito" aria-label="Negrito" onClick={()=>edit('bold')}><Bold/></button>}
    {spec.tools.includes('title')&&<button type="button" title="Título" aria-label="Título" onClick={()=>edit('title')}><Heading/></button>}
    {spec.tools.includes('list')&&<button type="button" title="Lista" aria-label="Lista" onClick={()=>edit('list')}><List/></button>}
    {spec.tools.includes('numbers')&&<select aria-label="Inserir um número do Hub" value="" onChange={e=>edit(e.target.value)}><option value="" disabled>Inserir número do Hub</option>{NUMBERS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>}
   </div>}</div>
  {lang!=='pt'&&value.pt.trim()&&(spec.rows>2?<details className="se-source"><summary>Ver em português</summary><p>{value.pt}</p></details>:<p className="se-source">{value.pt}</p>)}
  {spec.rows===1?<Input id={id} value={v} maxLength={spec.max} aria-invalid={!!error} onChange={e=>onChange(e.target.value)}/>
   :<Textarea ref={area} id={id} value={v} maxLength={spec.max} rows={spec.rows} aria-invalid={!!error} onChange={e=>onChange(e.target.value)}/>}
  {error?<p className="field-error" role="alert">{error}</p>:(spec.hint||v.length>spec.max*.8)&&<p className="field-help se-field-foot"><span>{spec.hint}</span>{v.length>spec.max*.8&&<span>{v.length}/{spec.max}</span>}</p>}
 </div>;
}
