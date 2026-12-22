"use client";
import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ArrowDown,ArrowUp,CalendarPlus,CircleAlert,Clock,ContactRound,History,IdCard,KeyRound,LayoutTemplate,LoaderCircle,Mail,MessageCircle,Pencil,Plus,RefreshCw,Route,Send,Sparkles,Trash2,Workflow,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Switch} from '@/components/ui/switch';
import {Skeleton} from '@/components/ui/skeleton';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {hrCall as call} from '@/components/careers-jobs';
import {SiteTexts,type SiteTextField} from '@/components/site-texts';
import {CHANNELS,countryName,STATUSES,STATUS_LABEL,type Status} from '@/lib/reservation';
import {describeFilter} from '@/lib/crm';
import {newId} from '@/lib/property';
import {SITE_LANG_LABEL,type SiteText} from '@/lib/site';
import {BUTTONS,BUTTON_LABEL,CHANNEL_LABEL,CONDITIONS,CONDITION_LABEL,delayText,emptyContent,journeyOrder,LIST_WHEN,LIST_WHEN_LABEL,listFilterSchema,MSG_LANGS,needsBooking,newTrigger,parseContacts,SEND_LABEL,TRIGGERS,TRIGGER_INFO,triggerText,VARIABLES,type Branch,type ButtonKind,type Channel,type Condition,type Flow,type FlowInput,type ListInput,type MsgLang,type Person,type SavedList,type SendStatus,type Sent,type Step,type Template,type TemplateInput,type Trigger,type TriggerType,type Upcoming} from '@/lib/messaging';
import {renderMessage,sampleCtx} from '@/lib/messaging-render';

export type Tab='Fluxos'|'Modelos'|'Listas'|'Histórico';
const API='/api/messaging/';
const json=(method:string,body:unknown):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const msg=(e:unknown,f='Não foi possível concluir. Tenta novamente.')=>e instanceof Error&&e.message?e.message:f;
const plural=(n:number,one:string,many:string)=>`${n.toLocaleString('pt-PT')} ${n===1?one:many}`;
const when=(iso:string)=>new Date(iso).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const ICON:Record<TriggerType,typeof Mail>={created:CalendarPlus,status:RefreshCw,time:Clock,checkin_online:IdCard,cleaning_done:Sparkles,room_ready:KeyRound};
const ChannelIcon=({c,size=15}:{c:Channel,size?:number})=>c==='email'?<Mail size={size} aria-label="Email"/>:<MessageCircle size={size} aria-label="WhatsApp"/>;

