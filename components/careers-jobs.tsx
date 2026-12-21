"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,BriefcaseBusiness,ExternalLink,LoaderCircle,Plus,RefreshCw,Trash2,Users,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {toast} from 'sonner';
import {SiteTexts,type SiteTextField} from '@/components/site-texts';
import {href} from '@/components/site/links';
import {DEPARTMENTS,EMPLOYMENT,OPENING_STATUS_LABEL,departmentLabel,employmentLabel,newOpening,placeOf,slugify,type Opening,type OpeningInput,type OpeningStatus} from '@/lib/careers';
import {SITE_REGIONS,type SiteText} from '@/lib/site';

export type OpeningsData={openings:Opening[],spontaneous:{total:number,active:number,unseen:number},canEdit:boolean};
export async function hrCall<T>(url:string,init?:RequestInit):Promise<T>{
 let r:Response;try{r=await fetch(url,{cache:'no-store',...init})}catch{throw Error('Sem ligação. Verifica a internet e tenta novamente.')}
 const d=await r.json().catch(()=>({})) as T&{error?:string};if(!r.ok)throw Error(d.error||'Não foi possível concluir. Tenta novamente.');return d;
}
const json=(method:string,body:unknown):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const FIELDS:readonly SiteTextField[]=[
 {key:'title',label:'Título da vaga',rows:1,max:120,hint:'Ex.: Rececionista'},
 {key:'summary',label:'Resumo (aparece na lista de vagas)',rows:2,max:300},
 {key:'description',label:'Descrição completa',rows:16,max:8000,hint:'Uma linha em branco separa blocos. "## " no início faz um título; "- " no início faz um ponto da lista.'},
];
const meta=(o:Opening)=>[departmentLabel(o.department),employmentLabel(o.employment),placeOf(o)].filter(Boolean).join(' · ');
const people=(n:number)=>`${n} ${n===1?'candidatura':'candidaturas'}`;

/**
 * Vagas de emprego publicadas no site (página Carreiras). Aparece no Website e no RH.
 * `onCandidates` (no RH) abre o quadro de recrutamento dessa vaga.
 */
