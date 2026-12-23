"use client";
import {useEffect,useState} from 'react';
import {CircleAlert,LayoutList,LoaderCircle,MapPin,Plus,Save,Trash2,Users} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {newId} from '@/lib/property';
import {channelLabel,KIND_NAME,type ChannelState,type DeskState} from '@/lib/inbox';
import {call,Confirm,Failed,Field,json,Loading,msg,plural,Sheet} from '@/components/crm-ui';
import {KindIcon} from '@/components/inbox-ui';

const URL_='/api/inbox/desk';
type State=DeskState&{channels:ChannelState[]};
type Team=State['teams'][number];
type At={kind:'all'}|{kind:'team',id:string,poleId:string}|{kind:'pole',id:string};
const live=(s:State)=>s.channels.filter(c=>c.kind!=='chat'&&(c.enabled||c.used));
/** Lista de caixas com pesquisa quando é comprida. */
function Checks({label,items,value,onChange,find}:{label:string,items:{id:string,name:string,note?:string,off?:boolean}[],value:string[],onChange:(v:string[])=>void,find?:boolean}){
 const [q,setQ]=useState(''),[first]=useState(value),plain=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),list=items.filter(i=>plain(i.name+' '+(i.note||'')).includes(plain(q.trim()))).sort((a,b)=>Number(first.includes(b.id))-Number(first.includes(a.id)));
 return <fieldset className="ibx-checks"><legend>{label}<small>{value.length} de {items.length}</small></legend>{find&&<Input aria-label={`Pesquisar em ${label.toLowerCase()}`} placeholder="Pesquisar" value={q} onChange={e=>setQ(e.target.value)}/>}
  <div>{list.map(i=><label key={i.id}><input type="checkbox" disabled={i.off} checked={value.includes(i.id)} onChange={e=>onChange(e.target.checked?[...value,i.id]:value.filter(x=>x!==i.id))}/><span>{i.name}{i.note&&<small>{i.note}</small>}</span></label>)}{!list.length&&<p className="muted">{items.length?'Nada encontrado.':'Ainda não há nenhum.'}</p>}</div></fieldset>;
}
/** Quem atende o quê: polos, equipas, pessoas, alojamentos e canais (só administradores). */
export default function Teams({onClose}:{onClose:()=>void}){
 const [data,setData]=useState<State|null>(null),[error,setError]=useState(''),[at,setAt]=useState<At>({kind:'all'}),[dirty,setDirty]=useState(false),[leave,setLeave]=useState<(()=>void)|null>(null);
 const load=()=>{setError('');call<State>(URL_).then(setData,e=>setError(msg(e)))};useEffect(load,[]);
 /** No telemóvel a lista é uma barra que desliza: o que está aberto fica sempre à vista. */
 useEffect(()=>{document.querySelector('.ibx-setup nav [aria-current]')?.scrollIntoView({block:'nearest',inline:'center'})},[at,data]);
 const go=(run:()=>void)=>dirty?setLeave(()=>run):run(),open=(x:At)=>go(()=>{setDirty(false);setAt(x)}),saved=(s:State,x:At)=>{setData(s);setDirty(false);setAt(x)};
 const groups=data?[...data.poles,...(data.teams.some(t=>!t.poleId)||at.kind==='team'&&!at.poleId?[{id:'',name:'Todo o grupo'}]:[])]:[],on=(k:At['kind'],id='')=>at.kind===k&&(k==='all'||'id' in at&&at.id===id)||undefined;
 return <Sheet title="Equipas" sub="Quem responde a quê, por polo, alojamento e canal" onClose={()=>go(onClose)} className="ibx-channels">{error?<Failed error={error} retry={load}/>:!data?<Loading/>:<div className="ibx-setup">
  <nav aria-label="Polos e equipas"><button type="button" aria-current={on('all')} onClick={()=>open({kind:'all'})}><LayoutList/><span>Visão geral</span></button>
   {groups.map(p=><div key={p.id} className="ibx-pole"><header>{p.id?<button type="button" aria-current={on('pole',p.id)} title="Mudar o nome ou os alojamentos do polo" onClick={()=>open({kind:'pole',id:p.id})}><MapPin/> {p.name}</button>:<strong>{p.name}</strong>}<button type="button" className="ops-x" aria-label={`Nova equipa em ${p.name}`} title="Nova equipa" onClick={()=>open({kind:'team',id:newId(),poleId:p.id})}><Plus size={17}/></button></header>
    {data.teams.filter(t=>t.poleId===p.id).map(t=><button key={t.id} type="button" aria-current={on('team',t.id)} onClick={()=>open({kind:'team',id:t.id,poleId:t.poleId})}><Users/><span>{t.name}<small>{plural(t.memberIds.length,'pessoa','pessoas')} · {plural(t.covers.length,'alojamento','alojamentos')}</small></span></button>)}
    {!data.teams.some(t=>t.poleId===p.id)&&<p className="muted">Sem equipas</p>}</div>)}
   <button type="button" className="ibx-add" onClick={()=>open({kind:'pole',id:newId()})}><Plus/> Novo polo</button></nav>
  <div className="ibx-panel" key={at.kind+('id' in at?at.id:'')} onInput={()=>{if(at.kind!=='all')setDirty(true)}}>{at.kind==='all'?<Overview s={data} onOpen={open}/>:at.kind==='team'?<TeamForm s={data} id={at.id} poleId={at.poleId} onSaved={saved}/>:<PoleForm s={data} id={at.id} onSaved={saved}/>}</div></div>}
  {leave&&<Confirm title="Sair sem guardar?" text="As alterações ainda não foram guardadas." action="Sair sem guardar" onOk={()=>{const run=leave;setLeave(null);setDirty(false);run()}} onClose={()=>setLeave(null)}/>}</Sheet>;
}
function Overview({s,onOpen}:{s:State,onOpen:(a:At)=>void}){
 const channels=live(s),teamsFor=(id:string)=>s.teams.filter(t=>t.covers.includes(id)),chansFor=(id:string,teams:Team[])=>channels.filter(c=>c.propertyId?c.propertyId===id:c.teamIds.some(x=>teams.some(t=>t.id===x)));
 const alone=s.properties.filter(p=>!teamsFor(p.id).length),noPole=s.properties.filter(p=>!p.poleId),empty=s.teams.filter(t=>!t.memberIds.length),loose=channels.filter(c=>!c.teamIds.length&&!(c.propertyId&&teamsFor(c.propertyId).length)),blind=s.people.filter(p=>!p.access&&s.teams.some(t=>t.memberIds.includes(p.id)));
 const names=(x:{name:string}[])=>x.length>4?`${x.slice(0,3).map(i=>i.name).join(', ')} e mais ${x.length-3}`:x.map(i=>i.name).join(', ');
 const gaps=[alone.length&&s.teams.length&&`Sem equipa: ${names(alone)}. As mensagens destes alojamentos ficam à vista de todos.`,noPole.length&&`Sem polo: ${names(noPole)}. Preenche a região na ficha ou junta-os a um polo.`,empty.length&&`${empty.length===1?'Equipa':'Equipas'} sem pessoas: ${names(empty)}. Só a administração e os Editores veem estas conversas.`,loose.length&&`${loose.length===1?'Canal':'Canais'} sem equipa: ${loose.map(channelLabel).join(', ')}.`,blind.length&&`Em equipas mas sem acesso à Comunicação: ${names(blind)}. Abre a equipa e guarda para dar acesso.`].filter(Boolean) as string[];
 return <><h3>Quem atende o quê</h3>{!s.teams.length?<p>Cria a primeira equipa no “+” de cada polo. Escolhes as pessoas, os alojamentos e os canais, e cada pessoa passa a ver só as conversas da sua equipa. Administradores, e Editores que não estejam em nenhuma equipa, continuam a ver tudo.</p>:<p>Cada conversa vai para a equipa do alojamento. Se ainda não se sabe qual é o alojamento, vai para a equipa do número ou da caixa por onde entrou. Administradores, e Editores fora de equipas, veem todas.</p>}
  {gaps.length>0&&<ul className="ibx-gaps">{gaps.map(g=><li key={g}><CircleAlert aria-hidden="true"/><span>{g}</span></li>)}</ul>}
  {[...s.poles,...(noPole.length?[{id:'',name:'Sem polo'}]:[])].map(p=>{const rows=s.properties.filter(x=>x.poleId===p.id);return <section key={p.id} className="ibx-cover"><h4>{p.name}<small>{plural(rows.length,'alojamento','alojamentos')}</small></h4>{rows.length>0&&<table><thead><tr><th scope="col">Alojamento</th><th scope="col">Equipas</th><th scope="col">Canais</th></tr></thead><tbody>{rows.map(x=>{const t=teamsFor(x.id),c=chansFor(x.id,t);return <tr key={x.id}><th scope="row">{x.name}</th><td>{t.length?t.map(k=><button key={k.id} type="button" className="rsv-link" onClick={()=>onOpen({kind:'team',id:k.id,poleId:k.poleId})}>{k.name}</button>):<span className="muted">Sem equipa</span>}</td><td>{c.length?c.map(k=><span key={k.id} className="ibx-chan"><KindIcon k={k.kind}/>{channelLabel(k)}</span>):<span className="muted">—</span>}</td></tr>})}</tbody></table>}</section>})}</>;
}
function TeamForm({s,id,poleId,onSaved}:{s:State,id:string,poleId:string,onSaved:(s:State,a:At)=>void}){
 const old=s.teams.find(t=>t.id===id),[f,setF]=useState(()=>old?{name:old.name,poleId:old.poleId,all:old.all,propertyIds:old.propertyIds,memberIds:old.memberIds,channelIds:s.channels.filter(c=>c.teamIds.includes(id)).map(c=>c.id)}:{name:'',poleId,all:true,propertyIds:[] as string[],memberIds:[] as string[],channelIds:[] as string[]}),[grant,setGrant]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[drop,setDrop]=useState(false);
 const put=(p:Partial<typeof f>)=>{setF(v=>({...v,...p}));setError('')},pole=s.poles.find(p=>p.id===f.poleId),hotels=s.properties.filter(p=>!f.poleId||p.poleId===f.poleId),covers=f.all?hotels.map(h=>h.id):f.propertyIds;
 const locked=s.people.filter(p=>f.memberIds.includes(p.id)&&!p.access),limited=s.people.filter(p=>f.memberIds.includes(p.id)&&p.only&&covers.some(c=>!p.only!.includes(c)));
 async function save(){setBusy(true);setError('');try{const r=await call<State>(URL_,json('PUT',{type:'team',id,...f,propertyIds:f.all?[]:f.propertyIds,grant:grant&&locked.length>0}));toast.success('Equipa guardada. Cada pessoa passa a ver as conversas da equipa.');onSaved(r,{kind:'team',id,poleId:f.poleId})}catch(e){setError(msg(e))}finally{setBusy(false)}}
 async function remove(){setDrop(false);setBusy(true);try{onSaved(await call<State>(`${URL_}?type=team&id=${encodeURIComponent(id)}`,{method:'DELETE'}),{kind:'all'});toast.success('Equipa apagada.')}catch(e){setError(msg(e));setBusy(false)}}
 return <><h3>{old?old.name:'Nova equipa'}</h3><div className="em-grid ibx-three">
   <Field label="Nome da equipa"><Input value={f.name} maxLength={80} placeholder={pole?`Receção ${pole.name}`:'Central de reservas'} onChange={e=>put({name:e.target.value})}/></Field>
   <Field label="Polo"><select className="native-select" value={f.poleId} onChange={e=>put({poleId:e.target.value,propertyIds:[]})}>{s.poles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}<option value="">Todo o grupo</option></select></Field>
   <Field label="Alojamentos"><select className="native-select" value={f.all?'all':'some'} onChange={e=>put({all:e.target.value==='all'})}><option value="all">{pole?`Todos os do polo (${hotels.length}), e os novos`:`Todos os do grupo (${hotels.length}), e os novos`}</option><option value="some">Só alguns</option></select></Field></div>
  <div className={'ibx-picks'+(f.all?'':' three')}>{!f.all&&<Checks label="Alojamentos" find={hotels.length>8} items={hotels.map(h=>({id:h.id,name:h.name,note:h.city}))} value={f.propertyIds} onChange={v=>put({propertyIds:v})}/>}
   <Checks label="Pessoas" find={s.people.length>8} items={s.people.map(p=>({id:p.id,name:p.name,note:p.role==='Administrador'?'Administrador, vê sempre tudo':p.access?undefined:'Ainda sem acesso à Comunicação'}))} value={f.memberIds} onChange={v=>put({memberIds:v})}/>
   <Checks label="Canais" items={live(s).map(c=>({id:c.id,name:channelLabel(c),note:KIND_NAME[c.kind]+(c.enabled?'':' · desligado')}))} value={f.channelIds} onChange={v=>put({channelIds:v})}/></div>
  {locked.length>0&&<label className="ibx-grant"><input type="checkbox" checked={grant} onChange={e=>setGrant(e.target.checked)}/><span>Dar acesso à Comunicação a {locked.map(p=>p.name).join(', ')}<small>Só muda esta área. O resto da conta fica igual.</small></span></label>}
  {limited.length>0&&<p className="ibx-state bad"><CircleAlert/><span>{limited.map(p=>p.name).join(', ')}: a conta está limitada a outros alojamentos e não vai ver todas as conversas desta equipa. Muda-o em Utilizadores e acessos.</span></p>}
  <footer>{error&&<p className="field-error" role="alert">{error}</p>}{old&&<Button variant="ghost" className="ops-del" disabled={busy} onClick={()=>setDrop(true)}><Trash2/> Apagar equipa</Button>}<Button className="primary-btn" disabled={busy||!f.name.trim()} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Save/>} Guardar equipa</Button></footer>
  {drop&&<Confirm title={`Apagar a equipa ${old!.name}?`} text="As conversas não se perdem: passam para as outras equipas do alojamento ou do canal e, se não houver nenhuma, ficam à vista de todos." action="Apagar equipa" danger onOk={remove} onClose={()=>setDrop(false)}/>}</>;
}
function PoleForm({s,id,onSaved}:{s:State,id:string,onSaved:(s:State,a:At)=>void}){
 const old=s.poles.find(p=>p.id===id),here=s.properties.filter(p=>p.poleId===id).map(p=>p.id),[name,setName]=useState(old?.name||''),[ids,setIds]=useState(here),[busy,setBusy]=useState(false),[error,setError]=useState(''),[drop,setDrop]=useState(false),teams=s.teams.filter(t=>t.poleId===id).length;
 async function save(){setBusy(true);setError('');try{onSaved(await call<State>(URL_,json('PUT',{type:'pole',id,name,propertyIds:ids})),{kind:'pole',id});toast.success('Polo guardado.')}catch(e){setError(msg(e))}finally{setBusy(false)}}
 async function remove(){setDrop(false);setBusy(true);try{onSaved(await call<State>(`${URL_}?type=pole&id=${encodeURIComponent(id)}`,{method:'DELETE'}),{kind:'all'});toast.success('Polo apagado.')}catch(e){setError(msg(e));setBusy(false)}}
 return <><h3>{old?`Polo ${old.name}`:'Novo polo'}</h3><p>Os alojamentos entram no polo pela região da ficha. Marca aqui os que quiseres trazer de outro polo; para tirar um, marca-o no polo para onde vai.</p>
  <div className="em-grid"><Field label="Nome do polo"><Input value={name} maxLength={60} onChange={e=>{setName(e.target.value);setError('')}}/></Field></div>
  <div className="ibx-picks one"><Checks label="Alojamentos" find items={s.properties.map(p=>({id:p.id,name:p.name,note:here.includes(p.id)?p.city:[p.city,s.poles.find(x=>x.id===p.poleId)?.name||'Sem polo'].filter(Boolean).join(' · '),off:here.includes(p.id)}))} value={ids} onChange={setIds}/></div>
  <footer>{error&&<p className="field-error" role="alert">{error}</p>}{old&&<Button variant="ghost" className="ops-del" disabled={busy||teams>0} title={teams?'Primeiro muda ou apaga as equipas deste polo':undefined} onClick={()=>setDrop(true)}><Trash2/> Apagar polo</Button>}<Button className="primary-btn" disabled={busy||!name.trim()} onClick={save}>{busy?<LoaderCircle className="spin"/>:<Save/>} Guardar polo</Button></footer>
  {drop&&<Confirm title={`Apagar o polo ${old!.name}?`} text="Os alojamentos continuam no Hub e ficam sem polo até os juntares a outro." action="Apagar polo" danger onOk={remove} onClose={()=>setDrop(false)}/>}</>;
}
