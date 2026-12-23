"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,BellOff,Check,CheckCheck,CircleAlert,Contact,Inbox as InboxIcon,LoaderCircle,Mail,PanelRight,Pencil,Phone,Plug,Plus,RefreshCw,RotateCcw,Search,SendHorizontal,StickyNote,Target,Trash2,Users,X,Zap} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {newId} from '@/lib/property';
import {CHANNEL_NAME,channelLabel,CHANNELS_IN,KIND_NAME,fillReply,replyWindow,STATUS_NAME,VIEW_NAME,VIEWS,viaOf,type Boot,type GuestInfo,type Message,type Reply,type Thread,type ThreadList,type View} from '@/lib/inbox';
import {Avatar,call,Confirm,Failed,fullDay,json,Loading,msg,plural,useLoad} from '@/components/crm-ui';
import {ClientSheet} from '@/components/crm-client';
import {Body,ChannelBadge,ChannelIcon,clock,dayName,FileItem,when} from '@/components/inbox-ui';
import Channels from '@/components/inbox-channels';
import Teams from '@/components/inbox-teams';

const API='/api/inbox/',STEP=40;
type Detail={thread:Thread,messages:Message[],guest:GuestInfo|null};
const nameOf=(t:Thread)=>t.name||t.handle||t.email||t.phone||'Sem nome';
const teamName=(b:Boot,ids:string[])=>ids.map(id=>b.teams.find(t=>t.id===id)?.name).filter(Boolean).join(', ');
/** Repete enquanto a página está à vista; ao voltar ao separador, atualiza logo. */
function useEvery(ms:number,run:()=>void){
 const ref=useRef(run);useEffect(()=>{ref.current=run});
 useEffect(()=>{const go=()=>{if(document.visibilityState==='visible')ref.current()},t=setInterval(go,ms);document.addEventListener('visibilitychange',go);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',go)}},[ms]);
}
/** Reservas → Comunicação: todas as mensagens dos clientes numa só caixa de entrada. */
export default function Inbox({onRead}:{onRead:()=>void}){
 const {data:boot,error:bootError,load:reboot}=useLoad<Boot>('/api/inbox');
 const [view,setView]=useState<View>('open'),[channel,setChannel]=useState(''),[team,setTeam]=useState(''),[teams,setTeams]=useState(false),[query,setQuery]=useState(''),[find,setFind]=useState(''),[limit,setLimit]=useState(STEP);
 const [list,setList]=useState<ThreadList|null>(null),[error,setError]=useState(''),[open,setOpen]=useState(''),[channels,setChannels]=useState(false),[syncing,setSyncing]=useState(false),turn=useRef(0);
 useEffect(()=>{const t=setTimeout(()=>{setFind(query.trim());setLimit(STEP)},300);return()=>clearTimeout(t)},[query]);
 const load=useCallback(async(quiet=false)=>{const mine=++turn.current;try{const d=await call<ThreadList>(API+'list',json('POST',{view,...(channel.startsWith('id:')?{account:channel.slice(3)}:{channel}),team,query:find,limit}));if(mine===turn.current){setList(d);setError('')}}catch(e){if(mine===turn.current&&!quiet)setError(msg(e))}},[view,channel,team,find,limit]);
 useEffect(()=>{load()},[load]);useEvery(10000,()=>load(true));
 const sync=useCallback(async(force:boolean)=>{setSyncing(true);try{for(let i=0;i<8;i++){const r=await call<{more:boolean}>(API+'sync',json('POST',{force:force||i>0}));await load(true);if(!r.more)break;await new Promise(f=>setTimeout(f,5200))}}catch(e){if(force)toast.error(msg(e))}finally{setSyncing(false)}},[load]);
 const started=useRef(false);useEffect(()=>{if(!started.current){started.current=true;sync(false)}},[sync]);
 if(!boot)return bootError?<Failed error={bootError} retry={reboot}/>:<Loading/>;
 const broken=boot.channels.filter(c=>c.error),off=(['whatsapp','email','meta'] as const).filter(k=>!boot.channels.some(c=>c.kind===k&&c.enabled)),mine=boot.teams.filter(t=>t.mine),pick=(v:View)=>{setView(v);setLimit(STEP);setQuery('');setFind('')};
 return <div className="ibx-page">
  <div className="page-heading"><div><div className="eyebrow">RESERVAS</div><h1>Comunicação</h1><p>As mensagens dos clientes de todos os canais, num só sítio.</p></div>
   <div className="heading-actions crm-actions ibx-top"><Button variant="outline" disabled={syncing} onClick={()=>sync(true)}><RefreshCw className={syncing?'spin':''}/> Atualizar</Button>{boot.isAdmin&&<Button variant="outline" onClick={()=>setChannels(true)}><Plug/> Canais</Button>}{boot.isAdmin&&<Button variant="outline" onClick={()=>setTeams(true)}><Users/> Equipas</Button>}</div></div>
  {broken.map(c=><div key={c.id} className="ibx-alert bad" role="alert"><CircleAlert aria-hidden="true"/><span><b>{KIND_NAME[c.kind]}{channelLabel(c)!==KIND_NAME[c.kind]&&` · ${channelLabel(c)}`}:</b> {c.error} As mensagens novas deste canal podem não estar a entrar.</span></div>)}
  {off.length>0&&boot.isAdmin&&<div className="ibx-alert"><Plug aria-hidden="true"/><span>Por ligar: {off.map(k=>KIND_NAME[k]).join(', ')}.</span><button type="button" className="rsv-link" onClick={()=>setChannels(true)}>Ligar canais</button></div>}
  <section className={'panel ibx'+(open?' reading':'')}>
   <div className="ibx-bar"><div className="ibx-views" role="group" aria-label="Pasta">{VIEWS.map(v=><button key={v} type="button" aria-pressed={!find&&view===v} onClick={()=>pick(v)}>{VIEW_NAME[v]}{!!list?.counts[v]&&v!=='done'&&<b>{list.counts[v]}</b>}</button>)}</div><div className="ibx-filters">{(boot.wide||mine.length>1)&&<select className="native-select" aria-label="Equipa" value={team} onChange={e=>{setTeam(e.target.value);setLimit(STEP)}}><option value="">{mine.length?'As minhas equipas':'Todas as equipas'}</option>{[...boot.poles,{id:'',name:'Todo o grupo'}].map(p=>{const list=(mine.length?mine:boot.teams).filter(t=>t.poleId===p.id);return list.length>0&&<optgroup key={p.id} label={p.name}>{p.id&&list.length>1&&<option value={'polo:'+p.id}>Polo {p.name}</option>}{list.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>})}<option value="none">Sem equipa</option></select>}
    <select className="native-select" aria-label="Canal" value={channel} onChange={e=>{setChannel(e.target.value);setLimit(STEP)}}><option value="">Todos os canais</option>{CHANNELS_IN.map(c=>{const own=boot.channels.filter(x=>x.kind===(c==='instagram'||c==='facebook'?'meta':c)&&x.kind!=='chat');return own.length>1?<optgroup key={c} label={CHANNEL_NAME[c]}><option value={c}>{CHANNEL_NAME[c]}: todos</option>{c!=='facebook'&&own.map(x=><option key={x.id} value={'id:'+x.id}>{channelLabel(x)}</option>)}</optgroup>:<option key={c} value={c}>{CHANNEL_NAME[c]}</option>})}</select></div></div>
   <aside className="ibx-side">
    <div className="ibx-find"><div className="bar-search"><Search size={15}/><Input aria-label="Pesquisar conversas" placeholder="Nome, contacto ou texto" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" aria-label="Limpar pesquisa" onClick={()=>setQuery('')}><X size={15}/></button>}</div></div>
    {find&&<p className="ibx-hint">Resultados em todas as pastas</p>}
    {error?<Failed error={error} retry={()=>load()}/>:!list?<Loading/>:!list.threads.length?<div className="ibx-none"><InboxIcon aria-hidden="true"/><strong>{find?'Nada encontrado':view==='open'?'Está tudo respondido':'Sem conversas aqui'}</strong><p>{find?'Experimenta outro nome, email, telefone ou palavra.':view==='open'?'As mensagens novas aparecem aqui sozinhas.':view==='mine'?'As conversas que responderes, ou que te atribuírem, ficam aqui.':view==='auto'?'Newsletters e avisos automáticos que chegam ao email ficam aqui, fora do caminho.':'Muda de pasta para veres as outras conversas.'}</p></div>
    :<ul className="ibx-list">{list.threads.map(t=>{const via=viaOf(t.email);return <li key={t.id}><button type="button" className={t.unread?'new':''} aria-current={open===t.id||undefined} onClick={()=>setOpen(t.id)}>
      <span className="ibx-face"><Avatar name={nameOf(t)}/><ChannelBadge c={t.channel}/></span>
      <span className="ibx-item"><span><strong>{nameOf(t)}</strong><time dateTime={t.lastAt}>{when(t.lastAt)}</time></span>{t.subject&&<em>{t.subject}</em>}<span className="ibx-prev">{t.lastDir==='out'&&'Nós: '}{t.preview}</span>
       {(t.property||t.assignee||via||find||boot.wide||mine.length>1)&&<span className="ibx-tags">{find&&<i>{t.auto?VIEW_NAME.auto:STATUS_NAME[t.status]}</i>}{via&&<i>{via}</i>}{t.property&&<i>{t.property}</i>}{(boot.wide||mine.length>1)&&!t.property&&<i>{teamName(boot,t.teams)||'Sem equipa'}</i>}{t.assignee&&<i>{t.assignee===boot.me?'Contigo':t.assigneeName.split(' ')[0]}</i>}</span>}</span>
      {t.unread>0&&<b className="ibx-dot" aria-label={plural(t.unread,'mensagem por ler','mensagens por ler')}>{t.unread>99?'99+':t.unread}</b>}</button></li>})}
      {list.more&&<li className="ibx-more"><Button variant="outline" onClick={()=>setLimit(l=>Math.min(200,l+STEP))} disabled={limit>=200}>{limit>=200?'Usa a pesquisa para veres mais antigas':'Ver mais'}</Button></li>}</ul>}
   </aside>
   {open?<Conversation key={open} id={open} boot={boot} onBack={()=>setOpen('')} onChanged={()=>{load(true);onRead()}} onReplies={reboot}/>:<div className="ibx-pick"><InboxIcon aria-hidden="true"/><p>Escolhe uma conversa para a leres e responderes.</p></div>}
  </section>
  {teams&&<Teams onClose={()=>{setTeams(false);reboot();load(true);onRead()}}/>}
  {channels&&<Channels onClose={()=>{setChannels(false);reboot();sync(false)}}/>}
 </div>;
}

/** Rascunhos por conversa: mudar de conversa a meio não perde o que se estava a escrever. */
const drafts=new Map<string,{text:string,note:boolean}>();
function Conversation({id,boot,onBack,onChanged,onReplies}:{id:string,boot:Boot,onBack:()=>void,onChanged:()=>void,onReplies:()=>void}){
 const [data,setData]=useState<Detail|null>(null),[error,setError]=useState(''),[text,setText]=useState(drafts.get(id)?.text||''),[note,setNote]=useState(drafts.get(id)?.note||false),[busy,setBusy]=useState(''),[info,setInfo]=useState(false),[client,setClient]=useState(''),[quick,setQuick]=useState(false);
 const end=useRef<HTMLDivElement>(null),box=useRef<HTMLTextAreaElement>(null),last=useRef(''),pending=useRef({text:'',id:''}),turn=useRef(0);
 useEffect(()=>{if(text)drafts.set(id,{text,note});else drafts.delete(id)},[id,text,note]);
 const load=useCallback(async(quiet=false)=>{const mine=++turn.current;try{const d=await call<Detail>(API+'thread?id='+encodeURIComponent(id));if(mine!==turn.current)return;setData(d);setError('');
  // Só quem pode responder marca como lida: uma consulta não esconde a mensagem à equipa.
  if(d.thread.unread&&boot.canEdit&&document.visibilityState==='visible'){await call(API+'thread',json('PATCH',{id,unread:false}));onChanged()}}catch(e){if(mine===turn.current&&!quiet)setError(msg(e))}},[id,boot.canEdit,onChanged]);
 const loadRef=useRef(load);useEffect(()=>{loadRef.current=load});
 useEffect(()=>{loadRef.current()},[]);useEvery(8000,()=>load(true));
 const newest=data?.messages[data.messages.length-1]?.id||'';
 useEffect(()=>{if(newest&&newest!==last.current){last.current=newest;end.current?.scrollIntoView({block:'end'})}},[newest]);
 const days=useMemo(()=>{const out:{day:string,list:Message[]}[]=[];for(const m of data?.messages||[]){const d=dayName(m.at);if(out[out.length-1]?.day===d)out[out.length-1].list.push(m);else out.push({day:d,list:[m]})}return out},[data]);
 if(!data)return <div className="ibx-talk">{error?<Failed error={error} retry={()=>load()}/>:<Loading/>}</div>;
 const t=data.thread,via=viaOf(t.email),win=replyWindow(t),mail=t.channel==='email'||t.channel==='form',canWrite=boot.canEdit&&(note||win.open),account=boot.channels.find(c=>c.id===t.channelId),ours=boot.team.filter(m=>t.teams.some(x=>boot.teams.find(y=>y.id===x)?.emails.includes(m.email))),others=boot.team.filter(m=>!ours.includes(m));
 async function patch(p:object,done?:string){setBusy('patch');try{const r=await call<{visible:boolean}>(API+'thread',json('PATCH',{id,...p}));onChanged();if(!r.visible){toast.success('Conversa passada para outra equipa.');onBack();return}await load(true);if(done)toast.success(done)}catch(e){toast.error(msg(e))}finally{setBusy('')}}
 async function send(body=text,again=''){
  if(!body.trim()||busy)return;setBusy('send');
  // O mesmo texto leva sempre o mesmo identificador: se a rede falhar a meio, repetir não envia duas vezes.
  if(!again&&pending.current.text!==body)pending.current={text:body,id:newId()};
  try{await call(API+'thread',json('POST',{id:again||pending.current.id,threadId:id,body,note:again?false:note}));if(!again){pending.current={text:'',id:''};setText('');setNote(false)}}
  catch(e){toast.error(msg(e))}
  finally{await load(true);onChanged();setBusy('');box.current?.focus()}
 }
 async function lead(){setBusy('lead');try{await call(API+'thread',json('PUT',{lead:id}));await load(true);toast.success('Lead criado no CRM, com o contacto e a primeira mensagem.')}catch(e){toast.error(msg(e))}finally{setBusy('')}}
 const insert=(r:Reply)=>{const me=boot.team.find(x=>x.email===boot.me)?.name||'';setText(v=>(v.trim()?v.trimEnd()+'\n\n':'')+fillReply(r.body,t.name,me,t.property));setQuick(false);setTimeout(()=>box.current?.focus())};
 return <div className="ibx-talk">
  <header className="ibx-head"><button type="button" className="ops-x ibx-back" aria-label="Voltar à lista" onClick={onBack}><ArrowLeft size={20}/></button>
   <div><h2>{nameOf(t)}</h2><p><ChannelIcon c={t.channel}/>{CHANNEL_NAME[t.channel]}{account&&account.kind!=='chat'&&channelLabel(account)!==KIND_NAME[account.kind]&&` ${channelLabel(account)}`}{via&&` · ${via}`}{t.subject&&<> · <span>{t.subject}</span></>}</p></div>
   {boot.canEdit&&(t.status==='done'?<Button variant="outline" disabled={!!busy} onClick={()=>patch({status:'open'})}><RotateCcw/> <span>Reabrir</span></Button>:<Button variant="outline" disabled={!!busy} onClick={()=>patch({status:'done'},'Conversa resolvida. Se o cliente voltar a escrever, reabre sozinha.')}><Check/> <span>Resolver</span></Button>)}
   <button type="button" className="ops-x ibx-info" aria-label="Dados do cliente" aria-expanded={info} onClick={()=>setInfo(v=>!v)}><PanelRight size={20}/></button></header>
  <div className="ibx-body"><div className="ibx-main">
   <div className="ibx-msgs" role="log" aria-label="Mensagens" tabIndex={0}>{days.map(d=><section key={d.day+d.list[0].id}><h3>{d.day}</h3>{d.list.map(m=><article key={m.id} className={'ibx-m '+m.dir+(m.status==='failed'?' failed':'')}>
     {m.dir==='note'&&<strong><StickyNote aria-hidden="true"/> Nota interna · {m.author}</strong>}
     {m.body&&<div className="ibx-text"><Body text={m.body}/></div>}
     {m.attachments.length>0&&<div className="ibx-files">{m.attachments.map(f=><FileItem key={f.index} {...f} inline={t.channel!=='email'} url={`${API}file?id=${encodeURIComponent(m.id)}&n=${f.index}`}/>)}</div>}
     <footer>{m.dir==='out'&&m.author&&<span>{m.author}</span>}<time dateTime={m.at}>{clock(m.at)}</time>{m.dir==='out'&&(m.status==='sending'?<LoaderCircle className="spin" aria-label="A enviar"/>:m.status==='failed'?null:m.status==='read'?<CheckCheck className="read" aria-label="Lida"/>:m.status==='delivered'?<CheckCheck aria-label="Entregue"/>:<Check aria-label="Enviada"/>)}</footer>
     {m.status==='failed'&&<p className="ibx-fail" role="alert"><CircleAlert aria-hidden="true"/><span>Não foi enviada. {m.error}</span>{boot.canEdit&&<button type="button" className="rsv-link" disabled={!!busy} onClick={()=>send(m.body,m.id)}>Tentar outra vez</button>}</p>}</article>)}</section>)}<div ref={end}/></div>
   {boot.canEdit?<div className={'ibx-write'+(note?' note':'')}>
    {quick&&<QuickReplies replies={boot.replies} onPick={insert} onChanged={onReplies} onClose={()=>setQuick(false)}/>}
    <div className="ibx-tools"><div className="em-pills" role="group" aria-label="Tipo de mensagem"><button type="button" aria-pressed={!note} onClick={()=>setNote(false)}>Responder</button><button type="button" aria-pressed={note} onClick={()=>setNote(true)}>Nota interna</button></div>
     <button type="button" className="ibx-quick" aria-expanded={quick} onClick={()=>setQuick(v=>!v)}><Zap size={15}/> Respostas rápidas</button></div>
    {!note&&!win.open?<p className="ibx-closed"><CircleAlert aria-hidden="true"/> {t.channel==='whatsapp'?!t.lastInAt?'Esta conversa ainda só existe no telemóvel. Quando o cliente voltar a escrever, passas a poder responder aqui.':'Passaram mais de 24 horas desde a última mensagem do cliente e o WhatsApp já não aceita respostas aqui. '+(account?.config.via==='360dialog'?'Podes responder no telemóvel, ou esperar que volte a escrever.':'Quando voltar a escrever, a conversa reabre.'):'Passaram mais de 7 dias desde a última mensagem do cliente e a Meta já não aceita respostas. Quando voltar a escrever, a conversa reabre.'}</p>
    :<div className="ibx-box"><Textarea ref={box} aria-label={note?'Nota interna':'Mensagem'} rows={mail?4:2} value={text} placeholder={note?'Só a equipa vê esta nota.':mail?`Responder a ${t.email}`:`Responder no ${CHANNEL_NAME[t.channel]}`} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();send()}}}/>
     <Button className="primary-btn" disabled={!canWrite||!text.trim()||!!busy} title="⌘ ou Ctrl + Enter" onClick={()=>send()}>{busy==='send'?<LoaderCircle className="spin"/>:note?<StickyNote/>:<SendHorizontal/>} {note?'Guardar nota':'Enviar'}</Button></div>}
    {!note&&win.open&&win.until&&win.until-Date.now()<6*36e5&&<small className="ibx-until">Podes responder até às {clock(new Date(win.until).toISOString())} ({dayName(new Date(win.until).toISOString()).toLowerCase()}).</small>}
   </div>:<p className="ibx-closed">Tens acesso só de consulta: podes ler, mas não responder.</p>}</div>
   <aside className={'ibx-card'+(info?' show':'')} aria-label="Dados do cliente">
    <button type="button" className="ops-x ibx-info" aria-label="Fechar dados do cliente" onClick={()=>setInfo(false)}><X size={20}/></button>
    <section><h3>Contacto</h3>{t.email&&<p><Mail aria-hidden="true"/><span>{t.email}</span></p>}{t.phone&&<p><Phone aria-hidden="true"/><a href={'tel:'+t.phone.replace(/[^\d+]/g,'')}>{t.phone}</a></p>}{t.handle&&<p><ChannelIcon c={t.channel}/><span>{t.handle}</span></p>}{!t.email&&!t.phone&&!t.handle&&<p className="muted">O canal não partilha o contacto.</p>}</section>
    <section><h3>Cliente</h3>{data.guest?<><strong>{data.guest.name}</strong><p>{data.guest.stays?plural(data.guest.stays,'reserva','reservas'):'Ainda sem reservas'}</p>{data.guest.next&&<div className="ibx-stay"><small>Próxima ou atual · nº {data.guest.next.number}</small>{data.guest.next.property}<span>{fullDay(data.guest.next.arrival)} a {fullDay(data.guest.next.departure)}</span></div>}{data.guest.last&&<div className="ibx-stay"><small>Última estadia</small>{data.guest.last.property}<span>até {fullDay(data.guest.last.departure)}</span></div>}{boot.canLead&&<button type="button" className="rsv-link" onClick={()=>setClient(data.guest!.id)}><Contact size={15}/> Abrir ficha</button>}</>:<p className="muted">Não há nenhum cliente com este contacto.</p>}
     {boot.canLead&&(t.leadId?<p className="ibx-ok"><Check aria-hidden="true"/> Já está nos leads do CRM</p>:boot.canEdit&&<Button variant="outline" disabled={!!busy} onClick={lead}>{busy==='lead'?<LoaderCircle className="spin"/>:<Target/>} Criar lead</Button>)}</section>
    <section><h3>Conversa</h3>{boot.teams.length>0&&<label>Equipa<select className="native-select" value={t.teamId} disabled={!boot.canEdit||!!busy} onChange={e=>patch({teamId:e.target.value},'Equipa atualizada.')}><option value="">{t.teamId?'Automática':teamName(boot,t.teams)||'Sem equipa, à vista de todos'}</option>{[...boot.poles,{id:'',name:'Todo o grupo'}].map(p=>{const list=boot.teams.filter(x=>x.poleId===p.id);return list.length>0&&<optgroup key={p.id} label={t.teamId?p.name:`Passar para · ${p.name}`}>{list.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>})}</select></label>}<label>Responsável<select className="native-select" value={t.assignee} disabled={!boot.canEdit||!!busy} onChange={e=>patch({assignee:e.target.value})}><option value="">Ninguém</option>{t.assignee&&!boot.team.some(m=>m.email===t.assignee)&&<option value={t.assignee}>{t.assigneeName}</option>}{([[teamName(boot,t.teams),ours],[ours.length?'Outras pessoas':'',others]] as const).map(([label,list])=>{const o=list.map(m=><option key={m.email} value={m.email}>{m.name}{m.email===boot.me?' (eu)':''}</option>);return !list.length?null:label?<optgroup key={label} label={label}>{o}</optgroup>:o})}</select></label>
     <label>Alojamento<select className="native-select" value={t.propertyId} disabled={!boot.canEdit||!!busy} onChange={e=>patch({propertyId:e.target.value})}><option value="">Por definir</option>{t.propertyId&&!boot.properties.some(p=>p.id===t.propertyId)&&<option value={t.propertyId}>{t.property}</option>}{[...boot.poles,{id:'',name:'Sem polo'}].map(p=>{const list=boot.properties.filter(x=>x.poleId===p.id);return list.length>0&&<optgroup key={p.id} label={p.name}>{list.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>})}</select></label>
     {boot.canEdit&&<div className="ibx-links">{t.status==='open'&&<button type="button" className="rsv-link" disabled={!!busy} onClick={()=>patch({status:'waiting'})}>Passar para “A aguardar”</button>}<button type="button" className="rsv-link" disabled={!!busy} onClick={async()=>{await patch({unread:true});onBack()}}>Marcar como não lida</button>{t.channel==='email'&&<button type="button" className="rsv-link" disabled={!!busy} onClick={()=>patch({auto:!t.auto},t.auto?'Passou para as conversas de clientes.':'Passou para os automáticos.')}><BellOff size={14}/> {t.auto?'É de um cliente':'Não é de um cliente'}</button>}</div>}</section>
   </aside></div>
  {client&&<ClientSheet key={client} id={client} tags={[]} onOpen={setClient} onClose={()=>setClient('')} onChanged={()=>load(true)}/>}
 </div>;
}

function QuickReplies({replies,onPick,onChanged,onClose}:{replies:Reply[],onPick:(r:Reply)=>void,onChanged:()=>void,onClose:()=>void}){
 const [edit,setEdit]=useState<Reply|null>(null),[list,setList]=useState(replies),[busy,setBusy]=useState(false),[drop,setDrop]=useState<Reply|null>(null);
 async function run(init:RequestInit,url=API+'replies'){setBusy(true);try{setList((await call<{replies:Reply[]}>(url,init)).replies);setEdit(null);onChanged()}catch(e){toast.error(msg(e))}finally{setBusy(false)}}
 return <div className="ibx-replies"><header><strong>{edit?(list.some(r=>r.id===edit.id)?'Editar resposta':'Nova resposta'):'Respostas rápidas'}</strong>{!edit&&<button type="button" className="rsv-link" onClick={()=>setEdit({id:newId(),title:'',body:''})}><Plus size={15}/> Nova</button>}<button type="button" className="ops-x" aria-label="Fechar" onClick={edit?()=>setEdit(null):onClose}><X size={18}/></button></header>
  {edit?<div className="ibx-reply-form"><Input aria-label="Nome da resposta" placeholder="Nome, por exemplo “Horário de check-in”" maxLength={80} value={edit.title} onChange={e=>setEdit({...edit,title:e.target.value})}/><Textarea aria-label="Texto da resposta" rows={5} maxLength={4000} placeholder={'Olá {nome}, …'} value={edit.body} onChange={e=>setEdit({...edit,body:e.target.value})}/><footer><small>{'{nome}'} é o primeiro nome do cliente, {'{eu}'} é o teu e {'{alojamento}'} é o alojamento da conversa.</small><Button className="primary-btn" disabled={busy||!edit.title.trim()||!edit.body.trim()} onClick={()=>run(json('POST',edit))}>Guardar</Button></footer></div>
  :!list.length?<p className="muted">Guarda aqui as respostas que a equipa mais repete: horários, estacionamento, animais, como chegar.</p>
  :<ul>{list.map(r=><li key={r.id}><button type="button" onClick={()=>onPick(r)}><strong>{r.title}</strong><span>{r.body}</span></button><button type="button" className="ops-x" aria-label={`Editar ${r.title}`} onClick={()=>setEdit(r)}><Pencil size={15}/></button><button type="button" className="ops-x" aria-label={`Apagar ${r.title}`} onClick={()=>setDrop(r)}><Trash2 size={15}/></button></li>)}</ul>}
  {drop&&<Confirm title="Apagar esta resposta rápida?" text={`“${drop.title}” deixa de estar disponível para toda a equipa.`} action="Apagar" danger onOk={()=>{run({method:'DELETE'},`${API}replies?id=${encodeURIComponent(drop.id)}`);setDrop(null)}} onClose={()=>setDrop(null)}/>}</div>;
}