export function JobsEditor({onCandidates,onChange}:{onCandidates?:(id:string)=>void,onChange?:()=>void}){
 const [data,setData]=useState<OpeningsData|null>(null),[error,setError]=useState(''),[edit,setEdit]=useState<OpeningInput|null>(null),[busy,setBusy]=useState('');
 const load=useCallback(async()=>{setError('');try{setData(await hrCall<OpeningsData>('/api/hr/openings'))}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar.')}},[]);
 useEffect(()=>{load()},[load]);
 const list=data?.openings||[],canEdit=!!data?.canEdit;
 async function move(o:Opening,d:-1|1){
  const same=list.filter(x=>x.status===o.status),i=same.findIndex(x=>x.id===o.id),j=i+d;if(j<0||j>=same.length)return;
  const order=[...same];[order[i],order[j]]=[order[j],order[i]];
  const ids=[...order.map(x=>x.id),...list.filter(x=>x.status!==o.status).map(x=>x.id)];
  setData(v=>v&&{...v,openings:[...order,...list.filter(x=>x.status!==o.status)].sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id))});
  setBusy(o.id);try{await hrCall('/api/hr/openings',json('PATCH',{ids}));await load()}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível mudar a ordem.');load()}finally{setBusy('')}
 }
 const groups:[OpeningStatus,string][]=[['published','No site'],['draft','Rascunhos'],['closed','Fechadas']];
 return <section className="panel jb-jobs">
  <div className="panel-heading"><h2><BriefcaseBusiness size={18}/> Vagas</h2><span className="muted">{data?`${list.filter(o=>o.status==='published').length} no site`:''}</span>
   <Button variant="ghost" size="sm" onClick={load} aria-label="Atualizar"><RefreshCw/></Button>
   {canEdit&&<Button size="sm" onClick={()=>setEdit(newOpening(crypto.randomUUID()))}><Plus/> Nova vaga</Button>}</div>
  <div className="jb-body">{error?<div className="error-banner" role="alert">{error}<Button variant="outline" onClick={load}>Tentar novamente</Button></div>
  :!data?<div className="loading-list"><Skeleton className="h-16"/><Skeleton className="h-16"/></div>
  :!list.length?<div className="jb-empty"><BriefcaseBusiness/><p><strong>Ainda não há vagas.</strong> Cria a primeira: fica em rascunho até a publicares. As vagas publicadas aparecem na página Carreiras do site e as candidaturas chegam ao RH, em Processo de recrutamento.</p>{canEdit&&<Button onClick={()=>setEdit(newOpening(crypto.randomUUID()))}><Plus/> Nova vaga</Button>}</div>
  :groups.map(([status,label])=>{const items=list.filter(o=>o.status===status);if(!items.length)return null;return <div key={status} className="jb-group"><h3>{label}<span>{items.length}</span></h3>
   <ul className="jb-job-list">{items.map((o,i)=><li key={o.id} className={'s-'+o.status}>
    <button type="button" className="jb-job-main" onClick={()=>setEdit({...o})}><strong>{o.title.pt||'Sem título'}</strong><span>{meta(o)||'Sem área nem local'}</span></button>
    <div className="jb-job-side">
     <button type="button" className="jb-job-count" disabled={!onCandidates||!o.total} onClick={()=>onCandidates?.(o.id)} title={onCandidates&&o.total?'Ver os candidatos desta vaga':undefined}><Users size={15}/>{people(o.total)}{o.unseen>0&&<em>{o.unseen} {o.unseen===1?'nova':'novas'}</em>}</button>
     {o.status==='published'&&<Button variant="ghost" size="icon" asChild><a href={href('pt',`carreiras/${o.slug}`)} target="_blank" rel="noopener" aria-label="Ver no site" title="Ver no site"><ExternalLink/></a></Button>}
     {canEdit&&status==='published'&&items.length>1&&<span className="jb-move"><Button variant="ghost" size="icon" disabled={i===0||!!busy} onClick={()=>move(o,-1)} aria-label="Subir"><ArrowUp/></Button><Button variant="ghost" size="icon" disabled={i===items.length-1||!!busy} onClick={()=>move(o,1)} aria-label="Descer"><ArrowDown/></Button></span>}
    </div></li>)}</ul></div>})}</div>
  {edit&&<JobDialog value={edit} canEdit={canEdit} total={list.find(o=>o.id===edit.id)?.total||0} onClose={()=>setEdit(null)} onSaved={()=>{setEdit(null);load();onChange?.()}}/>}
 </section>;
}

