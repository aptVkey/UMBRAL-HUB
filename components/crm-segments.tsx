"use client";
import {useEffect,useState} from 'react';
import {Filter as FilterIcon,LoaderCircle,Mail,Pencil,Plus,SlidersHorizontal,Sparkles,Trash2,Users} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {euro} from '@/lib/collab';
import {newId} from '@/lib/property';
import {listFilterSchema} from '@/lib/messaging';
import {countryName} from '@/lib/reservation';
import {DEFAULT_RULES,describeFilter,EMPTY_FILTER,isFiltered,rulesSchema,SEGMENT_ACTION,SEGMENT_COLOR,SEGMENT_LABEL,segmentRule,SEGMENTS,type Filter,type Overview,type Rules,type SavedSegment,type SegmentInput} from '@/lib/crm';
import {API,call,Confirm,Failed,Field,json,Loading,msg,pct,plural,Sheet,useLoad} from '@/components/crm-ui';
import {FilterFields} from '@/components/crm';

type Count={n:number,reachable:number,ltvCents:number};
export default function Segments({onShow,onTab}:{onShow:(f:Filter)=>void,onTab:(t:string)=>void}){
 const {data:o,error,load}=useLoad<Overview>(API+'overview'),{data:s,error:e2,load:reload}=useLoad<{segments:SavedSegment[]}>(API+'segments');
 const [rules,setRules]=useState(false),[edit,setEdit]=useState<SegmentInput|null>(null),[campaign,setCampaign]=useState<{name:string,filter:Filter}|null>(null);
 if(error||e2)return <Failed error={error||e2} retry={()=>{load();reload()}}/>;if(!o||!s)return <Loading/>;
 const rule=segmentRule(o.rules),names={property:(id:string)=>o.properties.find(p=>p.id===id)?.name||'Alojamento',country:countryName};
 const list=(name:string,filter:Filter,n:number)=>o.canCampaign&&<Button variant="ghost" size="sm" disabled={!n} onClick={()=>setCampaign({name,filter})} aria-label={`Criar lista de email com ${name}`}><Mail/> Criar lista</Button>;
 return <div className="crm"><div className="em-bar"><p className="em-note">Cada cliente está sempre num só destes segmentos, e muda sozinho com as reservas.</p>{o.canManage&&<div className="em-bar-end"><Button variant="outline" onClick={()=>setRules(true)}><SlidersHorizontal/> Ajustar regras</Button></div>}</div>
  <div className="crm-seg-cards">{SEGMENTS.map(k=>{const x=o.segments[k],f={...EMPTY_FILTER,segments:[k]};return <article key={k} className="panel" style={{borderTopColor:SEGMENT_COLOR[k]}}><header><h2>{SEGMENT_LABEL[k]}</h2><b>{x.n.toLocaleString('pt-PT')}</b></header><p>{rule[k]}</p>
    <dl><div><dt>Dos clientes</dt><dd>{pct(o.clients?x.n/o.clients:null)}</dd></div><div><dt>Valor total</dt><dd>{x.ltvCents?euro(x.ltvCents):'—'}</dd></div><div><dt>Por cliente</dt><dd>{x.ltvCents&&x.n?euro(x.ltvCents/x.n):'—'}</dd></div></dl>
    <p className="crm-tip"><Sparkles size={15}/>{SEGMENT_ACTION[k]}</p><footer><Button variant="outline" size="sm" disabled={!x.n} onClick={()=>onShow(f)}><Users/> Ver clientes</Button>{list(SEGMENT_LABEL[k],f,x.n)}</footer></article>})}</div>
  <section className="panel crm-card"><header><div><h2>Os teus segmentos</h2><p>Junta condições (alojamento, país, valor, origem, etiqueta…) e guarda-as com um nome.</p></div>{o.canManage&&<Button onClick={()=>setEdit({id:newId(),version:0,name:'',filter:EMPTY_FILTER})}><Plus/> Novo segmento</Button>}</header>
   {!s.segments.length?<p className="crm-none">Ainda não há segmentos guardados. Exemplos: «Espanhóis com 2 ou mais reservas», «Famílias do Algarve sem voltar há 1 ano».</p>
   :<ul className="crm-saved">{s.segments.map(x=><li key={x.id}><div><strong>{x.name}</strong><span>{describeFilter(x.filter,names).join(' · ')}</span></div><b>{plural(x.count,'cliente','clientes')}</b><div><Button variant="outline" size="sm" onClick={()=>onShow(x.filter)}><Users/> Ver clientes</Button>{list(x.name,x.filter,x.count)}{o.canManage&&<Button variant="ghost" size="icon" aria-label={`Editar ${x.name}`} onClick={()=>{const {count,...v}=x;setEdit(v)}}><Pencil/></Button>}</div></li>)}</ul>}</section>
  {rules&&<RulesDialog value={o.rules} onClose={()=>setRules(false)} onSaved={()=>{setRules(false);load();reload()}}/>}
  {edit&&<SegmentDialog value={edit} o={o} onClose={()=>setEdit(null)} onSaved={()=>{setEdit(null);reload()}}/>}
  {campaign&&<ListDialog {...campaign} onClose={()=>setCampaign(null)} onDone={()=>{setCampaign(null);onTab('Listas')}}/>}</div>;
}
function useCount(filter:Filter){
 const [n,setN]=useState<Count|null>(null),key=JSON.stringify(filter);
 useEffect(()=>{let live=true;setN(null);const t=setTimeout(()=>call<Count>(API+'segments',json('PUT',{filter})).then(d=>{if(live)setN(d)}).catch(()=>{}),250);return()=>{live=false;clearTimeout(t)}},[key]);return n;
}
function SegmentDialog({value,o,onClose,onSaved}:{value:SegmentInput,o:Overview,onClose:()=>void,onSaved:()=>void}){
 const [v,setV]=useState(value),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ask,setAsk]=useState(false),n=useCount(v.filter);
 async function run(fn:()=>Promise<unknown>,ok:string){setBusy(true);setError('');try{await fn();toast.success(ok);onSaved()}catch(e){setError(msg(e))}finally{setBusy(false)}}
 return <><Sheet title={value.version?'Editar segmento':'Novo segmento'} sub="Um cliente tem de cumprir todas as condições. Dentro de cada uma, basta uma das opções escolhidas." onClose={onClose} footer={<>{value.version>0&&<Button variant="ghost" className="ops-del" disabled={busy} onClick={()=>setAsk(true)}><Trash2/> Apagar</Button>}{error&&<span className="field-error" role="alert">{error}</span>}<span className="crm-live" aria-live="polite"><FilterIcon size={16}/>{n?<>{plural(n.n,'cliente','clientes')} · {n.reachable.toLocaleString('pt-PT')} com campanhas possíveis</>:'A contar…'}</span><Button className="primary-btn" disabled={busy||!v.name.trim()||!isFiltered(v.filter)} onClick={()=>run(()=>call(API+'segments',json('POST',v)),'Segmento guardado.')}>{busy&&<LoaderCircle className="spin"/>}Guardar</Button></>}>
   <div className="em-grid"><Field label="Nome" wide><Input value={v.name} maxLength={80} placeholder="Ex.: Espanhóis que já voltaram" onChange={e=>setV({...v,name:e.target.value})}/></Field></div>
   <FilterFields filter={v.filter} onChange={filter=>setV({...v,filter})} lists={{properties:o.properties,countries:o.countries,tags:o.tags.map(t=>t.tag)}}/></Sheet>
  {ask&&<Confirm title="Apagar este segmento?" text="Os clientes não são alterados. As listas de email já criadas a partir dele continuam a funcionar." action="Apagar" danger onClose={()=>setAsk(false)} onOk={()=>run(()=>call(API+'segments?id='+encodeURIComponent(v.id),{method:'DELETE'}),'Segmento apagado.')}/>}</>;
}
function RulesDialog({value,onClose,onSaved}:{value:Rules,onClose:()=>void,onSaved:()=>void}){
 const [v,setV]=useState(value),[busy,setBusy]=useState(false),[error,setError]=useState(''),p=rulesSchema.safeParse(v),rule=segmentRule(p.success?p.data:value);
 const n=(k:keyof Rules,label:string,help:string)=><Field label={label} help={help}><Input type="number" inputMode="numeric" min={1} value={Number.isNaN(v[k])?'':v[k]} onChange={e=>setV({...v,[k]:e.target.value===''?NaN:Number(e.target.value)})}/></Field>;
 async function save(){setBusy(true);setError('');try{await call(API+'rules',json('POST',v));toast.success('Regras guardadas. Os segmentos já foram atualizados.');onSaved()}catch(e){setError(msg(e))}finally{setBusy(false)}}
 return <Sheet title="Regras dos segmentos" sub="São vistas por ordem: a primeira que o cliente cumprir decide o segmento." onClose={onClose} footer={<><Button variant="ghost" className="em-move" disabled={busy} onClick={()=>setV(DEFAULT_RULES)}>Repor as originais</Button>{(error||!p.success)&&<span className="field-error" role="alert">{error||p.error?.issues[0]?.message}</span>}<Button className="primary-btn" disabled={busy||!p.success} onClick={save}>{busy&&<LoaderCircle className="spin"/>}Guardar regras</Button></>}>
  <div className="crm-rules"><div className="em-grid">{n('loyalStays','Estadias para ser leal','Quantas vezes tem de ficar connosco.')}{n('loyalMonths','Deixa de ser leal ao fim de (meses)','Sem voltar durante este tempo, passa a «A reconquistar».')}{n('newMonths','É novo durante (meses)','Contados desde a saída.')}{n('inactiveMonths','Fica inativo ao fim de (meses)','Sem voltar durante este tempo.')}{n('vipPercent','VIP: os melhores (%)','Os clientes com maior valor total. Só a partir de 10 clientes com valor.')}</div>
   <ol>{SEGMENTS.map(s=><li key={s}><i style={{background:SEGMENT_COLOR[s]}}/><div><strong>{SEGMENT_LABEL[s]}</strong><p>{rule[s]}</p></div></li>)}</ol></div></Sheet>;
}
/** Cria no Email marketing uma lista que segue o segmento. Não envia nada. */
function ListDialog({name,filter,onClose,onDone}:{name:string,filter:Filter,onClose:()=>void,onDone:()=>void}){
 const [title,setTitle]=useState(name),[busy,setBusy]=useState(false),[error,setError]=useState(''),n=useCount(filter),[id]=useState(newId);
 async function save(){setBusy(true);setError('');try{await call('/api/messaging/lists',json('POST',{id,version:0,name:title.trim(),filter:{...listFilterSchema.parse({}),crm:filter},contacts:[]}));toast.success('Lista criada. Já a podes usar numa campanha.');onDone()}catch(e){setError(msg(e))}finally{setBusy(false)}}
 return <Sheet className="crm-small" title="Criar lista de email" sub="Fica em Marketing → Email marketing → Listas. Nada é enviado agora." onClose={onClose} footer={<>{error&&<span className="field-error" role="alert">{error}</span>}<Button variant="outline" onClick={onClose}>Cancelar</Button><Button className="primary-btn" disabled={busy||!title.trim()||!n?.reachable} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Mail/>} Criar lista</Button></>}>
  <div className="em-grid"><Field label="Nome da lista" wide><Input value={title} maxLength={100} onChange={e=>setTitle(e.target.value)}/></Field><p className="em-summary"><Users size={18}/><span>{n?<><strong>{plural(n.reachable,'pessoa','pessoas')}</strong> de {n.n.toLocaleString('pt-PT')} neste segmento. Ficam de fora quem não tem email pessoal, quem pediu para não receber e emails repetidos. A lista acompanha o segmento: quem entrar ou sair dele entra ou sai da lista.</>:'A contar…'}</span></p></div></Sheet>;
}
