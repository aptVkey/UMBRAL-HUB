"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Download,ExternalLink,FileText,LoaderCircle,Mail,MessageSquareText,Phone,Plus,RefreshCw,Search,Star,Trash2,UserRoundPlus,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Skeleton} from '@/components/ui/skeleton';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {toast} from 'sonner';
import {JobsEditor,hrCall,type OpeningsData} from '@/components/careers-jobs';
import {CV_ACCEPT,CV_MAX,STAGES,STAGE_HELP,STAGE_LABEL,STAGE_ONE,fileSize,isOpenStage,type Applicant,type ApplicantDetail,type Stage} from '@/lib/careers';

const json=(method:string,body:unknown):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const when=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
const day=(iso:string)=>new Date(iso).toLocaleDateString('pt-PT',{day:'numeric',month:'short'});
function since(iso:string){const d=Math.floor((Date.now()-Date.parse(iso))/864e5);return d<=0?'hoje':d===1?'ontem':d<30?`há ${d} dias`:day(iso)}
const initials=(n:string)=>n.trim().split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase()||'?';
const cvUrl=(id:string,download=false)=>`/api/hr/cv?id=${encodeURIComponent(id)}${download?'&download=1':''}`;

function Stars({value,onChange,disabled,size=16}:{value:number,onChange?:(n:number)=>void,disabled?:boolean,size?:number}){
 return <span className={'rh-stars'+(onChange?' on':'')} role={onChange?'radiogroup':undefined} aria-label={`Classificação: ${value} de 5`}>
  {[1,2,3,4,5].map(n=>onChange?<button key={n} type="button" role="radio" aria-checked={value===n} disabled={disabled} aria-label={`${n} de 5`} onClick={()=>onChange(value===n?0:n)}><Star size={size} className={n<=value?'f':''}/></button>
   :<Star key={n} size={size} className={n<=value?'f':''} aria-hidden="true"/>)}</span>;
}