function JobDialog({value,canEdit,total,onClose,onSaved}:{value:OpeningInput,canEdit:boolean,total:number,onClose:()=>void,onSaved:()=>void}){
 const [o,setO]=useState<OpeningInput>(value),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
 const isNew=value.version===0,slugTouched=useRef(!isNew);
 const set=<K extends keyof OpeningInput>(k:K,v:OpeningInput[K])=>setO(x=>({...x,[k]:v}));
 const texts={title:o.title,summary:o.summary,description:o.description} as Record<string,SiteText>;
 function setTexts(next:Record<string,SiteText>){setO(x=>({...x,title:next.title,summary:next.summary,description:next.description,slug:slugTouched.current?x.slug:slugify(next.title.pt)}))}
 const dirty=JSON.stringify(o)!==JSON.stringify(value);
 async function save(status=o.status){
  setBusy(true);setError('');
  try{await hrCall('/api/hr/openings',json('POST',{...o,status,description:{...o.description}}));toast.success(isNew?'Vaga criada.':status!==value.status&&status==='published'?'Vaga publicada no site.':status==='closed'&&value.status!=='closed'?'Vaga fechada.':'Vaga guardada.');onSaved()}
  catch(e){setError(e instanceof Error?e.message:'Não foi possível guardar.')}finally{setBusy(false)}
 }
 async function remove(){setBusy(true);try{await hrCall(`/api/hr/openings?id=${encodeURIComponent(o.id)}`,{method:'DELETE'});toast.success('Vaga apagada.');onSaved()}catch(e){setError(e instanceof Error?e.message:'Não foi possível apagar.');setConfirm(false)}finally{setBusy(false)}}
 const close=()=>{if(dirty&&!busy&&!window.confirm('Sair sem guardar as alterações desta vaga?'))return;onClose()};
 return <Dialog open onOpenChange={v=>{if(!v)close()}}><DialogContent className="ops-sheet hr-dlg jb-sheet" showCloseButton={false} onInteractOutside={e=>e.preventDefault()}>
  <header className="ops-sheet-head"><div><DialogTitle>{isNew?'Nova vaga':o.title.pt||'Vaga'}</DialogTitle><DialogDescription>{isNew?'Fica em rascunho até a publicares. Escreve em português e traduz no fim.':`${OPENING_STATUS_LABEL[value.status]} · ${people(total)}`}</DialogDescription></div><button type="button" className="ops-x" aria-label="Fechar" onClick={close}><X size={20}/></button></header>
  <div className="ops-sheet-body"><fieldset disabled={!canEdit||busy} className="jb-job-form">
   <div className="jb-job-texts"><SiteTexts fields={FIELDS} values={texts} onChange={setTexts} canEdit={canEdit} idPrefix={`job-${o.id.slice(0,8)}`}/></div>
   <div className="jb-job-fields">
    {!isNew&&<div className="ops-field"><span>Estado</span><div className="ops-seg jb-status" role="group" aria-label="Estado">{(['draft','published','closed'] as OpeningStatus[]).map(s=><button key={s} type="button" aria-pressed={o.status===s} className={'st-'+s} onClick={()=>set('status',s)}>{OPENING_STATUS_LABEL[s]}</button>)}</div>
     <p className="jb-help">{o.status==='draft'?'Só se vê no hub.':o.status==='published'?'Aparece na página Carreiras e recebe candidaturas.':'Sai da lista do site e deixa de receber candidaturas. Os candidatos ficam no RH.'}</p></div>}
    <label className="ops-field"><span>Área</span><select className="native-select" value={o.department} onChange={e=>set('department',e.target.value)}><option value="">Sem área</option>{DEPARTMENTS.map(d=><option key={d.key} value={d.key}>{d.label.pt}</option>)}</select></label>
    <label className="ops-field"><span>Tipo de contrato</span><select className="native-select" value={o.employment} onChange={e=>set('employment',e.target.value)}><option value="">Não indicar</option>{EMPLOYMENT.map(d=><option key={d.key} value={d.key}>{d.label.pt}</option>)}</select></label>
    <label className="ops-field"><span>Região</span><select className="native-select" value={o.region} onChange={e=>set('region',e.target.value)}><option value="">Sem região</option>{SITE_REGIONS.map(r=><option key={r.key} value={r.key}>{r.label.pt}</option>)}</select></label>
    <label className="ops-field"><span>Localidade</span><Input value={o.city} maxLength={80} placeholder="Ex.: Albufeira" onChange={e=>set('city',e.target.value)}/></label>
    <label className="ops-field"><span>Endereço no site</span><Input value={o.slug} maxLength={80} placeholder="rececionista-albufeira" onChange={e=>{slugTouched.current=true;set('slug',slugify(e.target.value)||e.target.value.toLowerCase())}}/><small className="jb-help">byumbral.com/carreiras/{o.slug||'…'}</small></label>
   </div>
   {error&&<p className="field-error jb-error" role="alert">{error}</p>}
   {canEdit&&<div className="ops-savebar jb-savebar">
    {!isNew&&(confirm?<span className="ops-confirm">Apagar esta vaga?<Button size="sm" className="ops-danger" disabled={busy} onClick={remove}>Apagar</Button><Button size="sm" variant="ghost" onClick={()=>setConfirm(false)}>Cancelar</Button></span>
     :<Button variant="ghost" className="ops-del" disabled={busy} onClick={()=>total?setError('Esta vaga já tem candidaturas. Fecha-a em vez de a apagar, para não perderes o histórico.'):setConfirm(true)}><Trash2/> Apagar</Button>)}
    <span className="jb-save-actions">{isNew&&<Button variant="outline" disabled={busy} onClick={()=>save('draft')}>Guardar rascunho</Button>}
     <Button disabled={busy||(!dirty&&!isNew)} onClick={()=>save(isNew?'published':o.status)}>{busy&&<LoaderCircle className="spin"/>}{isNew?'Publicar no site':'Guardar'}</Button></span>
   </div>}
  </fieldset></div>
 </DialogContent></Dialog>;
}
