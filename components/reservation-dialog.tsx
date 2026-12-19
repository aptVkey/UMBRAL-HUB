"use client";
import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react';
import {BedDouble,CalendarDays,Check,LoaderCircle,Minus,Pencil,Plus,Search,StickyNote,TriangleAlert,User,UserPlus} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {NativeSelect,NativeSelectOptGroup,NativeSelectOption} from '@/components/ui/native-select';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {euro,parseEuroToCents} from '@/lib/collab';
import {newId} from '@/lib/property';
import type {OccupancyProperty} from '@/lib/occupancy';
import {addDays,CHANNELS,COMMON_COUNTRIES,countries,countryName,guestName,isDay,longDay,nightsBetween,reservationSchema,shortDay,type FoundGuest,type Guest,type Reservation,type SlimReservation} from '@/lib/reservation';

const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
const people=(a:number,c:number)=>plural(a,'adulto','adultos')+(c?` e ${plural(c,'criança','crianças')}`:'');
/** Valores com que o formulário abre: vazio, a partir de um dia do mapa, ou de uma reserva existente. */
export type ReservationStart={arrival:string,propertyId?:string,unitId?:string,edit?:Reservation};
type GuestMode='search'|'picked'|'form';
const emptyGuest=():Guest=>({id:newId(),version:0,firstName:'',lastName:'',email:'',phone:'',country:''});
async function call<T>(url:string,init?:RequestInit):Promise<{ok:boolean,status:number,data:T&{error?:string}}>{const r=await fetch(url,{cache:'no-store',...init});return {ok:r.ok,status:r.status,data:await r.json()}}
const post=(body:unknown):RequestInit=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const message=(e:unknown,fallback:string)=>e instanceof Error&&e.message&&!(e instanceof TypeError)?e.message:fallback;

function F({label,error,hint,required,children}:{label:string,error?:string,hint?:string,required?:boolean,children:(p:{id:string,'aria-invalid':boolean|undefined,'aria-describedby':string|undefined})=>ReactNode}){
 const id=useId(),note=error||hint;
 return <div className="field"><label htmlFor={id}>{label}{required&&<span className="required"> *</span>}</label>{children({id,'aria-invalid':error?true:undefined,'aria-describedby':note?id+'n':undefined})}{note&&<small id={id+'n'} className={error?'rsv-error':undefined}>{note}</small>}</div>;
}
function Stepper({label,value,min,onChange}:{label:string,value:number,min:number,onChange:(n:number)=>void}){
 return <div className="rsv-step" role="group" aria-label={label}><span>{label}</span><button type="button" aria-label={`Menos ${label.toLowerCase()}`} disabled={value<=min} onClick={()=>onChange(value-1)}><Minus size={15}/></button><output aria-live="polite">{value}</output><button type="button" aria-label={`Mais ${label.toLowerCase()}`} disabled={value>=50} onClick={()=>onChange(value+1)}><Plus size={15}/></button></div>;
}
const Section=({icon:Icon,title,aside,children}:{icon:typeof User,title:string,aside?:ReactNode,children:ReactNode})=><section className="rsv-section"><h3><Icon size={17}/>{title}{aside}</h3>{children}</section>;