function useLoad<T>(url:string){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState('');
 const load=useCallback(async()=>{setError('');try{setData(await call<T>(url))}catch(e){setError(msg(e))}},[url]);
 useEffect(()=>{load()},[load]);
 return {data,error,load,setData};
}
const Failed=({error,retry}:{error:string,retry:()=>void})=><div className="error-banner" role="alert">{error}<Button variant="outline" onClick={retry}>Tentar novamente</Button></div>;
const Loading=()=><div className="loading-list"><Skeleton className="h-16"/><Skeleton className="h-40"/></div>;
function Sheet({title,sub,onClose,children,footer}:{title:string,sub:string,onClose:()=>void,children:ReactNode,footer?:ReactNode}){
 return <Dialog open onOpenChange={v=>{if(!v)onClose()}}><DialogContent className="em-dlg" showCloseButton={false} onInteractOutside={e=>e.preventDefault()}>
  <header className="em-dlg-head"><div><DialogTitle>{title}</DialogTitle><DialogDescription>{sub}</DialogDescription></div><button type="button" className="ops-x" aria-label="Fechar" onClick={onClose}><X size={20}/></button></header>
  <div className="em-dlg-body">{children}</div>{footer&&<footer className="em-dlg-foot">{footer}</footer>}</DialogContent></Dialog>;
}
function Confirm({title,text,action,danger,onOk,onClose}:{title:string,text:ReactNode,action:string,danger?:boolean,onOk:()=>void,onClose:()=>void}){
 return <AlertDialog open onOpenChange={v=>{if(!v)onClose()}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription asChild><div>{text}</div></AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className={danger?'ops-danger':undefined} onClick={onOk}>{action}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>;
}
const Field=({label,help,wide,children}:{label:string,help?:string,wide?:boolean,children:ReactNode})=><label className={'em-field'+(wide?' wide':'')}><span>{label}</span>{children}{help&&<small>{help}</small>}</label>;
const Pills=<T extends string>({value,options,label,onChange,disabled}:{value:T,options:readonly (readonly [T,string])[],label:string,onChange:(v:T)=>void,disabled?:boolean})=><div className="em-pills" role="group" aria-label={label}>{options.map(([k,l])=><button key={k} type="button" disabled={disabled} aria-pressed={value===k} onClick={()=>onChange(k)}>{l}</button>)}</div>;

const HEAD:Record<Tab,string>={Fluxos:'Mensagens automáticas ao hóspede, da reserva à avaliação.',Modelos:'Os textos dos emails e das mensagens de WhatsApp, em 4 línguas.',Listas:'Grupos de clientes para enviares campanhas por email.','Histórico':'Tudo o que foi enviado e o que está à espera de alguém.'};
export default function Messaging({tab,onTab}:{tab:Tab,onTab:(t:Tab)=>void}){
 return <><div className="page-heading"><div><div className="eyebrow">EMAIL MARKETING</div><h1>{tab}</h1><p>{HEAD[tab]}</p></div></div>
  {tab==='Fluxos'?<Flows onTab={onTab}/>:tab==='Modelos'?<Templates/>:tab==='Listas'?<Lists/>:<Log/>}</>;
}

/* ================= Fluxos ================= */
type FlowsData={flows:Flow[],templates:Template[],canEdit:boolean};
const bare=({active,activatedAt,sent,...f}:Flow):FlowInput=>f;
function Flows({onTab}:{onTab:(t:Tab)=>void}){
 const {data,error,load}=useLoad<FlowsData>(API+'flows'),[current,setCurrent]=useState(''),[busy,setBusy]=useState(false);
 const [props,setProps]=useState<FlowInput|null>(null),[trigger,setTrigger]=useState<{branch:Branch,isNew:boolean}|null>(null),[step,setStep]=useState<{branchId:string,step:Step,first:boolean,isNew:boolean}|null>(null);
 const [ask,setAsk]=useState<'on'|'delete'|{branch:Branch}|null>(null),[next,setNext]=useState(false),[over,setOver]=useState(false),[tplEdit,setTplEdit]=useState<TemplateInput|null>(null);
 const flow=data?.flows.find(f=>f.id===current)||data?.flows[0]||null,can=!!data?.canEdit&&!busy,tpl=useMemo(()=>new Map((data?.templates||[]).map(t=>[t.id,t])),[data]);
 async function act(run:()=>Promise<unknown>,ok?:string){setBusy(true);try{await run();if(ok)toast.success(ok);await load();return true}catch(e){toast.error(msg(e));await load();return false}finally{setBusy(false)}}
 const save=(f:FlowInput,ok?:string)=>act(()=>call(API+'flows',json('POST',f)),ok);
 const branches=(fn:(b:Branch[])=>Branch[],ok?:string)=>flow?save({...bare(flow),branches:fn(flow.branches)},ok):Promise.resolve(false);
 async function journey(){setBusy(true);try{const r=await call<{id:string}>(API+'flows',json('PUT',{journey:true}));await load();setCurrent(r.id);toast.success('Jornada criada, em pausa. Revê os textos antes de a ativares.')}catch(e){toast.error(msg(e))}finally{setBusy(false)}}
 const add=(type:TriggerType)=>setTrigger({isNew:true,branch:{id:newId(),trigger:newTrigger(type),steps:[]}});
 const newStep=(b:Branch)=>setStep({branchId:b.id,first:!b.steps.length,isNew:true,step:{id:newId(),templateId:'',active:true,delay:b.steps.length?1:0,delayUnit:b.steps.length?'days':'hours',condition:'always'}});
 if(error)return <Failed error={error} retry={load}/>;if(!data)return <Loading/>;
 const start=()=>setProps({id:newId(),version:0,name:'',description:'',propertyIds:[],branches:[]});
 return <div className="em">
  <div className="em-bar"><div className="em-tabs" role="tablist" aria-label="Fluxos">{data.flows.map(f=><button key={f.id} type="button" role="tab" aria-selected={f.id===flow?.id} onClick={()=>setCurrent(f.id)}><i className={f.active?'on':''}/>{f.name}</button>)}</div>
   {data.canEdit&&<div className="em-bar-end">{data.flows.length>0&&!data.flows.some(f=>f.name==='Jornada do hóspede')&&<Button variant="outline" disabled={busy} onClick={journey}><Route/> Criar jornada do hóspede</Button>}{data.flows.length>0&&<Button disabled={busy} onClick={start}><Plus/> Novo fluxo</Button>}</div>}</div>
  {!flow?<div className="panel em-empty"><Workflow/><h2>Começa pela jornada do hóspede</h2><p>Cria de uma vez os 7 momentos da estadia: confirmação, check-in online, dia da chegada, códigos de acesso, «está tudo bem?», véspera da saída e pedido de avaliação. Os textos já vêm em 4 línguas e nada é enviado até ativares o fluxo.</p>{data.canEdit&&<div><Button disabled={busy} onClick={journey}>{busy?<LoaderCircle className="spin"/>:<Route/>} Criar jornada do hóspede</Button><Button variant="outline" disabled={busy} onClick={start}>Começar do zero</Button></div>}</div>
  :<><section className="panel em-flow-head"><div className="em-flow-id"><h2>{flow.name}</h2><p>{flow.active?`Ativo desde ${when(flow.activatedAt!)}.`:'Em pausa: nada deste fluxo é enviado.'}{flow.description&&` ${flow.description}`}{flow.propertyIds.length>0&&` Só em ${plural(flow.propertyIds.length,'alojamento','alojamentos')}.`}</p></div>
    <div className="em-flow-tools"><label className="em-switch"><Switch checked={flow.active} disabled={!can} aria-label="Fluxo ativo" onCheckedChange={v=>v?setAsk('on'):act(()=>call(API+'flows',json('PATCH',{id:flow.id,version:flow.version,active:false})),'Fluxo em pausa.')}/>{flow.active?'Ativo':'Em pausa'}</label>
     <Button variant="outline" onClick={()=>setNext(true)}><Clock/> Próximos envios</Button>
     {data.canEdit&&<><Button variant="ghost" size="icon" aria-label="Editar nome e alojamentos" title="Editar nome e alojamentos" disabled={busy} onClick={()=>setProps(bare(flow))}><Pencil/></Button><Button variant="ghost" size="icon" aria-label="Apagar fluxo" title="Apagar fluxo" disabled={busy} onClick={()=>flow.active?toast.info('Pausa o fluxo antes de o apagar.'):setAsk('delete')}><Trash2/></Button></>}</div></section>
   <div className={'em-work'+(data.canEdit?'':' solo')}>
    {data.canEdit&&<aside className="panel em-palette"><h3>Gatilhos</h3><p>Arrasta para o fluxo ou clica para acrescentar.</p><div>{TRIGGERS.map(t=>{const I=ICON[t];return <button key={t} type="button" draggable disabled={busy} title={TRIGGER_INFO[t].help} onDragStart={e=>{e.dataTransfer.setData('text/x-trigger',t);e.dataTransfer.effectAllowed='copy'}} onClick={()=>add(t)}><I size={17}/>{TRIGGER_INFO[t].label}</button>})}</div></aside>}
    <div className={'em-canvas'+(over?' over':'')} aria-busy={busy} onDragOver={e=>{if(can&&e.dataTransfer.types.includes('text/x-trigger')){e.preventDefault();setOver(true)}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver(false)}} onDrop={e=>{const t=e.dataTransfer.getData('text/x-trigger');setOver(false);if(can&&(TRIGGERS as readonly string[]).includes(t)){e.preventDefault();add(t as TriggerType)}}}>
     {!flow.branches.length&&<p className="em-canvas-empty">Este fluxo está vazio. Acrescenta o primeiro gatilho.</p>}
     {[...flow.branches].sort((a,b)=>journeyOrder(a.trigger)-journeyOrder(b.trigger)).map(b=>{const I=ICON[b.trigger.type];return <section key={b.id} className="em-branch" aria-label={triggerText(b.trigger)}>
      <div className="em-trigger"><button type="button" disabled={!can} onClick={()=>setTrigger({branch:b,isNew:false})}><i><I size={17}/></i><span><small>Quando</small><strong>{triggerText(b.trigger)}</strong></span></button>{data.canEdit&&<button type="button" className="em-x" aria-label={`Apagar gatilho ${triggerText(b.trigger)}`} disabled={busy} onClick={()=>setAsk({branch:b})}><Trash2 size={15}/></button>}</div>
      {b.steps.map((s,i)=>{const t=tpl.get(s.templateId);return <div key={s.id} className="em-link"><article className={'em-step c-'+(t?.channel||'email')+(s.active?'':' off')}>
       <button type="button" className="em-step-main" onClick={()=>can?setStep({branchId:b.id,step:s,first:!i,isNew:false}):undefined}><span className="em-ch"><ChannelIcon c={t?.channel||'email'}/>{CHANNEL_LABEL[t?.channel||'email']}</span><strong>{t?.name.replace(/^Jornada · /,'')||'Modelo apagado'}</strong>{(s.delay>0||i>0)&&<small><Clock size={12}/>{delayText(s,!i)}</small>}{s.condition!=='always'&&<small className="cond">{CONDITION_LABEL[s.condition]}</small>}</button>
       <div className="em-step-foot"><label className="em-switch"><Switch size="sm" checked={s.active} disabled={!can} aria-label={`Mensagem ${t?.name||''} ativa`} onCheckedChange={v=>branches(l=>l.map(x=>x.id===b.id?{...x,steps:x.steps.map(y=>y.id===s.id?{...y,active:v}:y)}:x))}/>{s.active?'Ativa':'Desligada'}</label><span>{plural(flow.sent[s.id]||0,'enviada','enviadas')}</span></div></article></div>})}
      {data.canEdit&&<div className="em-link"><button type="button" className="em-add" disabled={busy} onClick={()=>newStep(b)}><Plus size={15}/> {b.steps.length?'Mensagem seguinte':'Escolher mensagem'}</button></div>}
     </section>})}
    </div></div></>}
  {props&&<FlowDialog value={props} onClose={()=>setProps(null)} onSave={async f=>{if(await save(f,f.version?'Fluxo guardado.':'Fluxo criado.')){setCurrent(f.id);setProps(null)}}}/>}
  {trigger&&flow&&<TriggerDialog value={trigger.branch.trigger} isNew={trigger.isNew} onClose={()=>setTrigger(null)} onSave={async t=>{const b={...trigger.branch,trigger:t};if(await branches(l=>trigger.isNew?[...l,b]:l.map(x=>x.id===b.id?b:x))){setTrigger(null);if(trigger.isNew)newStep(b)}}}/>}
  {step&&flow&&<StepDialog value={step.step} first={step.first} isNew={step.isNew} templates={data.templates} onClose={()=>setStep(null)} onEditTemplate={t=>setTplEdit(t)}
    move={step.isNew?undefined:(d=>branches(l=>l.map(b=>{if(b.id!==step.branchId)return b;const s=[...b.steps],i=s.findIndex(x=>x.id===step.step.id),j=i+d;if(j<0||j>=s.length)return b;[s[i],s[j]]=[s[j],s[i]];return {...b,steps:s}})).then(()=>setStep(null)))}
    onDelete={step.isNew?undefined:async()=>{if(await branches(l=>l.map(b=>b.id===step.branchId?{...b,steps:b.steps.filter(s=>s.id!==step.step.id)}:b),'Mensagem retirada do fluxo.'))setStep(null)}}
    onSave={async s=>{if(await branches(l=>l.map(b=>b.id===step.branchId?{...b,steps:step.isNew?[...b.steps,s]:b.steps.map(x=>x.id===s.id?s:x)}:b)))setStep(null)}}/>}
  {tplEdit&&<TemplateDialog value={tplEdit} used={tpl.get(tplEdit.id)?.used||0} canEdit={data.canEdit} onClose={()=>setTplEdit(null)} onSaved={()=>{setTplEdit(null);load()}}/>}
  {next&&flow&&<NextDialog flow={flow} onClose={()=>setNext(false)} onHistory={()=>onTab('Histórico')}/>}
  {ask==='on'&&flow&&<Confirm title={`Ativar «${flow.name}»?`} action="Ativar" onClose={()=>setAsk(null)} onOk={()=>act(()=>call(API+'flows',json('PATCH',{id:flow.id,version:flow.version,active:true})),'Fluxo ativo.')}
    text={<><p>A partir de agora, os hóspedes {flow.propertyIds.length?`de ${plural(flow.propertyIds.length,'alojamento','alojamentos')} `:'de todos os alojamentos '}recebem estes emails automaticamente. As mensagens de WhatsApp ficam prontas no Histórico para alguém as enviar.</p><p>Só conta o que acontecer daqui para a frente: nada do que já passou é enviado.</p></>}/>}
  {ask==='delete'&&flow&&<Confirm danger title={`Apagar «${flow.name}»?`} text="O fluxo desaparece. Os modelos e o histórico de envios ficam guardados." action="Apagar" onClose={()=>setAsk(null)} onOk={()=>act(()=>call(API+'flows?id='+flow.id,{method:'DELETE'}),'Fluxo apagado.')}/>}
  {ask&&typeof ask==='object'&&<Confirm danger title="Apagar este gatilho?" text={`«${triggerText(ask.branch.trigger)}» e ${plural(ask.branch.steps.length,'a mensagem','as mensagens')} dele saem do fluxo. Os modelos ficam guardados.`} action="Apagar" onClose={()=>setAsk(null)} onOk={()=>branches(l=>l.filter(b=>b.id!==ask.branch.id),'Gatilho apagado.')}/>}
 </div>;
}
type Prop={id:string,name:string};
function PropertyPicker({value,onChange,all}:{value:string[],onChange:(v:string[])=>void,all?:Prop[]}){
 const [list,setList]=useState<Prop[]|null>(all||null),[only,setOnly]=useState(value.length>0),[error,setError]=useState('');
 useEffect(()=>{if(!all)call<{properties:Prop[]}>(API+'lists').then(d=>setList(d.properties)).catch(e=>setError(msg(e)))},[all]);
 return <div className="em-field wide"><span>Alojamentos</span><Pills label="Alojamentos" value={only?'some':'all'} options={[['all','Todos'],['some','Só alguns']]} onChange={v=>{setOnly(v==='some');if(v==='all')onChange([])}}/>
  {only&&(error?<small className="field-error">{error}</small>:!list?<Skeleton className="h-16"/>:<div className="em-checks">{list.map(p=><label key={p.id}><input type="checkbox" checked={value.includes(p.id)} onChange={e=>onChange(e.target.checked?[...value,p.id]:value.filter(x=>x!==p.id))}/>{p.name}</label>)}</div>)}{only&&list&&!value.length&&<small>Escolhe pelo menos um. Sem nenhum, conta para todos.</small>}</div>;
}
function FlowDialog({value,onClose,onSave}:{value:FlowInput,onClose:()=>void,onSave:(f:FlowInput)=>Promise<void>}){
 const [f,setF]=useState(value),[busy,setBusy]=useState(false);
 return <Sheet title={value.version?'Editar fluxo':'Novo fluxo'} sub={value.version?'O nome só se vê no Hub.':'Fica em pausa até o ativares.'} onClose={onClose} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy||!f.name.trim()} onClick={async()=>{setBusy(true);await onSave(f);setBusy(false)}}>{busy&&<LoaderCircle className="spin"/>}Guardar</Button></>}>
  <div className="em-grid"><Field label="Nome" wide><Input autoFocus value={f.name} maxLength={80} placeholder="Ex.: Jornada do hóspede" onChange={e=>setF({...f,name:e.target.value})}/></Field><Field label="Descrição (opcional)" wide><Input value={f.description} maxLength={300} onChange={e=>setF({...f,description:e.target.value})}/></Field><PropertyPicker value={f.propertyIds} onChange={v=>setF(x=>({...x,propertyIds:v}))}/></div></Sheet>;
}
function TriggerDialog({value,isNew,onClose,onSave}:{value:Trigger,isNew:boolean,onClose:()=>void,onSave:(t:Trigger)=>Promise<void>}){
 const [t,setT]=useState(value),[busy,setBusy]=useState(false),set=(p:Partial<Trigger>)=>setT(x=>({...x,...p})),anchor=t.anchor==='arrival'?'check-in':'check-out',same=t.unit==='days'&&(t.when==='same'||!t.amount);
 const nothing=t.type!=='time'&&t.type!=='status';
 return <Sheet title={isNew?'Novo gatilho':'Editar gatilho'} sub={TRIGGER_INFO[t.type].help} onClose={onClose} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={async()=>{setBusy(true);await onSave(t);setBusy(false)}}>{busy&&<LoaderCircle className="spin"/>}{isNew?'Continuar':'Guardar'}</Button></>}>
  <div className="em-grid"><Field label="O que dispara a mensagem" wide><select className="native-select" value={t.type} onChange={e=>set({type:e.target.value as TriggerType})}>{TRIGGERS.map(k=><option key={k} value={k}>{TRIGGER_INFO[k].label}</option>)}</select></Field>
   {t.type==='status'&&<Field label="Quando a reserva passa a" wide><select className="native-select" value={t.status} onChange={e=>set({status:e.target.value as Status})}>{STATUSES.map(s=><option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></Field>}
   {t.type==='time'&&<><div className="em-field"><span>Em relação ao</span><Pills label="Em relação ao" value={t.anchor} options={[['arrival','Check-in'],['departure','Check-out']]} onChange={v=>set({anchor:v})}/></div>
    <div className="em-field"><span>Quando</span><Pills label="Quando" value={same?'same':t.when} options={[['before','Antes'],['same','No dia'],['after','Depois']]} onChange={v=>set(v==='same'?{when:'same',unit:'days',amount:0}:{when:v,amount:t.amount||1})}/></div>
    {!same&&<div className="em-field"><span>Quanto tempo</span><div className="em-inline"><Input type="number" inputMode="numeric" min={1} max={90} aria-label="Quantidade" value={t.amount||''} onChange={e=>set({amount:Math.min(90,Math.max(0,Math.floor(Number(e.target.value)||0)))})}/><select className="native-select" aria-label="Unidade" value={t.unit} onChange={e=>set({unit:e.target.value as 'days'})}><option value="days">dias</option><option value="hours">horas</option></select></div></div>}
    {t.unit==='days'&&<Field label="Hora de envio"><Input type="time" value={t.at} onChange={e=>{if(e.target.value)set({at:e.target.value})}}/></Field>}</>}
   <p className="em-summary"><Clock size={16}/><span><strong>{triggerText(t)}.</strong>{t.type==='time'&&t.unit==='hours'?` Conta a partir da hora de ${anchor} que está na ficha de cada alojamento.`:t.type==='time'?' Hora de Portugal.':nothing?' Não precisa de mais nada.':''}</span></p></div></Sheet>;
}
function StepDialog({value,first,isNew,templates,onClose,onSave,onDelete,onEditTemplate,move}:{value:Step,first:boolean,isNew:boolean,templates:Template[],onClose:()=>void,onSave:(s:Step)=>Promise<void>,onDelete?:()=>void,onEditTemplate:(t:TemplateInput)=>void,move?:(d:-1|1)=>void}){
 const [s,setS]=useState(value),[busy,setBusy]=useState(false),t=templates.find(x=>x.id===s.templateId),set=(p:Partial<Step>)=>setS(x=>({...x,...p}));
 const input=({updatedAt,used,...x}:Template):TemplateInput=>x;
 return <Sheet title={isNew?'Escolher mensagem':'Mensagem do fluxo'} sub="O modelo diz o que se envia e por que canal." onClose={onClose} footer={<>{onDelete&&<Button variant="ghost" className="ops-del" onClick={onDelete}><Trash2/> Retirar</Button>}{move&&<span className="em-move"><Button variant="ghost" size="icon" aria-label="Enviar mais cedo na sequência" title="Subir" onClick={()=>move(-1)}><ArrowUp/></Button><Button variant="ghost" size="icon" aria-label="Enviar mais tarde na sequência" title="Descer" onClick={()=>move(1)}><ArrowDown/></Button></span>}<Button disabled={busy||!t} onClick={async()=>{setBusy(true);await onSave(s);setBusy(false)}}>{busy&&<LoaderCircle className="spin"/>}Guardar</Button></>}>
  <div className="em-grid"><Field label="Modelo" wide><select className="native-select" value={s.templateId} onChange={e=>set({templateId:e.target.value})}><option value="">Escolher modelo</option>{(['email','whatsapp'] as Channel[]).map(c=><optgroup key={c} label={CHANNEL_LABEL[c]}>{templates.filter(x=>x.channel===c).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}</select></Field>
   <div className="em-field wide em-inline"><Button type="button" size="sm" variant="outline" onClick={()=>onEditTemplate({id:newId(),version:0,name:'',channel:'email',content:emptyContent()})}><Plus/> Novo modelo</Button>{t&&<Button type="button" size="sm" variant="outline" onClick={()=>onEditTemplate(input(t))}><Pencil/> Ver e editar o texto</Button>}</div>
   <div className="em-field"><span>{first?'Esperar depois do gatilho':'Esperar depois da mensagem anterior'}</span><div className="em-inline"><Input type="number" inputMode="numeric" min={0} max={90} aria-label="Tempo de espera" value={s.delay} onChange={e=>set({delay:Math.min(90,Math.max(0,Math.floor(Number(e.target.value)||0)))})}/><select className="native-select" aria-label="Unidade" value={s.delayUnit} onChange={e=>set({delayUnit:e.target.value as 'days'})}><option value="hours">horas</option><option value="days">dias</option></select></div><small>{delayText(s,first)}.</small></div>
   <Field label="Condição"><select className="native-select" value={s.condition} onChange={e=>set({condition:e.target.value as Condition})}>{CONDITIONS.map(c=><option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}</select></Field>
   {t?.channel==='whatsapp'&&<p className="em-summary"><MessageCircle size={16}/><span>O WhatsApp não segue sozinho: na altura certa, a mensagem aparece no Histórico, já escrita, para alguém a enviar com um clique.</span></p>}</div></Sheet>;
}
function NextDialog({flow,onClose,onHistory}:{flow:Flow,onClose:()=>void,onHistory:()=>void}){
 const {data,error,load}=useLoad<{upcoming:Upcoming[]}>(API+'upcoming?flow='+flow.id);
 return <Sheet title="Próximos envios" sub={flow.active?'O que este fluxo vai enviar nos próximos 7 dias, com as reservas atuais.':'O fluxo está em pausa. Isto é o que seguiria nos próximos 7 dias se o ativasses agora.'} onClose={onClose} footer={<Button variant="outline" onClick={onHistory}><History/> Ver o que já foi enviado</Button>}>
  {error?<Failed error={error} retry={load}/>:!data?<Loading/>:!data.upcoming.length?<p className="em-none">Não há envios previstos para os próximos 7 dias. As mensagens que dependem de acontecimentos, como uma reserva nova, não aparecem aqui.</p>
  :<ul className="em-next">{data.upcoming.map(u=><li key={u.key}><time>{when(u.at)}</time><span className="em-ch"><ChannelIcon c={u.channel}/></span><div><strong>{u.template.replace(/^Jornada · /,'')}</strong><small>{u.guest} · #{u.reservation} · {u.property}</small></div>{u.problem&&<em><CircleAlert size={14}/>{u.problem}</em>}</li>)}</ul>}</Sheet>;
}

/* ================= Modelos ================= */
function Templates(){
 const {data,error,load}=useLoad<{templates:Template[],canEdit:boolean}>(API+'templates'),[edit,setEdit]=useState<TemplateInput|null>(null),[channel,setChannel]=useState<''|Channel>('');
 if(error)return <Failed error={error} retry={load}/>;if(!data)return <Loading/>;
 const list=data.templates.filter(t=>!channel||t.channel===channel),add=()=>setEdit({id:newId(),version:0,name:'',channel:channel||'email',content:emptyContent()});
 return <div className="em"><div className="em-bar"><Pills label="Canal" value={channel} options={[['','Todos'],['email','Email'],['whatsapp','WhatsApp']]} onChange={setChannel}/>{data.canEdit&&<div className="em-bar-end"><Button onClick={add}><Plus/> Novo modelo</Button></div>}</div>
  {!list.length?<div className="panel em-empty"><LayoutTemplate/><h2>Ainda não há modelos</h2><p>Escreve um modelo ou cria a jornada do hóspede em Fluxos, que já traz 10 modelos prontos.</p></div>
  :<div className="em-cards">{list.map(t=><button key={t.id} type="button" className={'em-card c-'+t.channel} onClick={()=>{const {updatedAt,used,...x}=t;setEdit(x)}}><span className="em-ch"><ChannelIcon c={t.channel}/>{CHANNEL_LABEL[t.channel]}</span><strong>{t.name}</strong><p>{t.content.subject.pt||t.content.body.pt.replace(/\s+/g,' ').slice(0,120)}</p><small>{t.used?`Usado em ${plural(t.used,'mensagem','mensagens')} de fluxos`:'Não está em nenhum fluxo'}<span>{MSG_LANGS.filter(l=>t.content.body[l].trim()).map(l=>l.toUpperCase()).join(' ')}</span></small></button>)}</div>}
  {edit&&<TemplateDialog value={edit} used={data.templates.find(t=>t.id===edit.id)?.used||0} canEdit={data.canEdit} onClose={()=>setEdit(null)} onSaved={()=>{setEdit(null);load()}}/>}</div>;
}
const TEXTS:Record<Channel,readonly SiteTextField[]>={
 email:[{key:'subject',label:'Assunto',rows:1,max:160},{key:'title',label:'Título dentro do email',rows:1,max:160},{key:'body',label:'Texto',rows:11,max:5000,hint:'Uma linha em branco separa parágrafos. "- " no início faz uma lista e **assim** fica a negrito.'}],
 whatsapp:[{key:'body',label:'Texto',rows:8,max:3000,hint:'**assim** fica a negrito.'}]};
function TemplateDialog({value,used,canEdit,onClose,onSaved}:{value:TemplateInput,used:number,canEdit:boolean,onClose:()=>void,onSaved:()=>void}){
 const [t,setT]=useState(value),[busy,setBusy]=useState(''),[error,setError]=useState(''),[lang,setLang]=useState<MsgLang>('pt'),[confirm,setConfirm]=useState(false),[view,setView]=useState<'edit'|'preview'>('edit');
 const area=useRef<HTMLDivElement>(null),c=t.content,dirty=JSON.stringify(t)!==JSON.stringify(value),set=(p:Partial<typeof c>)=>setT(x=>({...x,content:{...x.content,...p}}));
 const shown=useMemo(()=>renderMessage(t.channel,c,lang,sampleCtx(location.origin,needsBooking(c)),{logo:location.origin+'/umbral-logo-white.png'}),[t.channel,c,lang]);
 const fields=c.button==='none'?TEXTS[t.channel]:[...TEXTS[t.channel],{key:'buttonLabel',label:t.channel==='email'?'Texto do botão':'Texto antes do link',rows:1,max:60,hint:c.button==='url'?'Saber mais':BUTTON_LABEL[c.button]}];
 /** Escreve o campo no sítio do cursor (ou no fim do texto) da caixa que estava a ser editada. */
 function insert(key:string){
  const el=area.current?.querySelector<HTMLTextAreaElement>('textarea');if(!el)return;const l=(el.id.split('-').pop()||'pt') as MsgLang,at=el.selectionStart??el.value.length,end=el.selectionEnd??at,v=el.value.slice(0,at)+`{${key}}`+el.value.slice(end);
  set({body:{...c.body,[l]:v}});requestAnimationFrame(()=>{el.focus();el.setSelectionRange(at+key.length+2,at+key.length+2)});
 }
 async function save(){setBusy('save');setError('');try{await call(API+'templates',json('POST',t));toast.success('Modelo guardado.');onSaved()}catch(e){setError(msg(e))}finally{setBusy('')}}
 async function test(){setBusy('test');setError('');try{await call(API+'test',json('POST',{templateId:t.id,lang}));toast.success('Email de teste enviado para ti.')}catch(e){setError(msg(e))}finally{setBusy('')}}
 async function remove(){setBusy('delete');try{await call(API+'templates?id='+t.id,{method:'DELETE'});toast.success('Modelo apagado.');onSaved()}catch(e){setError(msg(e))}finally{setBusy('')}}
 const close=()=>{if(dirty&&!busy&&!window.confirm('Sair sem guardar as alterações deste modelo?'))return;onClose()};
 return <Sheet title={value.version?t.name||'Modelo':'Novo modelo'} sub={used?`Usado em ${plural(used,'mensagem','mensagens')} de fluxos. As alterações valem para os próximos envios.`:'Escreve em português e traduz no fim.'} onClose={close}
  footer={<>{canEdit&&value.version>0&&<Button variant="ghost" className="ops-del" disabled={!!busy} onClick={()=>used?setError('Este modelo está a ser usado num fluxo. Retira-o primeiro do fluxo.'):setConfirm(true)}><Trash2/> Apagar</Button>}{error&&<span className="field-error" role="alert">{error}</span>}{canEdit&&t.channel==='email'&&value.version>0&&<Button variant="outline" disabled={!!busy||dirty} title={dirty?'Guarda primeiro as alterações':undefined} onClick={test}>{busy==='test'?<LoaderCircle className="spin"/>:<Send/>} Enviar teste para mim</Button>}{canEdit&&<Button disabled={!!busy||!dirty} onClick={save}>{busy==='save'&&<LoaderCircle className="spin"/>}Guardar</Button>}</>}>
  <div className="em-view-tabs"><Pills label="Vista" value={view} options={[['edit','Editar'],['preview','Pré-visualizar']]} onChange={setView}/></div>
  <div className={'em-tpl v-'+view}><fieldset disabled={!canEdit||!!busy} className="em-tpl-form" ref={area as never}>
   <div className="em-grid"><Field label="Nome do modelo"><Input value={t.name} maxLength={100} placeholder="Ex.: Confirmação da reserva" onChange={e=>setT({...t,name:e.target.value})}/></Field><div className="em-field"><span>Canal</span><Pills label="Canal" value={t.channel} disabled={used>0} options={[['email','Email'],['whatsapp','WhatsApp']]} onChange={v=>setT({...t,channel:v})}/></div>
    <Field label={t.channel==='email'?'Botão':'Link no fim'}><select className="native-select" value={c.button} onChange={e=>set({button:e.target.value as ButtonKind})}>{BUTTONS.map(b=><option key={b} value={b}>{b==='none'&&t.channel==='whatsapp'?'Sem link':BUTTON_LABEL[b]}</option>)}</select></Field>
    {c.button==='url'?<Field label="Endereço"><Input value={c.buttonUrl} placeholder="https://byumbral.com/…" onChange={e=>set({buttonUrl:e.target.value})}/></Field>:<span/>}
    <div className="em-toggles wide"><label><Switch checked={c.summary} disabled={!canEdit} onCheckedChange={v=>set({summary:v})}/>Quadro com os dados da reserva</label><label><Switch checked={c.codes} disabled={!canEdit} onCheckedChange={v=>set({codes:v})}/>Quadro com os códigos de acesso</label></div></div>
   <SiteTexts fields={fields} values={c as unknown as Record<string,SiteText>} onChange={v=>set(v as unknown as Partial<typeof c>)} canEdit={canEdit} idPrefix={'em-'+t.id.slice(0,8)}/>
   <div className="em-vars"><span>Acrescentar ao texto</span>{VARIABLES.map(v=><button key={v.key} type="button" title={`{${v.key}}`} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(v.key)}>{v.label}</button>)}</div></fieldset>
   <aside className="em-preview"><div className="em-preview-head"><strong>Pré-visualização</strong><Pills label="Língua da pré-visualização" value={lang} options={MSG_LANGS.map(l=>[l,l.toUpperCase()] as const)} onChange={setLang}/></div>
    {t.channel==='email'?<><p className="em-subject"><small>Assunto</small>{shown.subject||'Sem assunto'}</p><iframe title={`Pré-visualização em ${SITE_LANG_LABEL[lang]}`} sandbox="" srcDoc={shown.html}/></>:<div className="em-wa"><p>{shown.text||'Escreve o texto da mensagem.'}</p></div>}<small className="em-sample">Dados inventados. A língua é escolhida pela nacionalidade do hóspede.</small></aside></div>
  {confirm&&<Confirm danger title="Apagar este modelo?" text="Não dá para recuperar. O histórico do que já foi enviado fica guardado." action="Apagar" onClose={()=>setConfirm(false)} onOk={remove}/>}</Sheet>;
}

/* ================= Listas ================= */
type ListsData={lists:SavedList[],templates:Template[],properties:Prop[],canEdit:boolean};
const listText=(l:SavedList,props:Prop[])=>[l.filter.guests&&[l.filter.crm&&'Segue um segmento do CRM',(!l.filter.crm||l.filter.when!=='any')&&LIST_WHEN_LABEL[l.filter.when],l.filter.months&&`saída nos últimos ${plural(l.filter.months,'mês','meses')}`,l.filter.minStays>1&&`${l.filter.minStays} ou mais estadias`,l.filter.propertyIds.length&&(l.filter.propertyIds.length===1?props.find(p=>p.id===l.filter.propertyIds[0])?.name:`${l.filter.propertyIds.length} alojamentos`),l.filter.langs.length&&l.filter.langs.map(x=>x.toUpperCase()).join(', '),l.filter.channels.join(', ')].filter(Boolean).join(' · '),l.contacts.length&&plural(l.contacts.length,'contacto acrescentado','contactos acrescentados')].filter(Boolean).join(' + ');
function Lists(){
 const {data,error,load}=useLoad<ListsData>(API+'lists'),[edit,setEdit]=useState<ListInput|null>(null),[send,setSend]=useState<SavedList|null>(null);
 if(error)return <Failed error={error} retry={load}/>;if(!data)return <Loading/>;
 const add=()=>setEdit({id:newId(),version:0,name:'',filter:listFilterSchema.parse({}),contacts:[]});
 return <div className="em">{data.lists.length>0&&<div className="em-bar"><p className="em-note">As listas atualizam-se sozinhas com os clientes das reservas.</p>{data.canEdit&&<div className="em-bar-end"><Button onClick={add}><Plus/> Nova lista</Button></div>}</div>}
  {!data.lists.length?<div className="panel em-empty"><ContactRound/><h2>Ainda não há listas</h2><p>Junta clientes por estadia, alojamento, língua ou origem da reserva, ou cola uma lista de emails. Depois envias-lhes uma campanha com um dos teus modelos.</p>{data.canEdit&&<div><Button onClick={add}><Plus/> Nova lista</Button></div>}</div>
  :<ul className="panel em-lists">{data.lists.map(l=><li key={l.id}><button type="button" onClick={()=>{const {count,updatedAt,...x}=l;setEdit(x)}}><strong>{l.name}</strong><span>{listText(l,data.properties)}</span></button><b>{plural(l.count,'pessoa','pessoas')}</b>{data.canEdit&&<Button variant="outline" disabled={!l.count} onClick={()=>setSend(l)}><Send/> Enviar campanha</Button>}</li>)}</ul>}
  {edit&&<ListDialog value={edit} properties={data.properties} canEdit={data.canEdit} onClose={()=>setEdit(null)} onSaved={()=>{setEdit(null);load()}}/>}{send&&<CampaignDialog list={send} templates={data.templates} onClose={()=>setSend(null)} onSent={()=>{setSend(null);load()}} onChanged={load}/>}</div>;
}
function ListDialog({value,properties,canEdit,onClose,onSaved}:{value:ListInput,properties:Prop[],canEdit:boolean,onClose:()=>void,onSaved:()=>void}){
 const [l,setL]=useState(value),[text,setText]=useState(()=>value.contacts.map(c=>c.name?`${c.name}, ${c.email}`:c.email).join('\n')),[who,setWho]=useState<{count:number,sample:Person[]}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
 const f=l.filter,set=(p:Partial<typeof f>)=>setL(x=>({...x,filter:{...x.filter,...p}})),parsed=useMemo(()=>parseContacts(text),[text]),key=JSON.stringify([f,parsed.contacts]);
 useEffect(()=>{if(!canEdit)return;let live=true;setWho(null);const t=setTimeout(()=>call<{count:number,sample:Person[]}>(API+'lists/preview',json('POST',{filter:f,contacts:parsed.contacts})).then(d=>{if(live)setWho(d)}).catch(e=>{if(live)setError(msg(e))}),350);return()=>{live=false;clearTimeout(t)}},[key,canEdit]);
 async function save(){setBusy(true);setError('');try{await call(API+'lists',json('POST',{...l,contacts:parsed.contacts}));toast.success('Lista guardada.');onSaved()}catch(e){setError(msg(e))}finally{setBusy(false)}}
 async function remove(){setBusy(true);try{await call(API+'lists?id='+l.id,{method:'DELETE'});toast.success('Lista apagada.');onSaved()}catch(e){setError(msg(e))}finally{setBusy(false)}}
 const flip=<T,>(a:T[],v:T)=>a.includes(v)?a.filter(x=>x!==v):[...a,v];
 return <Sheet title={value.version?l.name||'Lista':'Nova lista'} sub="Ficam sempre de fora quem pediu para não receber e os emails temporários do Booking, Airbnb e Expedia." onClose={onClose} footer={<>{canEdit&&value.version>0&&<Button variant="ghost" className="ops-del" disabled={busy} onClick={()=>setConfirm(true)}><Trash2/> Apagar</Button>}{error&&<span className="field-error" role="alert">{error}</span>}{canEdit&&<Button disabled={busy||!l.name.trim()||parsed.bad.length>0} onClick={save}>{busy&&<LoaderCircle className="spin"/>}Guardar</Button>}</>}>
  <fieldset disabled={!canEdit||busy} className="em-grid"><Field label="Nome" wide><Input value={l.name} maxLength={100} placeholder="Ex.: Clientes do Algarve" onChange={e=>setL({...l,name:e.target.value})}/></Field>
   <div className="em-toggles wide"><label><Switch checked={f.guests} disabled={!canEdit} onCheckedChange={v=>set({guests:v})}/>Incluir clientes das reservas</label></div>
   {f.guests&&f.crm&&<div className="em-summary"><ContactRound size={18}/><span>Segue um segmento do CRM: {describeFilter(f.crm,{property:id=>properties.find(p=>p.id===id)?.name||'Alojamento',country:countryName}).join(' · ')}. Os filtros abaixo só o tornam mais pequeno. {canEdit&&<button type="button" className="rsv-link" onClick={()=>set({crm:null})}>Deixar de seguir</button>}</span></div>}
   {f.guests&&<><Field label="Quais"><select className="native-select" value={f.when} onChange={e=>set({when:e.target.value as typeof f.when})}>{LIST_WHEN.map(w=><option key={w} value={w}>{LIST_WHEN_LABEL[w]}</option>)}</select></Field>
    <Field label="Número de estadias"><select className="native-select" value={f.minStays} onChange={e=>set({minStays:Number(e.target.value)})}><option value={1}>Qualquer</option><option value={2}>2 ou mais</option><option value={3}>3 ou mais</option><option value={5}>5 ou mais</option></select></Field>
    <Field label="Saída"><select className="native-select" value={f.months} onChange={e=>set({months:Number(e.target.value)})}><option value={0}>Em qualquer altura</option><option value={3}>Nos últimos 3 meses</option><option value={6}>Nos últimos 6 meses</option><option value={12}>No último ano</option><option value={24}>Nos últimos 2 anos</option></select></Field>
    <div className="em-field"><span>Língua</span><div className="em-pills multi" role="group" aria-label="Língua">{MSG_LANGS.map(x=><button key={x} type="button" aria-pressed={f.langs.includes(x)} onClick={()=>set({langs:flip(f.langs,x)})}>{x.toUpperCase()}</button>)}</div></div>
    <PropertyPicker all={properties} value={f.propertyIds} onChange={v=>set({propertyIds:v})}/>
    <div className="em-field wide"><span>Origem da reserva</span><div className="em-pills multi" role="group" aria-label="Origem">{CHANNELS.map(x=><button key={x} type="button" aria-pressed={f.channels.includes(x)} onClick={()=>set({channels:flip(f.channels,x)})}>{x}</button>)}</div><small>Sem nada escolhido, conta com todas.</small></div></>}
   <Field label="Outros contactos (opcional)" wide help="Um por linha: «email» ou «Nome, email». Acrescenta só pessoas que aceitaram receber emails da Umbral."><Textarea rows={4} value={text} onChange={e=>setText(e.target.value)} placeholder="Maria Silva, maria@exemplo.pt"/></Field>{parsed.bad.length>0&&<p className="field-error wide">Não reconheci: {parsed.bad.slice(0,3).join('; ')}{parsed.bad.length>3&&` e mais ${parsed.bad.length-3}`}.</p>}</fieldset>
  {canEdit&&<section className="em-who" aria-live="polite"><h3>{who?plural(who.count,'pessoa nesta lista','pessoas nesta lista'):'A contar…'}</h3>{who&&<ul>{who.sample.map(p=><li key={p.email}><strong>{p.name||'Sem nome'}</strong><span>{p.email}</span><em>{p.lang.toUpperCase()}</em></li>)}</ul>}{who&&who.count>who.sample.length&&<p>E mais {who.count-who.sample.length}.</p>}</section>}
  {confirm&&<Confirm danger title="Apagar esta lista?" text="Os clientes continuam nas reservas. Só a lista desaparece." action="Apagar" onClose={()=>setConfirm(false)} onOk={remove}/>}</Sheet>;
}
function CampaignDialog({list,templates,onClose,onSent,onChanged}:{list:SavedList,templates:Template[],onClose:()=>void,onSent:()=>void,onChanged:()=>void}){
 const ok=templates.filter(t=>t.channel==='email'&&!needsBooking(t.content)),[id,setId]=useState(''),[campaign]=useState(newId),[busy,setBusy]=useState(false),[error,setError]=useState(''),[sure,setSure]=useState(false),t=ok.find(x=>x.id===id);
 const shown=useMemo(()=>t&&renderMessage('email',t.content,'pt',sampleCtx(location.origin,false),{logo:location.origin+'/umbral-logo-white.png',unsubscribeUrl:location.origin}),[t]);
 async function go(){setBusy(true);setError('');try{const r=await call<{queued:number}>(API+'lists/send',json('POST',{listId:list.id,templateId:id,campaign,expected:list.count}));toast.success(`${plural(r.queued,'email na fila','emails na fila')}. Seguem nos próximos minutos.`);onSent()}catch(e){setError(msg(e));onChanged()}finally{setBusy(false)}}
 return <Sheet title="Enviar campanha" sub={`Para «${list.name}», ${plural(list.count,'pessoa','pessoas')}.`} onClose={onClose} footer={<>{error&&<span className="field-error" role="alert">{error}</span>}<Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={!t||busy} onClick={()=>setSure(true)}>{busy?<LoaderCircle className="spin"/>:<Send/>} Enviar</Button></>}>
  {!ok.length?<p className="em-none">Ainda não tens nenhum modelo de campanha. Cria em Modelos um email que não use dados da reserva, por exemplo uma promoção com um botão para o site.</p>
  :<div className="em-grid"><Field label="Modelo" wide help="Só aparecem os emails que não usam dados da reserva. Cada pessoa recebe na sua língua, com um link para deixar de receber."><select className="native-select" value={id} onChange={e=>setId(e.target.value)}><option value="">Escolher modelo</option>{ok.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>{shown&&<div className="em-preview wide"><p className="em-subject"><small>Assunto</small>{shown.subject}</p><iframe title="Pré-visualização" sandbox="" srcDoc={shown.html}/></div>}</div>}
  {sure&&t&&<Confirm title={`Enviar a ${plural(list.count,'pessoa','pessoas')}?`} text={`O email «${t.name}» começa a seguir nos próximos minutos e já não dá para o parar.`} action="Enviar" onClose={()=>setSure(false)} onOk={go}/>}</Sheet>;
}

/* ================= Histórico ================= */
type LogData={sends:Sent[],total:number,counts:Partial<Record<SendStatus,number>>,canEdit:boolean};
function Log(){
 const [status,setStatus]=useState<''|SendStatus>(''),[channel,setChannel]=useState<''|Channel>(''),[query,setQuery]=useState(''),[q,setQ]=useState(''),[offset,setOffset]=useState(0),[open,setOpen]=useState<Sent|null>(null),[busy,setBusy]=useState('');
 useEffect(()=>{const t=setTimeout(()=>{setQ(query.trim());setOffset(0)},300);return()=>clearTimeout(t)},[query]);
 const {data,error,load}=useLoad<LogData>(`${API}history?${new URLSearchParams({status,channel,q,offset:String(offset)})}`);
 async function act(s:Sent,action:'whatsapp'|'sent'|'dismiss'|'retry'){
  // Abre já a janela, para o browser não a bloquear enquanto a mensagem é preparada.
  const tab=action==='whatsapp'?window.open('','_blank'):null;setBusy(s.id);
  try{const r=await call<{url?:string}>(API+'history',json('POST',{id:s.id,action}));
   if(action==='whatsapp'&&r.url){if(tab){tab.opener=null;tab.location.href=r.url}else window.location.href=r.url;toast.info('Depois de enviares no WhatsApp, marca aqui a mensagem como enviada.')}
   else{toast.success(action==='sent'?'Marcada como enviada.':action==='dismiss'?'Mensagem dispensada.':'Nova tentativa feita.');setOpen(null);await load()}}
  catch(e){tab?.close();toast.error(msg(e));load()}finally{setBusy('')}
 }
 const actions=(s:Sent)=>!data?.canEdit?null:s.status==='manual'?<><Button size="sm" disabled={!!busy} onClick={()=>act(s,'whatsapp')}><MessageCircle/> Abrir no WhatsApp</Button><Button size="sm" variant="outline" disabled={!!busy} onClick={()=>act(s,'sent')}>Já enviei</Button></>:s.status==='error'||s.status==='skipped'?<Button size="sm" variant="outline" disabled={!!busy} onClick={()=>act(s,'retry')}>{busy===s.id?<LoaderCircle className="spin"/>:<RefreshCw/>} Tentar de novo</Button>:null;
 const counts=data?.counts||{},tabs:[''|SendStatus,string][]=[['','Tudo'],['manual','WhatsApp por enviar'],['sent','Enviadas'],['pending','Na fila'],['error','Com erro'],['skipped','Não enviadas']];
 return <div className="em"><div className="em-bar em-log-bar"><div className="em-pills" role="group" aria-label="Estado">{tabs.map(([k,l])=><button key={k} type="button" aria-pressed={status===k} className={(k==='manual'||k==='error')&&counts[k]?'warn':undefined} onClick={()=>{setStatus(k);setOffset(0)}}>{l}{k&&counts[k]?<b>{counts[k]}</b>:null}</button>)}</div>
   <div className="em-bar-end"><select className="native-select" aria-label="Canal" value={channel} onChange={e=>{setChannel(e.target.value as Channel);setOffset(0)}}><option value="">Email e WhatsApp</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select><Input type="search" placeholder="Hóspede, reserva, alojamento…" aria-label="Pesquisar" value={query} onChange={e=>setQuery(e.target.value)}/><Button variant="ghost" size="icon" aria-label="Atualizar" onClick={load}><RefreshCw/></Button></div></div>
  {error?<Failed error={error} retry={load}/>:!data?<Loading/>:!data.sends.length?<div className="panel em-empty"><History/><h2>{status||channel||q?'Nada com estes filtros':'Ainda não foi enviada nenhuma mensagem'}</h2><p>{status||channel||q?'Experimenta outro estado ou outra pesquisa.':'Quando ativares um fluxo ou enviares uma campanha, cada mensagem aparece aqui.'}</p></div>
  :<><ul className="panel em-log">{data.sends.map(s=><li key={s.id}><button type="button" className="em-log-main" onClick={()=>setOpen(s)}><span className={'em-ch c-'+s.channel}><ChannelIcon c={s.channel} size={17}/></span><span className="em-log-who"><strong>{s.name||s.recipient||'Sem nome'}</strong><small>{s.reservation?`#${s.reservation} · ${s.property}`:s.list?`Lista ${s.list}`:s.recipient}</small></span><span className="em-log-what"><strong>{s.subject||s.template.replace(/^Jornada · /,'')}</strong><small className={s.error?'bad':undefined}>{s.error||s.flow||'Campanha'}</small></span><time>{when(s.at)}</time><em className={'em-st s-'+s.status}>{SEND_LABEL[s.status]}</em></button><div className="em-log-act">{actions(s)}</div></li>)}</ul>
   {data.total>50&&<div className="em-pages"><Button variant="outline" disabled={!offset} onClick={()=>setOffset(o=>Math.max(0,o-50))}>Anteriores</Button><span>{offset+1} a {Math.min(offset+50,data.total)} de {data.total}</span><Button variant="outline" disabled={offset+50>=data.total} onClick={()=>setOffset(o=>o+50)}>Seguintes</Button></div>}</>}
  {open&&<Sheet title={open.subject||open.template} sub={`${CHANNEL_LABEL[open.channel]} · ${SEND_LABEL[open.status]} · ${when(open.at)}`} onClose={()=>setOpen(null)} footer={<>{data?.canEdit&&open.status==='manual'&&<Button size="sm" variant="ghost" disabled={!!busy} onClick={()=>act(open,'dismiss')}>Não enviar</Button>}{actions(open)}</>}>
   <dl className="em-dl">{([['Para',[open.name,open.recipient].filter(Boolean).join(' · ')],['Reserva',open.reservation?`#${open.reservation} · ${open.property}`:''],['Fluxo',open.flow],['Lista',open.list],['Modelo',open.template],['Enviada por',open.sentBy]] as [string,string][]).filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
   {open.error&&<p className="em-summary bad"><CircleAlert size={16}/><span>{open.error}</span></p>}{open.body?<div className="em-body">{open.body}</div>:<p className="em-none">O texto aparece aqui depois de a mensagem ser preparada.</p>}{open.body.includes('••••')&&<small className="em-sample">Os códigos de acesso não ficam guardados no histórico.</small>}</Sheet>}</div>;
}
