"use client";
import {useState} from 'react';
import {ArrowLeft,ArrowRight,Eye,EyeOff,Languages,LoaderCircle,Pencil,Trash2,UserPlus,UserRound} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {ImageField} from '@/components/site-image-field';
import {translateTexts} from '@/components/site-texts';
import {toast} from 'sonner';
import {emptyText,siteMediaUrl,SITE_LANG_LABEL,type TeamMember} from '@/lib/site';
import {moveItem} from './logos';

const MAX=60,OTHER=['en','es','fr'] as const;
/**
 * Equipa do site (página "Sobre nós"). Ao contrário dos textos, cada ação grava logo: adicionar, editar, ordenar,
 * esconder e remover passam de imediato para o site.
 */
export function TeamEditor({team:saved,onSave}:{team:TeamMember[],onSave:(next:TeamMember[],done:string)=>Promise<boolean>}){
 const [pending,setPending]=useState<TeamMember[]|null>(null),[edit,setEdit]=useState<{i:number,m:TeamMember}|null>(null),[remove,setRemove]=useState<{i:number,name:string}|null>(null),[asking,setAsking]=useState(false);
 const [drag,setDrag]=useState<number|null>(null),[over,setOver]=useState<number|null>(null),[translating,setTranslating]=useState(false),[nameError,setNameError]=useState(false);
 const team=pending||saved,busy=!!pending,hidden=team.filter(m=>!m.visible).length;
 async function save(next:TeamMember[],done:string){if(busy)return false;setPending(next);const ok=await onSave(next,done);setPending(null);return ok}
 const reorder=(from:number,to:number)=>{const next=moveItem(team,from,to);if(next!==team)save(next,'Ordem atualizada no site.')};
 const start=(i:number)=>{setNameError(false);setEdit(i<0?{i,m:{name:'',role:emptyText(),photo:'',visible:true}}:{i,m:team[i]})};
 const set=(v:Partial<TeamMember>)=>setEdit(e=>e&&{...e,m:{...e.m,...v}});
 async function submit(e:React.FormEvent){
  e.preventDefault();if(!edit)return;const m={...edit.m,name:edit.m.name.trim()};if(!m.name){setNameError(true);return}
  if(await save(edit.i<0?[...team,m]:team.map((x,k)=>k===edit.i?m:x),edit.i<0?`${m.name} ${m.visible?'já aparece no site.':'foi adicionado, mas está escondido.'}`:'Alterações publicadas no site.'))setEdit(null);
 }
 async function translate(){if(!edit?.m.role.pt.trim())return;setTranslating(true);try{const t=(await translateTexts([{id:'role',text:edit.m.role.pt}])).role;if(t)setEdit(e=>e&&{...e,m:{...e.m,role:{...e.m.role,...t}}})}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível traduzir.')}finally{setTranslating(false)}}
 return <section className="panel se-team">
  <div className="se-team-head"><p>{team.length===1?'1 pessoa':`${team.length} pessoas`}{hidden>0&&` · ${hidden} ${hidden===1?'escondida':'escondidas'}`}<span>Arrasta os cartões para mudar a ordem. Tudo o que fizeres aqui fica logo no site.</span></p>
   <Button onClick={()=>start(-1)} disabled={busy||team.length>=MAX}><UserPlus/> Adicionar membro</Button></div>
  {!team.length?<div className="se-empty"><UserRound/><strong>Ainda não há ninguém na equipa</strong><span>Sem membros, esta secção não aparece na página &quot;Sobre nós&quot;.</span></div>
  :<ul className="se-team-grid" aria-busy={busy}>{team.map((m,i)=><li key={i} draggable={!busy} className={`${m.visible?'':'is-hidden'}${drag===i?' dragging':''}${over===i&&drag!==i?' over':''}`}
    onDragStart={e=>{setDrag(i);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i))}} onDragEnd={()=>{setDrag(null);setOver(null)}} onDragOver={e=>{if(drag===null)return;e.preventDefault();setOver(i)}} onDrop={e=>{if(drag===null)return;e.preventDefault();reorder(drag,i);setDrag(null);setOver(null)}}>
   <button type="button" className="se-member" onClick={()=>start(i)} aria-label={`Editar ${m.name}`}>
    {m.photo?<img src={siteMediaUrl(m.photo)} alt="" draggable={false} loading="lazy"/>:<span className="se-nophoto"><UserRound/></span>}
    {!m.visible&&<em><EyeOff/> Escondido</em>}<strong>{m.name}</strong><span>{m.role.pt||'Sem cargo'}</span></button>
   <div className="se-member-actions">
    <button type="button" title="Mover para trás" aria-label={`Mover ${m.name} para trás`} disabled={busy||i===0} onClick={()=>reorder(i,i-1)}><ArrowLeft/></button>
    <button type="button" title="Mover para a frente" aria-label={`Mover ${m.name} para a frente`} disabled={busy||i===team.length-1} onClick={()=>reorder(i,i+1)}><ArrowRight/></button>
    <button type="button" title={m.visible?'Esconder do site':'Mostrar no site'} aria-label={`${m.visible?'Esconder':'Mostrar'} ${m.name}`} disabled={busy} onClick={()=>save(team.map((x,k)=>k===i?{...x,visible:!x.visible}:x),m.visible?`${m.name} já não aparece no site.`:`${m.name} já aparece no site.`)}>{m.visible?<Eye/>:<EyeOff/>}</button>
    <button type="button" title="Editar" aria-label={`Editar ${m.name}`} disabled={busy} onClick={()=>start(i)}><Pencil/></button>
    <button type="button" title="Remover" aria-label={`Remover ${m.name}`} disabled={busy} onClick={()=>{setRemove({i,name:m.name});setAsking(true)}}><Trash2/></button></div>
  </li>)}</ul>}
  <Dialog open={!!edit} onOpenChange={o=>{if(!o&&!busy)setEdit(null)}}><DialogContent className="se-dialog" onInteractOutside={e=>e.preventDefault()}>
   <DialogHeader><DialogTitle>{edit&&edit.i<0?'Adicionar membro':'Editar membro'}</DialogTitle><DialogDescription>Aparece na página &quot;Sobre nós&quot;, na secção da equipa.</DialogDescription></DialogHeader>
   {edit&&<form onSubmit={submit} noValidate><div className="se-dialog-grid">
    <ImageField label="Fotografia" value={edit.m.photo} ratio="332/400" onChange={v=>set({photo:v})} help="Na vertical, com a pessoa ao centro."/>
    <div className="se-dialog-fields">
     <div className="field"><label htmlFor="se-m-name">Nome</label><Input id="se-m-name" autoFocus value={edit.m.name} maxLength={80} aria-invalid={nameError} onChange={e=>{setNameError(false);set({name:e.target.value})}}/>{nameError&&<p className="field-error" role="alert">Escreve o nome.</p>}</div>
     <div className="field"><label htmlFor="se-m-role">Cargo</label><Input id="se-m-role" value={edit.m.role.pt} maxLength={80} placeholder="Ex.: Reservations Manager" onChange={e=>set({role:{...edit.m.role,pt:e.target.value}})}/></div>
     <details className="se-role-langs"><summary>Cargo noutras línguas</summary><p className="field-help">Se ficar vazio, o site mostra o cargo escrito acima.</p>
      {OTHER.map(l=><div className="field" key={l}><label htmlFor={`se-m-role-${l}`}>{SITE_LANG_LABEL[l]}</label><Input id={`se-m-role-${l}`} value={edit.m.role[l]} maxLength={80} placeholder={edit.m.role.pt} onChange={e=>set({role:{...edit.m.role,[l]:e.target.value}})}/></div>)}
      <Button type="button" variant="outline" size="sm" disabled={translating||!edit.m.role.pt.trim()} onClick={translate}>{translating?<LoaderCircle className="spin"/>:<Languages/>} Traduzir o cargo</Button></details>
     <label className="se-visible"><Switch checked={edit.m.visible} onCheckedChange={v=>set({visible:v===true})}/> Mostrar no site</label>
    </div></div>
    <div className="se-dialog-foot"><Button type="button" variant="outline" disabled={busy} onClick={()=>setEdit(null)}>Cancelar</Button><Button type="submit" disabled={busy}>{busy&&<LoaderCircle className="spin"/>}{edit.i<0?'Adicionar':'Guardar'}</Button></div></form>}
  </DialogContent></Dialog>
  <AlertDialog open={asking} onOpenChange={setAsking}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remover {remove?.name}?</AlertDialogTitle><AlertDialogDescription>Deixa de aparecer no site e sai desta lista. Se for só por uns tempos, podes esconder em vez de remover.</AlertDialogDescription></AlertDialogHeader>
   <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="confirm-action" onClick={()=>{if(remove)save(team.filter((_,k)=>k!==remove.i),`${remove.name} já não aparece no site.`)}}>Remover</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </section>;
}
