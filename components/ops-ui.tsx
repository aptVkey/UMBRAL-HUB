"use client";
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Camera,Check,CheckCheck,ImagePlus,LoaderCircle,MessageSquare,Pause,Play,RotateCcw,Send,Trash2,TriangleAlert,User,Users,Wrench,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {TASK_STATUS_LABEL,type TaskStatus} from '@/lib/day';
import {CLEANING_LABEL,CLEANING_TYPES,DEFAULT_CHECKLIST,FAULT_LABEL,FAULT_TYPES,PHOTO_STAGE_LABEL,PRIORITIES,PRIORITY_LABEL,categoryLabel,toInput,type CheckItem,type LogEntry,type OpsInput,type OpsTask,type TaskDetail,type TaskPhoto} from '@/lib/ops';
import {newId} from '@/lib/property';

export type Homes={id:string,name:string,units:{id:string,number:string,category:string}[]}[];
export type Ctx={properties:Homes,people:string[],you:string,today:string,canEdit:boolean};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function call<T>(url:string,init?:RequestInit):Promise<T>{
 let r:Response;try{r=await fetch(url,{cache:'no-store',...init})}catch{throw Error('Sem ligação. Verifica a internet e tenta novamente.')}
 const d=await r.json().catch(()=>({})) as T&{error?:string};if(!r.ok)throw Error(d.error||'Não foi possível concluir. Tenta novamente.');return d;
}
/** Grava a tarefa. Uma limpeza que veio de uma saída só ganha identificador quando é guardada pela primeira vez. */
export const saveTask=(t:OpsInput)=>call<{id:string,version:number}>('/api/operations/tasks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...t,id:t.version||UUID.test(t.id)?t.id:newId()})});
/** Reduz a fotografia no telemóvel antes de a enviar: uma foto da câmara tem 3–10 MB, assim fica com algumas centenas de KB. */
export async function shrink(file:File,edge:number,quality:number):Promise<Blob|null>{
 if(typeof createImageBitmap!=='function')return null;
 let bitmap:ImageBitmap;try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'} as ImageBitmapOptions)}catch{return null}
 try{const s=Math.min(1,edge/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*s));c.height=Math.max(1,Math.round(bitmap.height*s));
  const ctx=c.getContext('2d');if(!ctx)return null;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);
  return await new Promise<Blob|null>(r=>c.toBlob(r,'image/jpeg',quality))}finally{bitmap.close()}
}
export async function uploadPhoto(taskId:string,stage:TaskPhoto['stage'],file:File){
 const big=await shrink(file,1920,.82),small=await shrink(file,480,.72);
 if(!big&&!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error('Este formato de fotografia não é suportado. Tira a foto com a câmara ou escolhe um JPG.');
 const form=new FormData();form.set('taskId',taskId);form.set('stage',stage);form.set('file',big?new File([big],'foto.jpg',{type:'image/jpeg'}):file);if(small)form.set('thumb',new File([small],'mini.jpg',{type:'image/jpeg'}));
 return call<{photo:TaskPhoto}>('/api/operations/photos',{method:'POST',body:form});
}
export const photoUrl=(id:string,small=false)=>`/api/operations/photos?id=${encodeURIComponent(id)}${small?'&small=1':''}`;
const when=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
export const shortDay=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('pt-PT',{day:'numeric',month:'short'}).replace('.','');
export const people=(a:number,c:number)=>[a&&`${a} ${a===1?'adulto':'adultos'}`,c&&`${c} ${c===1?'criança':'crianças'}`].filter(Boolean).join(' · ')||'Sem pessoas indicadas';
export const where=(t:OpsTask)=>t.unitId?`${t.unitNumber}${t.unitCategory?` · ${t.unitCategory}`:''}`:'Zona comum';
export const taskTitle=(t:OpsTask)=>t.kind==='cleaning'?`Quarto ${t.unitNumber}`:t.title||'Avaria';
export const StatusChip=({t}:{t:Pick<OpsTask,'kind'|'status'>})=><em className={'ops-chip t-'+t.status}>{TASK_STATUS_LABEL[t.kind][t.status]}</em>;

function Field({label,children,wide}:{label:string,children:ReactNode,wide?:boolean}){return <label className={'ops-field'+(wide?' wide':'')}><span>{label}</span>{children}</label>}
/** Ver uma fotografia em grande. */
function Viewer({photo,onClose,onDelete}:{photo:TaskPhoto,onClose:()=>void,onDelete?:()=>void}){
 return <Dialog open onOpenChange={o=>{if(!o)onClose()}}><DialogContent className="ops-viewer"><DialogTitle className="sr-only">{PHOTO_STAGE_LABEL[photo.stage]}</DialogTitle><DialogDescription className="sr-only">Fotografia de {photo.uploadedBy}</DialogDescription>
  <img src={photoUrl(photo.id)} alt={`${PHOTO_STAGE_LABEL[photo.stage]}, por ${photo.uploadedBy}`}/><footer><span><b>{PHOTO_STAGE_LABEL[photo.stage]}</b> · {photo.uploadedBy} · {when(photo.uploadedAt)}</span>{onDelete&&<Button variant="outline" size="sm" onClick={onDelete}><Trash2/> Apagar</Button>}</footer></DialogContent></Dialog>;
}

/** Ficha de uma limpeza ou manutenção: ocupa o ecrã inteiro no telemóvel. As ações principais (começar, terminar, fotografias, checklist) gravam logo. */
export function TaskSheet({task,ctx,onClose,onChanged,onReport}:{task:OpsTask,ctx:Ctx,onClose:()=>void,onChanged:()=>void,onReport?:(t:OpsTask)=>void}){
 const [t,setT]=useState<OpsTask>(task),[detail,setDetail]=useState<TaskDetail|null>(null),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const [comment,setComment]=useState(''),[confirm,setConfirm]=useState(false),[view,setView]=useState<TaskPhoto|null>(null),[stage,setStage]=useState<TaskPhoto['stage']>(task.kind==='cleaning'?'other':task.status==='done'?'after':'before');
 const camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),latest=useRef(t);latest.current=t;
 const cleaning=t.kind==='cleaning',isNew=t.version===0&&!t.auto,edit=ctx.canEdit&&!busy,home=ctx.properties.find(p=>p.id===t.propertyId);
 const load=async(id=t.id)=>{try{const d=await call<{detail:TaskDetail}>(`/api/operations/tasks/${encodeURIComponent(id)}`);setDetail(d.detail);if(!dirtyRef.current)setT(x=>({...x,...d.detail.task,auto:x.auto,waiting:x.waiting,arriving:x.arriving}))}catch(e){setError((e as Error).message)}};
 const dirtyRef=useRef(false);dirtyRef.current=dirty;
 useEffect(()=>{if(task.version)load(task.id)},[]);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const patch=(p:Partial<OpsTask>)=>{setT(x=>({...x,...p}));setDirty(true);setError('')};
 /** Grava o rascunho todo (com `p` por cima) e devolve o identificador gravado. */
 const chain=useRef<Promise<unknown>>(Promise.resolve());
 /** As gravações vão em fila: cada uma parte da versão que a anterior devolveu. */
 function save(p:Partial<OpsTask>={},note?:string):Promise<string|null>{clearTimeout(timer.current);latest.current={...latest.current,...p};setT(latest.current);const run=chain.current.then(()=>write(note));chain.current=run.catch(()=>{});return run}
 async function write(note?:string):Promise<string|null>{
  const next=latest.current;setBusy('save');setError('');
  try{const r=await saveTask(toInput(next));const fresh=latest.current===next;latest.current={...latest.current,id:r.id,version:r.version};setT(latest.current);if(fresh){setDirty(false);dirtyRef.current=false}if(note)toast.success(note);onChanged();load(r.id);return r.id}
  catch(e){setError((e as Error).message);if(/alterada|já não existe/.test((e as Error).message)){onChanged();load()}return null}
  finally{setBusy('')}
 }
 const go=(status:TaskStatus)=>save({status,...(status!=='todo'&&!latest.current.assignee&&ctx.you?{assignee:ctx.you}:{})},status==='done'?(cleaning?'Quarto limpo.':'Manutenção resolvida.'):status==='doing'?(cleaning?'Limpeza começada.':'Manutenção em curso.'):undefined);
 const list:CheckItem[]=t.checklist.length?t.checklist:DEFAULT_CHECKLIST.map(label=>({label,done:false})),left=list.filter(i=>!i.done).length;
 function toggle(i:number){const checklist=list.map((x,n)=>n===i?{...x,done:!x.done}:x);setT(x=>({...x,checklist}));latest.current={...latest.current,checklist};clearTimeout(timer.current);timer.current=setTimeout(()=>save(),700)}
 const [extra,setExtra]=useState('');
 function addItem(){const label=extra.trim();if(!label)return;const checklist=[...list,{label,done:false}];setExtra('');latest.current={...latest.current,checklist};save({checklist})}
 async function photos(files:FileList|null){
  if(!files?.length)return;const all=[...files].slice(0,10);let id:string|null=t.version?t.id:await save();if(!id)return;
  setBusy('photo');let ok=0;
  for(const [i,f] of all.entries()){setBusy(`photo ${i+1}/${all.length}`);try{await uploadPhoto(id,stage,f);ok++}catch(e){setError((e as Error).message)}}
  setBusy('');if(ok){toast.success(ok===1?'Fotografia guardada.':`${ok} fotografias guardadas.`);onChanged();load(id)}
  if(camera.current)camera.current.value='';if(gallery.current)gallery.current.value='';
 }
 async function send(){const body=comment.trim();if(!body)return;const id=t.version?t.id:await save();if(!id)return;setBusy('comment');
  try{await call(`/api/operations/tasks/${encodeURIComponent(id)}/comments`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body})});setComment('');onChanged();load(id)}catch(e){setError((e as Error).message)}finally{setBusy('')}}
 async function remove(){setBusy('delete');try{await call(`/api/operations/tasks?id=${encodeURIComponent(t.id)}`,{method:'DELETE'});toast.success(cleaning?'Limpeza apagada.':'Manutenção apagada.');onChanged();onClose()}catch(e){setError((e as Error).message);setBusy('')}}
 async function dropPhoto(p:TaskPhoto){try{await call(`/api/operations/photos?id=${encodeURIComponent(p.id)}`,{method:'DELETE'});setView(null);onChanged();load()}catch(e){setError((e as Error).message)}}
 function close(){if(busy)return;if(dirty&&!window.confirm('Há alterações por guardar. Sair na mesma?'))return;onClose()}
 const primary=!ctx.canEdit||isNew?null:cleaning
  ?t.status==='todo'?<Button className="ops-go" onClick={()=>go('doing')}><Play/> Começar limpeza</Button>:t.status==='doing'?<Button className="ops-go done" onClick={()=>go('done')}><CheckCheck/> Terminar limpeza{left?` (faltam ${left})`:''}</Button>:<Button variant="outline" className="ops-go" onClick={()=>go('todo')}><RotateCcw/> Reabrir</Button>
  :t.status==='todo'?<Button className="ops-go" onClick={()=>go('doing')}><Play/> Começar</Button>:t.status==='doing'?<Button className="ops-go done" onClick={()=>go('done')}><CheckCheck/> Marcar como resolvida</Button>:t.status==='waiting'?<Button className="ops-go" onClick={()=>go('doing')}><Play/> Retomar</Button>:<Button variant="outline" className="ops-go" onClick={()=>go('todo')}><RotateCcw/> Reabrir</Button>;
 const comments=(detail?.log||[]).filter(l=>l.kind==='comment').length;
 const talk=(t.version>0||!isNew)&&<section className="ops-block comments"><h3><MessageSquare size={16}/> Comentários e histórico <small>{comments||''}</small></h3>
    {ctx.canEdit&&<div className="ops-comment"><Textarea rows={2} value={comment} maxLength={2000} placeholder="Escreve uma atualização para a equipa…" onChange={e=>setComment(e.target.value)}/><Button type="button" variant="outline" disabled={!comment.trim()||!!busy} onClick={send}>{busy==='comment'?<LoaderCircle className="spin"/>:<Send/>} Enviar</Button></div>}
    {detail?<ol className="ops-log">{[...detail.log].reverse().map((l:LogEntry)=><li key={l.id} className={'l-'+l.kind}><b>{l.byName||l.byEmail}</b><time>{when(l.at)}</time><p>{l.body}</p></li>)}{!detail.log.length&&<li className="none"><p>Sem histórico.</p></li>}</ol>:t.version>0&&<p className="ops-note"><LoaderCircle size={14} className="spin"/> A carregar…</p>}
    {detail&&<p className="ops-meta">{t.createdBy&&<>Registada por {t.createdBy}{t.createdAt&&` a ${when(t.createdAt)}`}. </>}{t.startedAt&&<>Começada a {when(t.startedAt)}. </>}{t.doneAt&&<>{cleaning?'Limpa':'Resolvida'} a {when(t.doneAt)}.</>}</p>}</section>;
 return <><Dialog open onOpenChange={o=>{if(!o)close()}}><DialogContent className={`ops-sheet k-${t.kind} cols-${isNew?2:3}`} showCloseButton={false} onInteractOutside={e=>e.preventDefault()}>
  <header className="ops-sheet-head"><div><DialogTitle>{isNew?(cleaning?'Nova limpeza':'Nova avaria'):taskTitle(t)}</DialogTitle><DialogDescription>{isNew?(cleaning?'Um quarto para limpar, além das saídas do dia.':'Regista o problema, com fotografias, para a equipa de manutenção.'):`${home?.name||t.propertyName} · ${cleaning?categoryLabel('cleaning',t.category):where(t)}`}</DialogDescription></div><button type="button" className="ops-x" aria-label="Fechar" onClick={close}><X size={20}/></button></header>
  <div className="ops-sheet-body"><fieldset disabled={!edit} className="ops-cols">
   <div className="ops-col ops-col-main">
   {!isNew&&<div className="ops-flags"><StatusChip t={t}/>{!cleaning&&t.priority!=='normal'&&<em className={'ops-chip p-'+t.priority}>{PRIORITY_LABEL[t.priority]}</em>}{t.late&&<em className="ops-chip late"><TriangleAlert size={13}/> Em atraso desde {shortDay(t.day)}</em>}{t.waiting&&<em className="ops-chip wait"><User size={13}/> O hóspede ainda não saiu</em>}{t.arriving&&<em className="ops-chip in"><Users size={13}/> Entra hoje · {people(t.arriving.adults,t.arriving.children)}</em>}</div>}
   {!ctx.canEdit&&<p className="ops-note">Tens acesso só de consulta à Operação.</p>}
   {error&&<p className="ops-error" role="alert">{error}</p>}
   {primary&&<div className="ops-primary">{primary}{!cleaning&&t.status!=='done'&&t.status!=='waiting'&&<Button variant="outline" className="ops-go" onClick={()=>go('waiting')}><Pause/> À espera</Button>}</div>}
   <div className="ops-grid">
    {isNew?<><Field label="Alojamento *"><NativeSelect value={t.propertyId} onChange={e=>{const p=ctx.properties.find(x=>x.id===e.target.value);patch({propertyId:e.target.value,propertyName:p?.name||'',unitId:'',unitNumber:''})}}><NativeSelectOption value="">Escolher</NativeSelectOption>{ctx.properties.map(p=><NativeSelectOption key={p.id} value={p.id}>{p.name}</NativeSelectOption>)}</NativeSelect></Field>
     <Field label={cleaning?'Quarto *':'Onde'}><NativeSelect value={t.unitId} disabled={!home} onChange={e=>{const u=home?.units.find(x=>x.id===e.target.value);patch({unitId:e.target.value,unitNumber:u?.number||'',unitCategory:u?.category||''})}}><NativeSelectOption value="">{cleaning?'Escolher o quarto':'Zona comum'}</NativeSelectOption>{home?.units.map(u=><NativeSelectOption key={u.id} value={u.id}>{u.number}{u.category?` · ${u.category}`:''}</NativeSelectOption>)}</NativeSelect></Field></>
     :null}
    {cleaning?<Field label="Tipo de limpeza"><NativeSelect value={t.category} disabled={t.auto} onChange={e=>patch({category:e.target.value})}>{CLEANING_TYPES.map(c=><NativeSelectOption key={c} value={c}>{CLEANING_LABEL[c]}</NativeSelectOption>)}</NativeSelect></Field>
     :<><Field label="O que se passa *" wide><Input value={t.title} maxLength={160} placeholder="Ex.: torneira do duche a pingar" onChange={e=>patch({title:e.target.value})}/></Field>
      <Field label="Tipo"><NativeSelect value={t.category} onChange={e=>patch({category:e.target.value})}>{FAULT_TYPES.map(c=><NativeSelectOption key={c} value={c}>{FAULT_LABEL[c]}</NativeSelectOption>)}</NativeSelect></Field>
      <Field label="Prioridade"><div className="ops-seg" role="group" aria-label="Prioridade">{PRIORITIES.map(p=><button type="button" key={p} aria-pressed={t.priority===p} className={'p-'+p} onClick={()=>patch({priority:p})}>{PRIORITY_LABEL[p]}</button>)}</div></Field></>}
    {(isNew||!cleaning)&&<Field label={cleaning?'Dia':'Para quando'}><Input type="date" value={t.day} disabled={t.auto} onChange={e=>e.target.value&&patch({day:e.target.value})}/></Field>}
    <Field label="Responsável"><div className="ops-who"><Input list="ops-people" value={t.assignee} maxLength={80} placeholder="Por atribuir" onChange={e=>patch({assignee:e.target.value})}/>{ctx.you&&t.assignee!==ctx.you&&<Button type="button" variant="outline" size="sm" onClick={()=>patch({assignee:ctx.you})}>Sou eu</Button>}</div><datalist id="ops-people">{ctx.people.map(n=><option key={n} value={n}/>)}</datalist></Field>
    <Field label={cleaning?'Notas para a equipa':'Descrição'} wide><Textarea rows={3} value={t.notes} maxLength={4000} placeholder={cleaning?'Ex.: berço pedido, cliente alérgico a penas…':'Onde exatamente, desde quando, o que já se tentou…'} onChange={e=>patch({notes:e.target.value})}/></Field>
    {!cleaning&&!isNew&&t.status!=='todo'&&<Field label="O que foi feito" wide><Textarea rows={2} value={t.resolution} maxLength={4000} placeholder="Peças trocadas, quem veio, custo…" onChange={e=>patch({resolution:e.target.value})}/></Field>}
   </div>
   {dirty&&ctx.canEdit&&<div className="ops-savebar"><span>Alterações por guardar</span><Button className="primary-btn" disabled={!!busy} onClick={()=>save({},isNew?(cleaning?'Limpeza criada.':'Avaria registada.'):'Guardado.')}>{busy==='save'?<LoaderCircle className="spin"/>:<Check/>} {isNew?(cleaning?'Criar limpeza':'Registar avaria'):'Guardar'}</Button></div>}
   {!isNew&&ctx.canEdit&&<div className="ops-end">{cleaning&&onReport&&<Button type="button" variant="outline" onClick={()=>onReport(t)}><Wrench/> Reportar avaria neste quarto</Button>}
    {t.version>0&&!t.auto&&(confirm?<span className="ops-confirm">Apagar {cleaning?'esta limpeza':'esta manutenção'} e as fotografias? <Button type="button" variant="outline" size="sm" onClick={()=>setConfirm(false)}>Não</Button><Button type="button" size="sm" className="ops-danger" onClick={remove}>{busy==='delete'?<LoaderCircle className="spin"/>:<Trash2/>} Apagar</Button></span>:<Button type="button" variant="ghost" className="ops-del" onClick={()=>setConfirm(true)}><Trash2/> Apagar</Button>)}</div>}
   </div>
   {cleaning&&!isNew&&<div className="ops-col">
   {cleaning&&!isNew&&<section className="ops-block"><h3>Checklist <small>{list.length-left} de {list.length}</small></h3><ul className="ops-check">{list.map((x,i)=><li key={i}><button type="button" aria-pressed={x.done} onClick={()=>toggle(i)}><span>{x.done&&<Check size={15}/>}</span>{x.label}</button></li>)}</ul>
    {ctx.canEdit&&<div className="ops-add"><Input value={extra} maxLength={120} placeholder="Acrescentar um ponto a este quarto" onChange={e=>setExtra(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addItem()}}}/><Button type="button" variant="outline" onClick={addItem} disabled={!extra.trim()}>Acrescentar</Button></div>}</section>}
   </div>}
   <div className="ops-col ops-col-side">
   <section className="ops-block"><h3>Fotografias <small>{detail?.photos.length||t.photos||0}</small></h3>
    {ctx.canEdit&&<><div className="ops-stage" role="group" aria-label="Que fotografia é">{(['before','after','other'] as const).map(s=><button type="button" key={s} aria-pressed={stage===s} onClick={()=>setStage(s)}>{PHOTO_STAGE_LABEL[s]}</button>)}</div>
     <div className="ops-shoot"><Button type="button" className="primary-btn" disabled={!!busy} onClick={()=>camera.current?.click()}>{busy.startsWith('photo')?<LoaderCircle className="spin"/>:<Camera/>} {busy.startsWith('photo ')?`A enviar ${busy.slice(6)}`:'Tirar fotografia'}</Button><Button type="button" variant="outline" disabled={!!busy} onClick={()=>gallery.current?.click()}><ImagePlus/> Da galeria</Button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e=>photos(e.target.files)}/><input ref={gallery} type="file" accept="image/*" multiple hidden onChange={e=>photos(e.target.files)}/></div></>}
    {detail?.photos.length?<ul className="ops-photos">{detail.photos.map(p=><li key={p.id}><button type="button" onClick={()=>setView(p)}><img src={photoUrl(p.id,true)} alt={`${PHOTO_STAGE_LABEL[p.stage]}, por ${p.uploadedBy}`} loading="lazy"/><span>{PHOTO_STAGE_LABEL[p.stage]}</span></button></li>)}</ul>:<p className="ops-note">{t.version?'Ainda sem fotografias.':'As fotografias ficam guardadas com a tarefa.'}</p>}</section>
   {cleaning&&talk}</div>
   {!cleaning&&talk&&<div className="ops-col ops-col-side">{talk}</div>}
  </fieldset></div>
 </DialogContent></Dialog>{view&&<Viewer photo={view} onClose={()=>setView(null)} onDelete={ctx.canEdit?()=>dropPhoto(view):undefined}/>}</>;
}
/** Uma tarefa por criar, com o que já se sabe. */
export function blank(kind:'cleaning'|'maintenance',ctx:Ctx,p:Partial<OpsTask>={}):OpsTask{
 const home=ctx.properties.find(x=>x.id===p.propertyId)||(ctx.properties.length===1?ctx.properties[0]:undefined);
 return {id:newId(),version:0,kind,propertyId:home?.id||'',propertyName:home?.name||'',unitId:'',unitNumber:'',unitCategory:'',title:'',notes:'',assignee:'',day:ctx.today,status:'todo',category:kind==='cleaning'?'stayover':'other',priority:'normal',checklist:[],resolution:'',
  auto:false,waiting:false,arriving:null,late:false,startedAt:null,doneAt:null,createdAt:null,createdBy:'',updatedBy:'',updatedAt:null,photos:0,comments:0,cover:null,...p};
}
/** Atualiza a lista a cada minuto e quando se volta à aplicação (o telemóvel fica muitas vezes no bolso). */
export function useRefresh(load:()=>void,deps:unknown[]){
 useEffect(()=>{load();const t=setInterval(()=>{if(document.visibilityState==='visible')load()},60000),back=()=>{if(document.visibilityState==='visible')load()};document.addEventListener('visibilitychange',back);window.addEventListener('online',back);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',back);window.removeEventListener('online',back)}},deps);
}