export function ReservationForm({properties,start,onClose,onSaved}:{properties:OccupancyProperty[],start:ReservationStart,onClose:()=>void,onSaved:(r:Reservation)=>void}){
 const edit=start.edit;
 const [id]=useState(()=>edit?.id||newId());
 const [stay,setStay]=useState(()=>({arrival:edit?.arrival||start.arrival,departure:edit?.departure||addDays(start.arrival,1),adults:edit?.adults??2,children:edit?.children??0}));
 const [propertyId,setPropertyId]=useState(edit?.propertyId||start.propertyId||''),[unitId,setUnitId]=useState(edit?.unitId||start.unitId||''),[category,setCategory]=useState('');
 const [channel,setChannel]=useState(edit?.channel||''),[total,setTotal]=useState(edit?.totalCents==null?'':(edit.totalCents/100).toFixed(2).replace('.',',')),[notes,setNotes]=useState(edit?.notes||'');
 const [mode,setMode]=useState<GuestMode>(edit?'picked':'search'),[guest,setGuest]=useState<Guest>(()=>edit?.guest||emptyGuest()),[touchedGuest,setTouchedGuest]=useState(false);
 const [query,setQuery]=useState(''),[found,setFound]=useState<FoundGuest[]|null>(null),[searchError,setSearchError]=useState(''),[duplicate,setDuplicate]=useState<FoundGuest|null>(null);
 const [busyUnits,setBusyUnits]=useState<Set<string>|null>(null),[busyError,setBusyError]=useState(''),[retry,setRetry]=useState(0);
 const [tried,setTried]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[leave,setLeave]=useState(false);
 const body=useRef<HTMLDivElement>(null),list=useRef<HTMLDivElement>(null);
 // A lista de quartos abre já no quarto escolhido (no mapa ou na reserva a editar).
 useEffect(()=>{const l=list.current,on=l?.querySelector<HTMLElement>('[aria-checked=true]');if(l&&on)l.scrollTop=on.offsetTop-l.offsetTop-60},[busyUnits,category]);
 const nights=isDay(stay.arrival)&&isDay(stay.departure)?nightsBetween(stay.arrival,stay.departure):0,datesOk=nights>0&&nights<=730;

 // Quartos ocupados nas datas escolhidas, em todos os alojamentos. A própria reserva não conta quando se está a editar.
 useEffect(()=>{setBusyUnits(null);setBusyError('');if(!datesOk)return;let live=true;
  call<{reservations:SlimReservation[]}>(`/api/reservations?from=${stay.arrival}&to=${stay.departure}`).then(({ok,data})=>{if(!ok)throw Error(data.error);if(live)setBusyUnits(new Set(data.reservations.filter(r=>r.id!==id&&r.departure>stay.arrival).map(r=>r.unitId)))}).catch(e=>{if(live)setBusyError(message(e,'Não foi possível ver que quartos estão livres.'))});
  return()=>{live=false}},[stay.arrival,stay.departure,datesOk,id,retry]);
 useEffect(()=>{const q=query.trim();setSearchError('');if(mode!=='search'||q.length<2){setFound(null);return}let live=true;
  const t=setTimeout(()=>call<{guests:FoundGuest[]}>('/api/reservations/guests',post({query:q})).then(({ok,data})=>{if(!ok)throw Error(data.error);if(live)setFound(data.guests)}).catch(e=>{if(live){setFound(null);setSearchError(message(e,'Não foi possível pesquisar os clientes.'))}}),250);
  return()=>{live=false;clearTimeout(t)}},[query,mode]);

 const property=properties.find(p=>p.id===propertyId),free=(p:OccupancyProperty)=>busyUnits?p.units.filter(u=>!busyUnits.has(u.id)).length:p.units.length;
 const unit=property?.units.find(u=>u.id===unitId)||(edit&&edit.unitId===unitId&&edit.propertyId===propertyId?{id:unitId,number:edit.unitNumber,category:'',capacity:null}:undefined),taken=!!unit&&!!busyUnits?.has(unit.id);
 const categories=useMemo(()=>[...new Set((property?.units||[]).map(u=>u.category))].sort((a,b)=>a.localeCompare(b,'pt')),[property]);
 const rooms=(property?.units||[]).filter(u=>!category||u.category===category),freeRooms=rooms.filter(u=>!busyUnits?.has(u.id)).sort((a,b)=>a.number.localeCompare(b.number,'pt',{numeric:true}));
 const over=unit?.capacity&&stay.adults+stay.children>unit.capacity?unit.capacity:0;
 const cents=total.trim()===''?null:parseEuroToCents(total);
 const input={id,version:edit?.version??0,propertyId,unitId,...stay,channel,totalCents:cents,notes,guest,saveGuest:guest.version>0&&touchedGuest};
 const parsed=reservationSchema.safeParse({...input,totalCents:Number.isNaN(cents)?-1:cents}),errors:Record<string,string>={};
 if(!parsed.success)for(const i of parsed.error.issues)errors[i.path.join('.')]??=i.message;
 if(Number.isNaN(cents))errors.totalCents='Indica o valor em euros, por exemplo 180 ou 180,50.';
 if(taken)errors.unitId=`O quarto ${unit!.number} está ocupado nestas datas. Escolhe outro.`;
 if(mode==='search')errors.guest='Escolhe um cliente ou cria um novo.';
 const notice=error||(taken?errors.unitId:'')||(tried&&Object.keys(errors).length?'Faltam alguns dados. Vê os campos assinalados.':'');
 const shown=(k:string)=>tried||(k==='unitId'&&taken)||(k==='departure'&&!!stay.departure&&nights<1)?errors[k]:undefined;
 const snapshot=JSON.stringify([stay,propertyId,unitId,channel,total,notes,guest.id===edit?.guest.id||mode!=='search'?guest:null,query.trim()]),[baseline]=useState(snapshot),dirty=snapshot!==baseline;

 const setArrival=(arrival:string)=>setStay(s=>({...s,arrival,departure:isDay(arrival)&&(!isDay(s.departure)||s.departure<=arrival)?addDays(arrival,Math.max(1,Math.min(nights||1,730))):s.departure}));
 const choose=(g:Guest)=>{setGuest({id:g.id,version:g.version,firstName:g.firstName,lastName:g.lastName,email:g.email,phone:g.phone,country:g.country});setTouchedGuest(false);setMode('picked');setDuplicate(null);setError('')};
 function create(){const q=query.trim(),g=emptyGuest();if(q.includes('@'))g.email=q;else if(/^[+\d][\d\s().-]+$/.test(q))g.phone=q;else{const [first='',...rest]=q.split(/\s+/);g.firstName=first;g.lastName=rest.join(' ')}setGuest(g);setTouchedGuest(false);setDuplicate(null);setMode('form')}
 const patchGuest=(p:Partial<Guest>)=>{setGuest(g=>({...g,...p}));setTouchedGuest(true);setDuplicate(null)};
 const close=()=>{if(saving)return;if(dirty)setLeave(true);else onClose()};
 async function save(allowDuplicate=false){
  if(saving)return;setTried(true);setError('');
  if(!parsed.success||Object.keys(errors).length){requestAnimationFrame(()=>body.current?.querySelector('[aria-invalid=true],.rsv-error')?.scrollIntoView({block:'center',behavior:'smooth'}));return}
  setSaving(true);setDuplicate(null);
  try{const {ok,data}=await call<{reservation:Reservation,duplicate?:FoundGuest}>('/api/reservations',post({...parsed.data,allowDuplicate}));
   if(!ok){if(data.duplicate)setDuplicate(data.duplicate);else{setError(data.error||'Não foi possível guardar a reserva.');setRetry(n=>n+1)}return}
   toast.success(edit?`Reserva #${data.reservation.number} guardada.`:`Reserva #${data.reservation.number} criada.`);onSaved(data.reservation)}
  catch(e){setError(message(e,'Sem ligação. Os dados que preencheste continuam aqui; tenta novamente.'))}finally{setSaving(false)}}

 return <><Dialog open onOpenChange={o=>{if(!o)close()}}><DialogContent className="rsv-dialog" onInteractOutside={e=>e.preventDefault()}>
  <DialogHeader><DialogTitle>{edit?`Editar reserva #${edit.number}`:'Nova reserva'}</DialogTitle><DialogDescription>{edit?'Altera o que precisares. O mapa é atualizado ao guardares.':'Escolhe as datas, o quarto e o cliente.'}</DialogDescription></DialogHeader>
  <div className="rsv-body" ref={body}><fieldset disabled={saving}>
   <div className="rsv-col">
    <Section icon={CalendarDays} title="Estadia" aside={datesOk&&<span>{plural(nights,'noite','noites')}</span>}><div className="rsv-two">
      <F label="Check-in" required error={shown('arrival')}>{p=><Input {...p} type="date" value={stay.arrival} onChange={e=>setArrival(e.target.value)}/>}</F>
      <F label="Check-out" required error={shown('departure')}>{p=><Input {...p} type="date" min={isDay(stay.arrival)?addDays(stay.arrival,1):undefined} value={stay.departure} onChange={e=>setStay(s=>({...s,departure:e.target.value}))}/>}</F></div>
     <div className="rsv-people"><Stepper label="Adultos" value={stay.adults} min={1} onChange={adults=>setStay(s=>({...s,adults}))}/><Stepper label="Crianças" value={stay.children} min={0} onChange={children=>setStay(s=>({...s,children}))}/></div></Section>
    <Section icon={BedDouble} title="Alojamento e quarto">
     <F label="Alojamento" required error={shown('propertyId')}>{p=><Select value={propertyId||undefined} onValueChange={v=>{setPropertyId(v);setUnitId('');setCategory('')}}><SelectTrigger {...p} className="w-full"><SelectValue placeholder="Escolher alojamento"/></SelectTrigger><SelectContent>{properties.map(x=><SelectItem key={x.id} value={x.id} disabled={!x.units.length||(!!busyUnits&&!free(x)&&x.id!==propertyId)}>{x.name}<small className="rsv-count">{!x.units.length?'sem quartos':!busyUnits?plural(x.units.length,'quarto','quartos'):free(x)?`${plural(free(x),'livre','livres')}`:'completo'}</small></SelectItem>)}</SelectContent></Select>}</F>
     {property&&<>{categories.length>1&&<F label="Tipologia">{p=><Select value={category||'*'} onValueChange={v=>setCategory(v==='*'?'':v)}><SelectTrigger {...p} className="w-full"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="*">Todas as tipologias</SelectItem>{categories.filter(Boolean).map(c=><SelectItem key={c} value={c}>{c}<small className="rsv-count">{plural(property.units.filter(u=>u.category===c&&!busyUnits?.has(u.id)).length,'livre','livres')}</small></SelectItem>)}</SelectContent></Select>}</F>}
      <div className="field"><span className="field-label" id="rsv-rooms">Quarto<span className="required"> *</span></span>
       {!datesOk?<p className="rsv-note">Escolhe primeiro as datas para veres os quartos livres.</p>
        :busyError?<p className="rsv-note">{busyError} <button type="button" className="rsv-link" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></p>
        :!busyUnits?<p className="rsv-note" role="status"><LoaderCircle size={15} className="spin"/> A ver que quartos estão livres…</p>
        :<>{freeRooms.length?<div className="rsv-rooms" ref={list} role="radiogroup" aria-labelledby="rsv-rooms">{freeRooms.map(u=><button key={u.id} type="button" role="radio" aria-checked={u.id===unitId} title={u.category} onClick={()=>setUnitId(u.id)}><span><strong>{u.number}</strong>{u.capacity&&<em title={`Até ${plural(u.capacity,'pessoa','pessoas')}`}><User size={12}/>{u.capacity}</em>}</span><small>{u.category||'Sem tipologia'}</small></button>)}</div>:<p className="rsv-note">Não há quartos livres nestas datas{category?' nesta tipologia':''}.</p>}
         <small>{plural(freeRooms.length,'quarto livre','quartos livres')}{rooms.length>freeRooms.length&&` · ${plural(rooms.length-freeRooms.length,'ocupado','ocupados')} nestas datas`}</small></>}
       {shown('unitId')&&<small className="rsv-error" role="alert">{errors.unitId}</small>}
       {!!over&&!taken&&<small className="rsv-warn"><TriangleAlert size={14}/> A ficha indica {plural(over,'pessoa','pessoas')} no máximo para esta tipologia. Podes guardar na mesma.</small>}
      </div></>}
     {!property&&edit&&propertyId&&<p className="rsv-note">{edit.propertyName} · {edit.unitNumber}. Este alojamento já não aparece no mapa.</p>}</Section>
   </div>
   <div className="rsv-col">
    <Section icon={User} title="Cliente">
     {mode==='search'&&<><F label="Procurar cliente" error={shown('guest')}>{p=><div className="rsv-search"><Search size={16}/><Input {...p} value={query} autoComplete="off" placeholder="Nome, email ou telefone" maxLength={120} onChange={e=>setQuery(e.target.value)}/></div>}</F>
      {searchError&&<p className="rsv-note">{searchError}</p>}
      {!!found?.length&&<ul className="rsv-found">{found.map(g=><li key={g.id}><button type="button" onClick={()=>choose(g)}><strong>{guestName(g)}</strong><small>{[g.email,g.phone].filter(Boolean).join(' · ')||'Sem contactos'}{g.stays?` · ${plural(g.stays,'reserva','reservas')}`:''}</small></button></li>)}</ul>}
      {found&&!found.length&&<p className="rsv-note">Nenhum cliente com “{query.trim()}”.</p>}
      <Button type="button" variant="outline" className="rsv-new" onClick={create}><UserPlus/> {query.trim()&&!query.includes('@')&&!/^[+\d]/.test(query.trim())?`Criar cliente “${query.trim()}”`:'Criar novo cliente'}</Button></>}
     {mode==='picked'&&<div className="rsv-guest"><span><User size={19}/></span><div><strong>{guestName(guest)}</strong><small>{[guest.email,guest.phone,countryName(guest.country)].filter(Boolean).join(' · ')||'Sem contactos'}</small></div><Button type="button" variant="ghost" size="sm" onClick={()=>setMode('form')}><Pencil/> Corrigir</Button><Button type="button" variant="ghost" size="sm" onClick={()=>{setMode('search');setQuery('')}}>Trocar</Button></div>}
     {mode==='form'&&<>
      <div className="rsv-two"><F label="Nome" required error={shown('guest.firstName')}>{p=><Input {...p} autoFocus autoComplete="off" value={guest.firstName} maxLength={120} onChange={e=>patchGuest({firstName:e.target.value})}/>}</F><F label="Apelido" error={shown('guest.lastName')}>{p=><Input {...p} autoComplete="off" value={guest.lastName} maxLength={120} onChange={e=>patchGuest({lastName:e.target.value})}/>}</F></div>
      <F label="Email" error={shown('guest.email')}>{p=><Input {...p} type="email" autoComplete="off" value={guest.email} maxLength={180} onChange={e=>patchGuest({email:e.target.value})}/>}</F>
      <div className="rsv-two"><F label="Telefone" error={shown('guest.phone')}>{p=><Input {...p} type="tel" autoComplete="off" placeholder="+351" value={guest.phone} maxLength={40} onChange={e=>patchGuest({phone:e.target.value})}/>}</F>
       <F label="País">{p=><NativeSelect {...p} value={guest.country} onChange={e=>patchGuest({country:e.target.value})}><NativeSelectOption value="">Por indicar</NativeSelectOption><NativeSelectOptGroup label="Mais comuns">{COMMON_COUNTRIES.map(c=><NativeSelectOption key={c} value={c}>{countryName(c)}</NativeSelectOption>)}</NativeSelectOptGroup><NativeSelectOptGroup label="Todos">{ALL_COUNTRIES.filter(c=>!COMMON_COUNTRIES.includes(c.code)).map(c=><NativeSelectOption key={c.code} value={c.code}>{c.name}</NativeSelectOption>)}</NativeSelectOptGroup></NativeSelect>}</F></div>
      {guest.version>0?<p className="rsv-note">As alterações ficam guardadas na ficha do cliente.</p>:<button type="button" className="rsv-link" onClick={()=>{setMode('search');setGuest(emptyGuest());setDuplicate(null)}}>Procurar um cliente existente</button>}</>}
     {duplicate&&<div className="rsv-dup" role="alert"><p>Já existe um cliente com este contacto: <strong>{guestName(duplicate)}</strong>.</p><div><Button type="button" size="sm" onClick={()=>choose(duplicate)}>Usar {duplicate.firstName}</Button><Button type="button" size="sm" variant="outline" onClick={()=>save(true)}>Criar na mesma</Button></div></div>}</Section>
    <Section icon={StickyNote} title="Detalhes"><div className="rsv-two">
      <F label="Origem">{p=><Select value={channel||undefined} onValueChange={setChannel}><SelectTrigger {...p} className="w-full"><SelectValue placeholder="Selecionar"/></SelectTrigger><SelectContent>{CHANNELS.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>}</F>
      <F label="Valor total (€)" error={shown('totalCents')||(Number.isNaN(cents)?errors.totalCents:undefined)} hint={cents&&nights>1&&!Number.isNaN(cents)?`${euro(cents/nights,2)} por noite`:undefined}>{p=><Input {...p} inputMode="decimal" autoComplete="off" placeholder="0,00" value={total} maxLength={12} onChange={e=>setTotal(e.target.value)}/>}</F></div>
     <F label="Notas" hint="Só a equipa vê as notas.">{p=><Textarea {...p} rows={3} value={notes} maxLength={5000} placeholder="Hora de chegada, pedidos do cliente…" onChange={e=>setNotes(e.target.value)}/>}</F></Section>
   </div></fieldset></div>
  <footer className="rsv-foot">{notice?<p className="rsv-error" role="alert">{notice}</p>:<p>{unit&&datesOk?<><strong>{property?.name||edit?.propertyName} · {unit.number}</strong><span>{shortDay(stay.arrival)} a {shortDay(stay.departure)} · {plural(nights,'noite','noites')} · {people(stay.adults,stay.children)}</span></>:null}</p>}<Button type="button" variant="outline" disabled={saving} onClick={close}>Fechar</Button><Button type="button" className="primary-btn" disabled={saving} onClick={()=>save()}>{saving?<LoaderCircle className="spin"/>:<Check/>} {edit?'Guardar alterações':'Criar reserva'}</Button></footer>
 </DialogContent></Dialog>
 <AlertDialog open={leave} onOpenChange={setLeave}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{edit?'Sair sem guardar?':'Descartar esta reserva?'}</AlertDialogTitle><AlertDialogDescription>O que preencheste ainda não foi guardado.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Continuar a preencher</AlertDialogCancel><AlertDialogAction onClick={onClose}>{edit?'Sair sem guardar':'Descartar'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
const ALL_COUNTRIES=countries();

/** Detalhes de uma reserva, abertos a partir do mapa. */
export function ReservationDetails({id,canEdit,onClose,onEdit,onCancelled}:{id:string,canEdit:boolean,onClose:()=>void,onEdit:(r:Reservation)=>void,onCancelled:()=>void}){
 const [r,setR]=useState<Reservation|null>(null),[error,setError]=useState(''),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;call<{reservation:Reservation}>(`/api/reservations/${id}`).then(({ok,data})=>{if(!ok)throw Error(data.error);if(live)setR(data.reservation)}).catch(e=>{if(live)setError(message(e,'Não foi possível abrir a reserva.'))});return()=>{live=false}},[id]);
 async function cancel(){if(!r||busy)return;setConfirm(false);setBusy(true);setError('');try{const {ok,data}=await call(`/api/reservations/${r.id}?version=${r.version}`,{method:'DELETE'});if(!ok)throw Error(data.error);toast.success(`Reserva #${r.number} cancelada. O quarto ${r.unitNumber} voltou a estar livre.`);onCancelled()}catch(e){setError(message(e,'Não foi possível cancelar a reserva.'));setBusy(false)}}
 const n=r?nightsBetween(r.arrival,r.departure):0;
 const rows:[string,ReactNode][]=r?[['Quarto',<>{r.propertyName} · <strong>{r.unitNumber}</strong></>],['Check-in',longDay(r.arrival)],['Check-out',longDay(r.departure)],['Estadia',`${plural(n,'noite','noites')} · ${people(r.adults,r.children)}`],['Email',r.guest.email&&<a href={`mailto:${r.guest.email}`}>{r.guest.email}</a>],['Telefone',r.guest.phone&&<a href={`tel:${r.guest.phone.replace(/[^\d+]/g,'')}`}>{r.guest.phone}</a>],['País',countryName(r.guest.country)],['Origem',r.channel],['Valor total',r.totalCents==null?'':euro(r.totalCents,2)],['Notas',r.notes&&<span className="rsv-notes">{r.notes}</span>]]:[];
 return <><Dialog open onOpenChange={o=>{if(!o&&!busy)onClose()}}><DialogContent className="rsv-dialog rsv-view">
  <DialogHeader><DialogTitle>{r?guestName(r.guest):'Reserva'}</DialogTitle><DialogDescription>{r?`Reserva #${r.number} · ${r.status==='cancelled'?'Cancelada':'Confirmada'}`:error?'':'A abrir…'}</DialogDescription></DialogHeader>
  <div className="rsv-body">{error&&<p className="rsv-error" role="alert">{error}</p>}{!r&&!error&&<p className="rsv-note" role="status"><LoaderCircle size={15} className="spin"/> A abrir a reserva…</p>}
   {r&&<><dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||<span className="rsv-none">Por indicar</span>}</dd></div>)}</dl><p className="rsv-note">Criada{r.createdBy&&` por ${r.createdBy}`} em {new Date(r.createdAt).toLocaleString('pt-PT',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}</p></>}</div>
  <footer className="rsv-foot">{canEdit&&r?.status==='confirmed'&&<Button type="button" variant="ghost" className="rsv-cancel" disabled={busy} onClick={()=>setConfirm(true)}>{busy&&<LoaderCircle className="spin"/>}Cancelar reserva</Button>}<p/><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Fechar</Button>{canEdit&&r?.status==='confirmed'&&<Button type="button" className="primary-btn" disabled={busy} onClick={()=>onEdit(r)}><Pencil/> Editar</Button>}</footer>
 </DialogContent></Dialog>
 <AlertDialog open={confirm} onOpenChange={setConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancelar a reserva #{r?.number}?</AlertDialogTitle><AlertDialogDescription>O quarto {r?.unitNumber} volta a ficar livre de {r&&shortDay(r.arrival)} a {r&&shortDay(r.departure)}. Uma reserva cancelada não pode ser reativada. O cliente não recebe nenhum aviso do Hub.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Manter reserva</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={cancel}>Cancelar reserva</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