/** RH › Processo de recrutamento: candidatos de cada vaga num quadro por etapas, ficha com CV e notas, e as vagas do site. */
export default function Recruitment(){
 const [view,setView]=useState<'board'|'jobs'>('board');
 const [openings,setOpenings]=useState<OpeningsData|null>(null),[filter,setFilter]=useState('all');
 const [list,setList]=useState<Applicant[]|null>(null),[canEdit,setCanEdit]=useState(false),[error,setError]=useState('');
 const [q,setQ]=useState(''),[open,setOpen]=useState(''),[adding,setAdding]=useState(false),[over,setOver]=useState<Stage|''>('');
 const loadOpenings=useCallback(async()=>{try{setOpenings(await hrCall<OpeningsData>('/api/hr/openings'))}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar.')}},[]);
 const loadList=useCallback(async(f=filter)=>{setError('');try{const d=await hrCall<{applicants:Applicant[],canEdit:boolean}>(`/api/hr/applicants?opening=${encodeURIComponent(f)}`);setList(d.applicants);setCanEdit(d.canEdit)}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar.')}},[filter]);
 useEffect(()=>{loadOpenings()},[loadOpenings]);
 useEffect(()=>{setList(null);loadList(filter)},[filter,loadList]);
 /** Atualiza sozinho de minuto a minuto e quando se volta ao separador (chegam candidaturas pelo site). */
 useEffect(()=>{const tick=()=>{if(document.visibilityState==='visible'){loadList();loadOpenings()}};const id=window.setInterval(tick,60000);document.addEventListener('visibilitychange',tick);return()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick)}},[loadList,loadOpenings]);
 const refresh=()=>{loadList();loadOpenings()};
 const chips=useMemo(()=>{
  if(!openings)return [];
  const all=openings.openings.reduce((n,o)=>n+o.total,0)+openings.spontaneous.total,unseen=openings.openings.reduce((n,o)=>n+o.unseen,0)+openings.spontaneous.unseen;
  return [{id:'all',label:'Todas',total:all,unseen,closed:false},
   ...openings.openings.filter(o=>o.status!=='draft'||o.total).map(o=>({id:o.id,label:o.title.pt||'Sem título',total:o.total,unseen:o.unseen,closed:o.status==='closed'})),
   {id:'spontaneous',label:'Espontâneas',total:openings.spontaneous.total,unseen:openings.spontaneous.unseen,closed:false}];
 },[openings]);
 const shown=useMemo(()=>{const s=q.trim().toLowerCase();return (list||[]).filter(a=>!s||[a.name,a.email,a.phone,a.openingTitle].some(v=>v.toLowerCase().includes(s)))},[list,q]);
 const active=shown.filter(a=>isOpenStage(a.stage)).length,hired=shown.filter(a=>a.stage==='hired').length,fresh=shown.filter(a=>!a.seen).length;

 /** Arrastar um cartão para outra coluna muda a etapa (atualiza já e confirma no servidor). */
 async function move(id:string,stage:Stage){
  const a=list?.find(x=>x.id===id);if(!a||a.stage===stage)return;
  setList(l=>l?.map(x=>x.id===id?{...x,stage,stageAt:new Date().toISOString()}:x)||null);
  try{const r=await hrCall<{version:number}>('/api/hr/applicants',json('PATCH',{id,version:a.version,stage}));setList(l=>l?.map(x=>x.id===id?{...x,version:r.version}:x)||null);toast.success(`${a.name}: ${STAGE_ONE[stage]}`)}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível mudar a etapa.');loadList()}
 }
 const current=chips.find(c=>c.id===filter);
 return <div className="rh">
  <div className="page-heading rh-head"><div><div className="eyebrow">RH</div><h1>Processo de recrutamento</h1><p>As candidaturas que chegam pelo site, vaga a vaga, da primeira leitura do CV até à contratação.</p></div>
   <div className="ops-switch" role="group" aria-label="Vista"><button type="button" aria-pressed={view==='board'} onClick={()=>setView('board')}>Candidatos</button><button type="button" aria-pressed={view==='jobs'} onClick={()=>setView('jobs')}>Vagas</button></div></div>
  {view==='jobs'?<JobsEditor onChange={refresh} onCandidates={id=>{setFilter(id);setView('board')}}/>:<>
   <nav className="rh-chips" aria-label="Vagas">{!openings?<Skeleton className="h-10 w-full"/>:chips.map(c=><button key={c.id} type="button" aria-pressed={filter===c.id} className={c.closed?'closed':''} onClick={()=>setFilter(c.id)}>
    <span>{c.label}</span><b>{c.total}</b>{c.unseen>0&&<em title={`${c.unseen} por abrir`}>{c.unseen}</em>}</button>)}</nav>
   <div className="ops-filters rh-bar">
    <label className="bar-search"><Search size={16}/><Input value={q} onChange={e=>setQ(e.target.value)} placeholder="Procurar por nome, email ou telemóvel" aria-label="Procurar candidatos"/></label>
    <span className="rh-sum">{list?`${active} em processo · ${hired} ${hired===1?'contratado':'contratados'}${fresh?` · ${fresh} por abrir`:''}`:''}</span>
    <Button variant="ghost" size="icon" onClick={refresh} aria-label="Atualizar"><RefreshCw/></Button>
    {canEdit&&<Button onClick={()=>setAdding(true)}><UserRoundPlus/> Novo candidato</Button>}
   </div>
   {error?<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={refresh}>Tentar novamente</Button></div>
   :!list?<div className="rh-board">{STAGES.slice(0,4).map(s=><div key={s} className="rh-col"><Skeleton className="h-28"/><Skeleton className="h-28"/></div>)}</div>
   :!list.length?<div className="jb-empty rh-empty"><UserRoundPlus/><p><strong>{filter==='all'?'Ainda não chegaram candidaturas.':`Ainda não há candidatos ${filter==='spontaneous'?'espontâneos':`para ${current?.label||'esta vaga'}`}.`}</strong> {openings?.openings.some(o=>o.status==='published')?'As candidaturas feitas no site aparecem aqui sozinhas.':'Publica uma vaga no separador Vagas: aparece na página Carreiras do site e as candidaturas chegam aqui.'}</p>
     {openings&&!openings.openings.some(o=>o.status==='published')&&<Button variant="outline" onClick={()=>setView('jobs')}><Plus/> Criar vaga</Button>}</div>
   :<div className="rh-board" role="list">{STAGES.map(s=>{const items=shown.filter(a=>a.stage===s);return <section key={s} role="listitem" className={`rh-col st-${s}${over===s?' over':''}`} aria-label={STAGE_LABEL[s]}
     onDragOver={e=>{if(!canEdit)return;e.preventDefault();e.dataTransfer.dropEffect='move';if(over!==s)setOver(s)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver('')}}
     onDrop={e=>{e.preventDefault();setOver('');const id=e.dataTransfer.getData('text/x-applicant');if(id)move(id,s)}}>
     <header title={STAGE_HELP[s]}><h2>{STAGE_LABEL[s]}</h2><span>{items.length}</span></header>
     <ul>{items.map(a=><li key={a.id}><button type="button" className={'rh-card'+(a.seen?'':' fresh')} draggable={canEdit} onDragStart={e=>{e.dataTransfer.setData('text/x-applicant',a.id);e.dataTransfer.effectAllowed='move'}} onClick={()=>setOpen(a.id)}>
      <span className="rh-avatar" aria-hidden="true">{initials(a.name)}</span>
      <span className="rh-card-main"><strong>{a.name}</strong>{filter==='all'&&<small>{a.openingTitle||'Espontânea'}</small>}
       <span className="rh-card-meta">{!a.seen&&<em>Nova</em>}<time dateTime={a.createdAt}>{since(a.createdAt)}</time>{a.hasCv&&<FileText size={13} aria-label="Tem CV"/>}{a.notes>0&&<span className="rh-n"><MessageSquareText size={13}/>{a.notes}</span>}</span>
       {a.rating>0&&<Stars value={a.rating} size={13}/>}</span></button></li>)}
      {!items.length&&<li className="rh-none">{canEdit?'Arrasta um cartão para aqui':'Ninguém nesta etapa'}</li>}</ul>
    </section>})}</div>}
  </>}
  {open&&<ApplicantSheet id={open} canEdit={canEdit} openings={openings} onClose={()=>setOpen('')} onChanged={refresh}/>}
  {adding&&<NewApplicant openings={openings} initial={filter==='all'||filter==='spontaneous'?'':filter} onClose={()=>setAdding(false)} onSaved={id=>{setAdding(false);refresh();setOpen(id)}}/>}
 </div>;
}

/**
 * Pré-visualização do PDF dentro da ficha. O hub não pode ser embebido (proteção contra clickjacking), por isso
 * o PDF é descarregado e mostrado a partir de uma cópia local (blob) em vez do endereço da API.
 */
function PdfPreview({id,title}:{id:string,title:string}){
 const [src,setSrc]=useState(''),[failed,setFailed]=useState(false);
 useEffect(()=>{let url='',live=true;setSrc('');setFailed(false);
  fetch(cvUrl(id),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>{if(!live)return;url=URL.createObjectURL(new Blob([b],{type:'application/pdf'}));setSrc(url)}).catch(()=>{if(live)setFailed(true)});
  return()=>{live=false;if(url)URL.revokeObjectURL(url)}},[id]);
 if(failed)return <p className="rh-cv-none">Não foi possível mostrar o CV aqui. Usa Abrir ou Descarregar.</p>;
 return src?<iframe className="rh-cv-frame" src={src+'#navpanes=0&view=FitH'} title={title}/>:<div className="rh-cv-frame rh-cv-loading"><LoaderCircle className="spin"/></div>;
}

/** Ficha do candidato: contactos, CV, etapa, classificação, notas e histórico. */
function ApplicantSheet({id,canEdit,openings,onClose,onChanged}:{id:string,canEdit:boolean,openings:OpeningsData|null,onClose:()=>void,onChanged:()=>void}){
 const [d,setD]=useState<ApplicantDetail|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[confirm,setConfirm]=useState(false);
 const changed=useRef(false);
 const load=useCallback(async()=>{try{setD((await hrCall<{detail:ApplicantDetail}>(`/api/hr/applicants/${encodeURIComponent(id)}`)).detail);setError('')}catch(e){setError(e instanceof Error?e.message:'Não foi possível abrir a ficha.')}},[id]);
 useEffect(()=>{load().then(()=>{changed.current=true})},[load]);
 const close=()=>{if(note.trim()&&!window.confirm('A nota que escreveste ainda não foi guardada. Sair na mesma?'))return;if(changed.current)onChanged();onClose()};
 async function update(patch:{stage?:Stage,rating?:number,openingId?:string}){
  if(!d)return;setBusy(true);
  try{await hrCall('/api/hr/applicants',json('PATCH',{id,version:d.applicant.version,...patch}));changed.current=true;await load()}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível guardar.');load()}finally{setBusy(false)}
 }
 async function addNote(){const body=note.trim();if(!body)return;setBusy(true);
  try{await hrCall(`/api/hr/applicants/${encodeURIComponent(id)}/notes`,json('POST',{body}));setNote('');changed.current=true;await load()}
  catch(e){toast.error(e instanceof Error?e.message:'Não foi possível guardar a nota.')}finally{setBusy(false)}}
 async function remove(){setBusy(true);try{await hrCall(`/api/hr/applicants?id=${encodeURIComponent(id)}`,{method:'DELETE'});toast.success('Candidatura apagada.');onChanged();onClose()}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível apagar.');setBusy(false)}}
 const a=d?.applicant,pdf=a?.cvType==='application/pdf',img=a?.cvType.startsWith('image/');
 const notes=d?.log.filter(l=>l.kind==='note').reverse()||[],events=d?.log.filter(l=>l.kind!=='note').reverse()||[];
 const wa=a?.phone.replace(/[^\d+]/g,'').replace(/^00/,'+'),waNum=wa?(wa.startsWith('+')?wa.slice(1):wa.length===9?'351'+wa:wa):'';
 return <Dialog open onOpenChange={v=>{if(!v)close()}}><DialogContent className={'ops-sheet hr-dlg rh-sheet'+(a?.cvName?' has-cv':'')} showCloseButton={false} onInteractOutside={e=>e.preventDefault()}>
  <header className="ops-sheet-head rh-sheet-head">{a&&<span className="rh-avatar big" aria-hidden="true">{initials(a.name)}</span>}<div><DialogTitle>{a?.name||'Candidato'}</DialogTitle><DialogDescription>{a?`${a.openingTitle||'Candidatura espontânea'} · ${a.source==='site'?'pelo site':'acrescentado no hub'} ${since(a.createdAt)}`:'A abrir a ficha…'}</DialogDescription></div><button type="button" className="ops-x" aria-label="Fechar" onClick={close}><X size={20}/></button></header>
  <div className="ops-sheet-body rh-sheet-body">
   {error?<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>
   :!a?<div className="loading-list"><Skeleton className="h-24"/><Skeleton className="h-64"/></div>
   :<div className="rh-cols">
    <div className="rh-cv">
     {a.cvName?<>
      <div className="rh-cv-bar"><FileText size={18}/><span><strong>{a.cvName}</strong><small>{fileSize(a.cvSize)}</small></span>
       <Button variant="outline" size="sm" asChild><a href={cvUrl(a.id)} target="_blank" rel="noopener"><ExternalLink/> Abrir</a></Button>
       <Button variant="outline" size="sm" asChild><a href={cvUrl(a.id,true)}><Download/> Descarregar</a></Button></div>
      {pdf?<PdfPreview id={a.id} title={`CV de ${a.name}`}/>
       :img?<img className="rh-cv-img" src={cvUrl(a.id)} alt={`CV de ${a.name}`}/>
       :<p className="rh-cv-none">Os ficheiros Word não se pré-visualizam no hub. Usa Abrir ou Descarregar.</p>}
     </>:<p className="rh-cv-none">Esta candidatura não tem CV.</p>}
    </div>
    <div className="rh-info">
     <section className="rh-block"><h3>Contactos</h3>
      <ul className="rh-contacts">
       {a.email&&<li><Mail size={16}/><a href={`mailto:${a.email}`}>{a.email}</a></li>}
       {a.phone&&<li><Phone size={16}/><a href={`tel:${a.phone.replace(/\s/g,'')}`}>{a.phone}</a>{waNum&&<a className="rh-wa" href={`https://wa.me/${waNum}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}</li>}
      </ul>
      {a.message&&<blockquote className="rh-message">{a.message}</blockquote>}
      <p className="rh-small">Recebida a {when(a.createdAt)} · língua {a.lang.toUpperCase()}{a.consentAt?' · autorizou o tratamento de dados':''}</p></section>
     <section className="rh-block"><h3>Etapa</h3>
      <div className="rh-stages" role="group" aria-label="Etapa">{STAGES.map(s=><button key={s} type="button" className={'st-'+s} aria-pressed={a.stage===s} disabled={!canEdit||busy} title={STAGE_HELP[s]} onClick={()=>update({stage:s})}>{STAGE_ONE[s]}</button>)}</div>
      <div className="rh-row"><span>Classificação</span><Stars value={a.rating} disabled={!canEdit||busy} onChange={canEdit?n=>update({rating:n}):undefined} size={20}/></div>
      {openings&&<label className="rh-row"><span>Vaga</span><select className="native-select" value={a.openingId||''} disabled={!canEdit||busy} onChange={e=>update({openingId:e.target.value})}>
       <option value="">Candidatura espontânea</option>{openings.openings.map(o=><option key={o.id} value={o.id}>{o.title.pt}{o.status==='closed'?' (fechada)':o.status==='draft'?' (rascunho)':''}</option>)}</select></label>}
     </section>
     <section className="rh-block"><h3>Notas <small>{notes.length||''}</small></h3>
      {canEdit&&<div className="rh-note-add"><Textarea value={note} rows={3} maxLength={4000} placeholder="Ex.: Boa conversa ao telefone. Disponível a partir de março. Marcar entrevista." onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter')addNote()}}/>
       <Button size="sm" disabled={busy||!note.trim()} onClick={addNote}>{busy&&<LoaderCircle className="spin"/>}Guardar nota</Button></div>}
      {notes.length?<ul className="rh-notes">{notes.map(n=><li key={n.id}><p>{n.body}</p><span>{n.byName} · {when(n.at)}</span></li>)}</ul>:<p className="rh-small">Ainda sem notas.</p>}
     </section>
     <section className="rh-block"><h3>Histórico</h3><ul className="ops-log rh-log">{events.map(l=><li key={l.id}><b>{l.body}</b><time dateTime={l.at}>{when(l.at)}</time>{l.byName&&l.kind!=='created'&&<p>{l.byName}</p>}</li>)}</ul></section>
     {canEdit&&<div className="ops-end">{confirm?<span className="ops-confirm">Apagar a candidatura, as notas e o CV? Não dá para desfazer.<Button size="sm" className="ops-danger" disabled={busy} onClick={remove}>Apagar</Button><Button size="sm" variant="ghost" onClick={()=>setConfirm(false)}>Cancelar</Button></span>
      :<Button variant="ghost" className="ops-del" onClick={()=>setConfirm(true)}><Trash2/> Apagar candidatura</Button>}</div>}
    </div>
   </div>}
  </div>
 </DialogContent></Dialog>;
}

/** Acrescentar à mão um candidato que não veio pelo site (por exemplo, entregou o CV em mão). */
function NewApplicant({openings,initial,onClose,onSaved}:{openings:OpeningsData|null,initial:string,onClose:()=>void,onSaved:(id:string)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[file,setFile]=useState<File|null>(null);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);if(file)f.set('cv',file);else f.delete('cv');
  setBusy(true);setError('');
  try{const r=await hrCall<{id:string}>('/api/hr/applicants',{method:'POST',body:f});toast.success('Candidato acrescentado.');onSaved(r.id)}
  catch(err){setError(err instanceof Error?err.message:'Não foi possível guardar.')}finally{setBusy(false)}
 }
 return <Dialog open onOpenChange={v=>{if(!v&&!busy)onClose()}}><DialogContent className="ops-sheet hr-dlg rh-new" showCloseButton={false}>
  <header className="ops-sheet-head"><div><DialogTitle>Novo candidato</DialogTitle><DialogDescription>Para quem não se candidatou pelo site. Entra na etapa Candidaturas.</DialogDescription></div><button type="button" className="ops-x" aria-label="Fechar" onClick={onClose}><X size={20}/></button></header>
  <form className="ops-sheet-body" onSubmit={submit}><fieldset disabled={busy} className="ops-grid">
   <label className="ops-field wide"><span>Nome</span><Input name="name" required minLength={2} maxLength={120} autoComplete="off"/></label>
   <label className="ops-field"><span>Email</span><Input name="email" type="email" required maxLength={180} autoComplete="off"/></label>
   <label className="ops-field"><span>Telemóvel</span><Input name="phone" type="tel" required minLength={6} maxLength={40} autoComplete="off"/></label>
   <label className="ops-field wide"><span>Vaga</span><select name="openingId" className="native-select" defaultValue={initial}><option value="">Candidatura espontânea</option>{openings?.openings.map(o=><option key={o.id} value={o.id}>{o.title.pt}{o.status!=='published'?` (${o.status==='closed'?'fechada':'rascunho'})`:''}</option>)}</select></label>
   <label className="ops-field wide"><span>CV (opcional, até 4 MB)</span><Input type="file" accept={CV_ACCEPT} onChange={e=>{const x=e.target.files?.[0]||null;if(x&&x.size>CV_MAX){setError('O CV tem mais de 4 MB.');e.target.value='';setFile(null);return}setError('');setFile(x)}}/></label>
   <label className="ops-field wide"><span>Mensagem ou observações (opcional)</span><Textarea name="message" rows={3} maxLength={3000}/></label>
   {error&&<p className="field-error wide" role="alert">{error}</p>}
   <div className="ops-end wide"><span/><Button type="submit">{busy&&<LoaderCircle className="spin"/>}Acrescentar</Button></div>
  </fieldset></form>
 </DialogContent></Dialog>;
}
