"use client";
import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react';
import {BedDouble,CalendarDays,Check,ChevronDown,Hotel,IdCard,LoaderCircle,Minus,Pencil,Plus,Search,StickyNote,Trash2,TriangleAlert,User,UserPlus,Users} from 'lucide-react';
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
import {suggestRooms,type OccupancyProperty,type OccupancyUnit} from '@/lib/occupancy';
import {addDays,CHANNELS,COMMON_COUNTRIES,countries,countryName,DOCUMENTS,guestName,holdsRoom,isDay,localDay,longDay,nightsBetween,overlaps,peopleLabel as people,reservationSchema,shortDay,shortNight,sibaMissing,STATUS_LABEL,STATUSES,type FoundGuest,type Guest,type Reservation,type SlimReservation,type Status,type Stay} from '@/lib/reservation';

const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
const listed=(l:string[])=>l.length<2?l.join(''):`${l.slice(0,-1).join(', ')} e ${l[l.length-1]}`;
const byNumber=(a:{number:string},b:{number:string})=>a.number.localeCompare(b.number,'pt',{numeric:true});
/** Com que o formulário abre: vazio, a partir de um dia do mapa, ou de uma reserva existente. */
export type ReservationStart={arrival:string,propertyId?:string,unitId?:string,edit?:Reservation};
/** Uma paragem no formulário. `names` guarda os números dos quartos que já vinham na reserva, caso tenham saído da ficha. Com `auto`, é o Hub que escolhe os quartos para o número de pessoas, até alguém mexer neles; `pinned` é o quarto clicado no mapa, que se mantém. */
type Draft={key:string,propertyId:string,arrival:string,departure:string,status:Status,unitIds:string[],names:Record<string,string>,auto:boolean,pinned?:string};
type GuestMode='search'|'picked'|'form';
const emptyGuest=():Guest=>({id:newId(),version:0,firstName:'',lastName:'',email:'',phone:'',nationality:'',birthDate:'',birthPlace:'',documentType:'',documentNumber:'',documentCountry:'',country:'',city:''});
const capacityOf=(properties:OccupancyProperty[],propertyId:string,unitId:string)=>properties.find(p=>p.id===propertyId)?.units.find(u=>u.id===unitId)?.capacity||0;
/** Pessoas ainda sem quarto numa paragem, na noite em que faltam mais, descontando os outros hotéis das mesmas datas. */
function peopleLeft(stay:Draft,others:Draft[],people:number,properties:OccupancyProperty[]){
 const on=others.filter(o=>holdsRoom(o.status)&&isDay(o.arrival)&&isDay(o.departure)&&overlaps(o,stay)),nights=[stay.arrival,...on.flatMap(o=>[o.arrival,o.departure])].filter(d=>d>=stay.arrival&&d<stay.departure);
 const seats=nights.map(d=>on.filter(o=>o.arrival<=d&&d<o.departure).reduce((n,o)=>n+o.unitIds.reduce((m,u)=>m+capacityOf(properties,o.propertyId,u),0),0));
 return Math.max(0,people-(seats.length?Math.min(...seats):0));
}
async function call<T>(url:string,init?:RequestInit):Promise<{ok:boolean,status:number,data:T&{error?:string}}>{const r=await fetch(url,{cache:'no-store',...init});return {ok:r.ok,status:r.status,data:await r.json()}}
const send=(method:string,body:unknown):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const message=(e:unknown,fallback:string)=>e instanceof Error&&e.message&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:fallback;

export function F({label,error,hint,required,children}:{label:string,error?:string,hint?:string,required?:boolean,children:(p:{id:string,'aria-invalid':boolean|undefined,'aria-describedby':string|undefined})=>ReactNode}){
 const id=useId(),note=error||hint;
 return <div className="field"><label htmlFor={id}>{label}{required&&<span className="required"> *</span>}</label>{children({id,'aria-invalid':error?true:undefined,'aria-describedby':note?id+'n':undefined})}{note&&<small id={id+'n'} className={error?'rsv-error':undefined}>{note}</small>}</div>;
}
/** Número com botões: para uma família bastam os botões, para um grupo escreve-se o número. */
function Stepper({label,value,min=0,max,onChange,hideLabel=false}:{label:string,value:number,min?:number,max:number,onChange:(n:number)=>void,hideLabel?:boolean}){
 const [text,setText]=useState<string|null>(null),set=(n:number)=>onChange(Math.min(max,Math.max(min,n)));
 return <div className="rsv-step" role="group" aria-label={label}>{!hideLabel&&<span>{label}</span>}<button type="button" aria-label={`Menos: ${label}`} disabled={value<=min} onClick={()=>set(value-1)}><Minus size={15}/></button><input inputMode="numeric" aria-label={label} value={text??value} disabled={max<=min&&value<=min} onFocus={e=>e.target.select()} onChange={e=>{const v=e.target.value.replace(/\D/g,'').slice(0,4);setText(v);if(v)set(Number(v))}} onBlur={()=>setText(null)}/><button type="button" aria-label={`Mais: ${label}`} disabled={value>=max} onClick={()=>set(value+1)}><Plus size={15}/></button></div>;
}
const Section=({icon:Icon,title,children}:{icon:typeof User,title:string,children:ReactNode})=><section className="rsv-section"><h3><Icon size={17}/>{title}</h3>{children}</section>;
const ALL_COUNTRIES=countries();
function Country({label,value,onChange,error}:{label:string,value:string,onChange:(v:string)=>void,error?:string}){
 return <F label={label} error={error}>{p=><NativeSelect {...p} value={value} onChange={e=>onChange(e.target.value)}><NativeSelectOption value="">Por indicar</NativeSelectOption><NativeSelectOptGroup label="Mais comuns">{COMMON_COUNTRIES.map(c=><NativeSelectOption key={c} value={c}>{countryName(c)}</NativeSelectOption>)}</NativeSelectOptGroup><NativeSelectOptGroup label="Todos">{ALL_COUNTRIES.filter(c=>!COMMON_COUNTRIES.includes(c.code)).map(c=><NativeSelectOption key={c.code} value={c.code}>{c.name}</NativeSelectOption>)}</NativeSelectOptGroup></NativeSelect>}</F>;
}

/** Uma paragem: datas, alojamento e quantos quartos de cada tipologia (ou quais, um a um). */
function StayCard({value,properties,siblings,fixed,need,reservationId,refresh,open,only,errors,onOpen,onChange,onRemove,onTaken}:{value:Draft,properties:OccupancyProperty[],siblings:Draft[],/** Paragens que escolhem antes desta: as anteriores e as escolhidas à mão. */fixed:Draft[],need:number,reservationId:string,refresh:number,open:boolean,only:boolean,errors:Record<string,string>,onOpen:()=>void,onChange:(p:Partial<Draft>)=>void,onRemove:()=>void,onTaken:(key:string,units:string[])=>void}){
 const {key,arrival,departure,propertyId,unitIds,auto,pinned}=value;
 const [busy,setBusy]=useState<Set<string>|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[shownRooms,setShownRooms]=useState<string|null>(null);
 const nights=isDay(arrival)&&isDay(departure)?nightsBetween(arrival,departure):0,datesOk=nights>0&&nights<=730,holds=holdsRoom(value.status);
 // Quartos ocupados nas datas desta paragem, em todos os alojamentos. A própria reserva não conta.
 useEffect(()=>{setBusy(null);setError('');if(!datesOk)return;let live=true;
  call<{reservations:SlimReservation[]}>(`/api/reservations?from=${arrival}&to=${departure}`).then(({ok,data})=>{if(!ok)throw Error(data.error);if(live)setBusy(new Set(data.reservations.filter(r=>r.id!==reservationId&&r.departure>arrival&&holdsRoom(r.status)).map(r=>r.unitId)))}).catch(e=>{if(live)setError(message(e,'Não foi possível ver que quartos estão livres.'))});
  return()=>{live=false}},[arrival,departure,datesOk,reservationId,refresh,retry]);
 // Junta os quartos que outras paragens desta mesma reserva já usam nas mesmas noites.
 const blocked=useMemo(()=>{if(!busy)return null;const b=new Set(busy);for(const s of siblings)if(holdsRoom(s.status)&&overlaps(s,{arrival,departure}))s.unitIds.forEach(u=>b.add(u));return b},[busy,siblings,arrival,departure]);
 const taken=holds&&blocked?unitIds.filter(u=>blocked.has(u)):[],takenKey=taken.join();
 useEffect(()=>{onTaken(key,taken)},[key,takenKey]);
 const property=properties.find(p=>p.id===propertyId);
 // Sugestão de quartos: refaz-se quando mudam as pessoas, as datas ou o alojamento, enquanto ninguém mexer nos quartos.
 const suggested=useMemo(()=>{if(!auto||!busy||!property)return null;const b=new Set(busy);for(const s of fixed)if(holdsRoom(s.status)&&overlaps(s,{arrival,departure}))s.unitIds.forEach(u=>b.add(u));
  const free=property.units.filter(u=>!b.has(u.id)),pin=free.find(u=>u.id===pinned);
  if(!pin)return suggestRooms(free,need);return [pin.id,...(pin.capacity?suggestRooms(free.filter(u=>u!==pin),need-pin.capacity):[])]},[auto,busy,property,fixed,arrival,departure,need,pinned]);
 const suggestedKey=suggested?.join();
 useEffect(()=>{if(suggested&&suggestedKey!==unitIds.join())onChange({unitIds:suggested})},[suggestedKey,unitIds]);
 const units=property?.units||[],nameOf=(id:string)=>units.find(u=>u.id===id)?.number||value.names[id]||'?';
 const free=(p:OccupancyProperty)=>blocked?p.units.filter(u=>!blocked.has(u.id)).length:p.units.length;
 const groups=useMemo(()=>{const m=new Map<string,OccupancyUnit[]>();for(const u of units)m.set(u.category,[...(m.get(u.category)||[]),u]);return [...m].map(([name,list])=>({name,list:list.sort(byNumber)})).sort((a,b)=>a.name.localeCompare(b.name,'pt'))},[property]);
 const gone=unitIds.filter(id=>!units.some(u=>u.id===id)),first=units.find(u=>u.id===pinned)?.category;
 // Abre já na tipologia do quarto escolhido no mapa.
 const visible=shownRooms??first??null;
 const dates=(p:Partial<Draft>)=>{const a=p.arrival??arrival,d=p.departure??departure;onChange({...p,departure:isDay(a)&&(!isDay(d)||d<=a)&&p.arrival!==undefined?addDays(a,Math.max(1,Math.min(nights||1,730))):d})};
 const pick=(ids:string[])=>onChange({unitIds:ids,auto:false}),toggle=(id:string)=>pick(unitIds.includes(id)?unitIds.filter(x=>x!==id):[...unitIds,id]);
 function setCount(list:OccupancyUnit[],n:number){const mine=unitIds.filter(id=>list.some(u=>u.id===id));
  if(n<mine.length){const drop=new Set([...mine].sort((a,b)=>Number(taken.includes(b))-Number(taken.includes(a))).slice(0,mine.length-n));pick(unitIds.filter(id=>!drop.has(id)))}
  else pick([...unitIds,...list.filter(u=>!unitIds.includes(u.id)&&!blocked?.has(u.id)).slice(0,n-mine.length).map(u=>u.id)])}
 const seats=unitIds.reduce((n,u)=>n+(units.find(x=>x.id===u)?.capacity||0),0),unknown=units.some(u=>!u.capacity),forPeople=plural(need,'pessoa','pessoas');
 const hint=!units.some(u=>u.capacity)?'A ficha deste alojamento não indica a lotação. Escolhe os quartos à mão.'
  :!auto?`${plural(seats,'lugar','lugares')} para ${forPeople}.`
  :!need&&!unitIds.length?'Os quartos já escolhidos nos outros alojamentos chegam para o grupo.'
  :!unitIds.length?`Não há quartos livres${unknown?' com lotação na ficha':''} nestas datas.`
  :seats<need?`Estão escolhidos todos os quartos livres${unknown?' com lotação na ficha':''}. Para quem falta, junta outro hotel nas mesmas datas.`
  :`Sugestão para ${forPeople}, com ${plural(seats,'lugar','lugares')}. Podes ajustar.`;
 const bad=taken.length>0||Object.keys(errors).length>0;
 const summary=<><strong>{property?.name||(propertyId?'Alojamento fora das fichas':'Escolher alojamento')}</strong><small>{datesOk?`${shortDay(arrival)} a ${shortDay(departure)} · ${plural(nights,'noite','noites')}`:'Datas por indicar'} · {plural(unitIds.length,'quarto','quartos')}</small></>;
 if(!open)return <div className={'rsv-stay'+(bad?' bad':'')}><button type="button" className="rsv-stay-head" aria-expanded={false} onClick={onOpen}><span>{summary}</span>{value.status!=='confirmed'&&<em className={'rsv-status s-'+value.status}>{STATUS_LABEL[value.status]}</em>}<ChevronDown size={17}/></button>{bad&&<p className="rsv-error">{taken.length?'Há quartos ocupados nestas datas.':Object.values(errors)[0]}</p>}</div>;
 return <div className={'rsv-stay open'+(bad?' bad':'')}>
  {!only&&<div className="rsv-stay-head"><span>{summary}</span>{value.status!=='confirmed'&&<em className={'rsv-status s-'+value.status}>{STATUS_LABEL[value.status]}</em>}<button type="button" aria-label="Retirar esta paragem" title="Retirar esta paragem" onClick={onRemove}><Trash2 size={16}/></button></div>}
  <div className="rsv-two"><F label="Check-in" required error={errors.arrival}>{p=><Input {...p} type="date" value={arrival} onChange={e=>dates({arrival:e.target.value})}/>}</F>
   <F label="Check-out" required error={errors.departure||(departure&&isDay(arrival)&&nights<1?'A saída tem de ser depois da entrada.':undefined)} hint={datesOk?plural(nights,'noite','noites'):undefined}>{p=><Input {...p} type="date" min={isDay(arrival)?addDays(arrival,1):undefined} value={departure} onChange={e=>dates({departure:e.target.value})}/>}</F></div>
  <F label="Alojamento" required error={errors.propertyId}>{p=><Select value={property?propertyId:undefined} onValueChange={v=>{onChange({propertyId:v,unitIds:[],auto:true,pinned:undefined});setShownRooms(null)}}><SelectTrigger {...p} className="w-full"><SelectValue placeholder="Escolher alojamento"/></SelectTrigger><SelectContent>{properties.map(x=><SelectItem key={x.id} value={x.id} disabled={!x.units.length||(!!blocked&&!free(x)&&x.id!==propertyId)}>{x.name}<small className="rsv-count">{!x.units.length?'sem quartos':!blocked?plural(x.units.length,'quarto','quartos'):free(x)?plural(free(x),'livre','livres'):'completo'}</small></SelectItem>)}</SelectContent></Select>}</F>
  {property&&<div className="field"><span className="field-label">Quartos<span className="required"> *</span></span>
   {!datesOk?<p className="rsv-note">Escolhe primeiro as datas para veres os quartos livres.</p>
    :error?<p className="rsv-note">{error} <button type="button" className="rsv-link" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></p>
    :!blocked?<p className="rsv-note" role="status"><LoaderCircle size={15} className="spin"/> A ver que quartos estão livres…</p>
    :<><p className="rsv-note" aria-live="polite">{hint}{!auto&&need>0&&units.some(u=>u.capacity)&&<> <button type="button" className="rsv-link" onClick={()=>{onChange({auto:true,pinned:undefined});setShownRooms(null)}}>Sugerir quartos</button></>}</p><ul className="rsv-types">{groups.map(({name,list})=>{const on=list.filter(u=>unitIds.includes(u.id)).length,left=list.filter(u=>!blocked.has(u.id)).length,rooms=list.filter(u=>!blocked.has(u.id)||unitIds.includes(u.id)),show=visible===name&&!!rooms.length,seats=list[0].capacity;
      return <li key={name} className={on?'on':undefined}><div><button type="button" disabled={!rooms.length} aria-expanded={show} onClick={()=>setShownRooms(show?'\u0000':name)}><strong>{name||'Sem tipologia'}</strong><small>{seats?`${plural(seats,'pessoa','pessoas')} · `:''}{left?plural(left,'livre','livres'):'completo'}{!!rooms.length&&<ChevronDown size={14}/>}</small></button><Stepper hideLabel label={`Quartos ${name||'sem tipologia'}`} value={on} max={Math.max(on,left+list.filter(u=>unitIds.includes(u.id)&&blocked.has(u.id)).length)} onChange={n=>setCount(list,n)}/></div>
       {show&&<div className="rsv-rooms" role="group" aria-label={`Quartos ${name}`}>{rooms.map(u=><button key={u.id} type="button" aria-pressed={unitIds.includes(u.id)} className={blocked.has(u.id)&&holds?'taken':undefined} onClick={()=>toggle(u.id)}>{u.number}</button>)}</div>}</li>})}</ul></>}
   {!!gone.length&&<small className="rsv-warn"><TriangleAlert size={14}/> Já não {gone.length===1?'está na ficha':'estão na ficha'}: {gone.map(nameOf).join(', ')}.</small>}
   {!!taken.length&&<small className="rsv-error" role="alert">{taken.length===1?`O quarto ${nameOf(taken[0])} está ocupado`:`Os quartos ${listed(taken.map(nameOf))} estão ocupados`} nestas datas. <button type="button" className="rsv-link" onClick={()=>pick(unitIds.filter(u=>!taken.includes(u)))}>Retirar {taken.length===1?'este quarto':'estes quartos'}</button></small>}
   {errors.unitIds&&!taken.length&&<small className="rsv-error">{errors.unitIds}</small>}</div>}
 </div>;
}

export function ReservationForm({properties,start,onClose,onSaved}:{properties:OccupancyProperty[],start:ReservationStart,onClose:()=>void,onSaved:(r:Reservation)=>void}){
 const edit=start.edit;
 const [id]=useState(()=>edit?.id||newId());
 const [stays,setStays]=useState<Draft[]>(()=>edit?edit.stays.map(s=>({key:newId(),propertyId:s.propertyId,arrival:s.arrival,departure:s.departure,status:s.status,unitIds:s.units.map(u=>u.id),names:Object.fromEntries(s.units.map(u=>[u.id,u.number])),auto:false})):[{key:newId(),propertyId:start.propertyId||'',arrival:start.arrival,departure:addDays(start.arrival,1),status:'confirmed',unitIds:start.unitId?[start.unitId]:[],names:{},auto:true,pinned:start.unitId}]);
 const [openStay,setOpenStay]=useState(()=>stays.length===1?stays[0].key:''),[takenBy,setTakenBy]=useState<Record<string,string[]>>({}),[refresh,setRefresh]=useState(0);
 const [group,setGroup]=useState({adults:edit?.adults??2,children:edit?.children??0});
 const [channel,setChannel]=useState(edit?.channel||''),[total,setTotal]=useState(edit?.totalCents==null?'':(edit.totalCents/100).toFixed(2).replace('.',',')),[voucher,setVoucher]=useState(edit?.voucher||''),[invoice,setInvoice]=useState(edit?.invoice||''),[notes,setNotes]=useState(edit?.notes||'');
 const [mode,setMode]=useState<GuestMode>(edit?'picked':'search'),[guest,setGuest]=useState<Guest>(()=>edit?.guest||emptyGuest()),[touchedGuest,setTouchedGuest]=useState(false);
 const [query,setQuery]=useState(''),[found,setFound]=useState<FoundGuest[]|null>(null),[searchError,setSearchError]=useState(''),[duplicate,setDuplicate]=useState<FoundGuest|null>(null);
 const [tried,setTried]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[leave,setLeave]=useState(false);
 const body=useRef<HTMLDivElement>(null);
 useEffect(()=>{const q=query.trim();setSearchError('');if(mode!=='search'||q.length<2){setFound(null);return}let live=true;
  const t=setTimeout(()=>call<{guests:FoundGuest[]}>('/api/reservations/guests',send('POST',{query:q})).then(({ok,data})=>{if(!ok)throw Error(data.error);if(live)setFound(data.guests)}).catch(e=>{if(live){setFound(null);setSearchError(message(e,'Não foi possível pesquisar os clientes.'))}}),250);
  return()=>{live=false;clearTimeout(t)}},[query,mode]);

 const patchStay=(key:string,p:Partial<Draft>)=>{setStays(l=>l.map(s=>s.key===key?{...s,...p}:s));setError('')};
 const onTaken=useRef((key:string,units:string[])=>setTakenBy(t=>(t[key]||[]).join()===units.join()?t:{...t,[key]:units})).current;
 /** Outra paragem: nas mesmas datas (grupo dividido por hotéis) ou a seguir à última (circuito). */
 function addStay(next:boolean){const l=stays.reduce((a,b)=>b.departure>a.departure?b:a),n=isDay(l.arrival)&&isDay(l.departure)?Math.max(1,nightsBetween(l.arrival,l.departure)):1,arrival=next&&isDay(l.departure)?l.departure:l.arrival;
  const s:Draft={key:newId(),propertyId:'',arrival,departure:isDay(arrival)?addDays(arrival,n):'',status:stays.every(x=>x.status==='pending')?'pending':'confirmed',unitIds:[],names:{},auto:true};setStays([...stays,s]);setOpenStay(s.key);setTried(false)}
 function removeStay(key:string){const rest=stays.filter(s=>s.key!==key);setStays(rest);setOpenStay(rest.length===1?rest[0].key:'');setTakenBy(({[key]:_,...t})=>t)}

 const cents=total.trim()===''?null:parseEuroToCents(total);
 const input={id,version:edit?.version??0,stays:stays.map(({key,names,auto,pinned,...s})=>s),...group,channel,totalCents:cents,voucher,invoice,notes,guest,saveGuest:guest.version>0&&touchedGuest};
 const parsed=reservationSchema.safeParse({...input,totalCents:Number.isNaN(cents)?-1:cents}),errors:Record<string,string>={};
 if(!parsed.success)for(const i of parsed.error.issues)errors[i.path.join('.')]??=i.message;
 if(Number.isNaN(cents))errors.totalCents='Indica o valor em euros, por exemplo 180 ou 180,50.';
 if(mode==='search')errors.guest='Escolhe um cliente ou cria um novo.';
 const taken=stays.some(s=>takenBy[s.key]?.length),shown=(k:string)=>tried?errors[k]:undefined;
 const stayErrors=(i:number)=>tried?Object.fromEntries(Object.entries(errors).filter(([k])=>k.startsWith(`stays.${i}.`)).map(([k,v])=>[k.split('.')[2],v])):{};
 const notice=error||(taken?'Há quartos ocupados nas datas escolhidas.':'')||(tried&&Object.keys(errors).length?'Faltam alguns dados. Vê os campos assinalados.':'');
 const active=stays.filter(s=>holdsRoom(s.status)&&s.unitIds.length&&isDay(s.arrival)&&isDay(s.departure)),rooms=active.reduce((n,s)=>n+s.unitIds.length,0),total_=group.adults+group.children;
 // Só avisa da lotação quando a ficha a indica para todos os quartos escolhidos.
 const seats=active.map(s=>{const p=properties.find(x=>x.id===s.propertyId),caps=s.unitIds.map(u=>p?.units.find(x=>x.id===u)?.capacity);return caps.every(Boolean)?{arrival:s.arrival,departure:s.departure,seats:caps.reduce<number>((n,c)=>n+c!,0)}:null});
 const short=seats.length&&seats.every(s=>s!==null)?shortNight(seats as {arrival:string,departure:string,seats:number}[],total_):null;
 const before=useMemo(()=>stays.map((s,i)=>stays.filter((x,j)=>j<i||(j>i&&!x.auto))),[stays]),needs=stays.map((s,i)=>isDay(s.arrival)&&isDay(s.departure)?peopleLeft(s,before[i],total_,properties):total_);
 const missing=sibaMissing(guest);
 const snapshot=JSON.stringify([stays.map(({names,...s})=>s.auto?{...s,unitIds:[]}:s),group,channel,total,voucher,invoice,notes,mode==='search'?null:guest,query.trim()]),[baseline]=useState(snapshot),dirty=snapshot!==baseline;

 const choose=({stays:_,...g}:FoundGuest)=>{setGuest(g);setTouchedGuest(false);setMode('picked');setDuplicate(null);setError('')};
 function create(){const q=query.trim(),g=emptyGuest();if(q.includes('@'))g.email=q;else if(/^[+\d][\d\s().-]+$/.test(q))g.phone=q;else{const [first='',...rest]=q.split(/\s+/);g.firstName=first;g.lastName=rest.join(' ')}setGuest(g);setTouchedGuest(false);setDuplicate(null);setMode('form')}
 const patchGuest=(p:Partial<Guest>)=>{setGuest(g=>({...g,...p}));setTouchedGuest(true);setDuplicate(null)};
 const close=()=>{if(saving)return;if(dirty)setLeave(true);else onClose()};
 async function save(allowDuplicate=false){
  if(saving)return;setTried(true);setError('');
  if(!parsed.success||Object.keys(errors).length||taken){const i=stays.findIndex((s,n)=>takenBy[s.key]?.length||Object.keys(errors).some(k=>k.startsWith(`stays.${n}.`)));if(i>=0)setOpenStay(stays[i].key);setTimeout(()=>body.current?.querySelector('[aria-invalid=true],.rsv-error')?.scrollIntoView({block:'center',behavior:'smooth'}),60);return}
  setSaving(true);setDuplicate(null);
  try{const {ok,data}=await call<{reservation:Reservation,duplicate?:FoundGuest}>('/api/reservations',send('POST',{...parsed.data,allowDuplicate}));
   if(!ok){if(data.duplicate)setDuplicate(data.duplicate);else{setError(data.error||'Não foi possível guardar a reserva.');setRefresh(n=>n+1)}return}
   toast.success(edit?`Reserva #${data.reservation.number} guardada.`:`Reserva #${data.reservation.number} criada.`);onSaved(data.reservation)}
  catch(e){setError(message(e,'Sem ligação. Os dados que preencheste continuam aqui; tenta novamente.'))}finally{setSaving(false)}}

 const hotels=new Set(active.map(s=>s.propertyId)),names=[...hotels].map(h=>properties.find(p=>p.id===h)?.name).filter(Boolean);
 const from=active.reduce((m,s)=>!m||s.arrival<m?s.arrival:m,''),to=active.reduce((m,s)=>s.departure>m?s.departure:m,'');
 return <><Dialog open onOpenChange={o=>{if(!o)close()}}><DialogContent className="rsv-dialog" onInteractOutside={e=>e.preventDefault()}>
  <DialogHeader><DialogTitle>{edit?`Editar reserva #${edit.number}`:'Nova reserva'}</DialogTitle><DialogDescription>{edit?'Altera o que precisares. O mapa é atualizado ao guardares.':'Escolhe os quartos, em um ou mais alojamentos, e o cliente.'}</DialogDescription></DialogHeader>
  <div className="rsv-body" ref={body}><fieldset disabled={saving}>
   <div className="rsv-col">
    <Section icon={Users} title="Pessoas"><div className="rsv-people"><Stepper label="Adultos" value={group.adults} min={1} max={2000} onChange={adults=>setGroup(g=>({...g,adults}))}/><Stepper label="Crianças" value={group.children} max={2000} onChange={children=>setGroup(g=>({...g,children}))}/></div></Section>
    <Section icon={BedDouble} title="Alojamentos e quartos">
     {stays.map((s,i)=><StayCard key={s.key} value={s} properties={properties} siblings={stays.filter(x=>x!==s)} fixed={before[i]} need={needs[i]} reservationId={id} refresh={refresh} open={stays.length===1||openStay===s.key} only={stays.length===1} errors={stayErrors(i)} onOpen={()=>setOpenStay(s.key)} onChange={p=>patchStay(s.key,p)} onRemove={()=>removeStay(s.key)} onTaken={onTaken}/>)}
     {short&&<p className="rsv-warn"><TriangleAlert size={15}/><span>Na noite de {shortDay(short.day)}, os quartos levam {plural(short.seats,'pessoa','pessoas')} e o grupo tem {total_}. Podes guardar na mesma.</span></p>}
     <div className="rsv-add"><Button type="button" variant="outline" size="sm" onClick={()=>addStay(false)}><Hotel/> Outro hotel, mesmas datas</Button><Button type="button" variant="outline" size="sm" onClick={()=>addStay(true)}><CalendarDays/> Paragem seguinte</Button></div></Section>
   </div>
   <div className="rsv-col">
    <Section icon={User} title={rooms>1?'Cliente (responsável pela reserva)':'Cliente'}>
     {mode==='search'&&<><F label="Procurar cliente" error={shown('guest')}>{p=><div className="rsv-search"><Search size={16}/><Input {...p} value={query} autoComplete="off" placeholder="Nome, email, telefone ou documento" maxLength={120} onChange={e=>setQuery(e.target.value)}/></div>}</F>
      {searchError&&<p className="rsv-note">{searchError}</p>}
      {!!found?.length&&<ul className="rsv-found">{found.map(g=><li key={g.id}><button type="button" onClick={()=>choose(g)}><strong>{guestName(g)}</strong><small>{[g.email,g.phone].filter(Boolean).join(' · ')||'Sem contactos'}{g.stays?` · ${plural(g.stays,'reserva','reservas')}`:''}</small></button></li>)}</ul>}
      {found&&!found.length&&<p className="rsv-note">Nenhum cliente com “{query.trim()}”.</p>}
      <Button type="button" variant="outline" className="rsv-new" onClick={create}><UserPlus/> {query.trim()&&!query.includes('@')&&!/^[+\d]/.test(query.trim())?`Criar cliente “${query.trim()}”`:'Criar novo cliente'}</Button></>}
     {mode==='picked'&&<><div className="rsv-guest"><span><User size={19}/></span><div><strong>{guestName(guest)}</strong><small>{[guest.email,guest.phone,countryName(guest.nationality||guest.country)].filter(Boolean).join(' · ')||'Sem contactos'}</small></div><Button type="button" variant="ghost" size="sm" onClick={()=>setMode('form')}><Pencil/> Ver ficha</Button><Button type="button" variant="ghost" size="sm" onClick={()=>{setMode('search');setQuery('')}}>Trocar</Button></div>{!!missing.length&&<p className="rsv-note">Para o SIBA falta: {listed(missing)}.</p>}</>}
     {mode==='form'&&<>
      <div className="rsv-two"><F label="Nome" required error={shown('guest.firstName')}>{p=><Input {...p} autoFocus autoComplete="off" value={guest.firstName} maxLength={120} onChange={e=>patchGuest({firstName:e.target.value})}/>}</F><F label="Apelido" error={shown('guest.lastName')}>{p=><Input {...p} autoComplete="off" value={guest.lastName} maxLength={120} onChange={e=>patchGuest({lastName:e.target.value})}/>}</F></div>
      <div className="rsv-two"><F label="Email" error={shown('guest.email')}>{p=><Input {...p} type="email" autoComplete="off" value={guest.email} maxLength={180} onChange={e=>patchGuest({email:e.target.value})}/>}</F><F label="Telefone" error={shown('guest.phone')}>{p=><Input {...p} type="tel" autoComplete="off" placeholder="+351" value={guest.phone} maxLength={40} onChange={e=>patchGuest({phone:e.target.value})}/>}</F></div>
      <div className="rsv-id"><h4><IdCard size={16}/>Identificação</h4><p className="rsv-note">Podes preencher agora ou no check-in.{guest.nationality!=='PT'&&' O SIBA exige estes dados para hóspedes estrangeiros.'}</p>
       <div className="rsv-two"><Country label="Nacionalidade" value={guest.nationality} onChange={nationality=>patchGuest({nationality,...(nationality&&!guest.documentCountry?{documentCountry:nationality}:{}),...(nationality&&!guest.country?{country:nationality}:{})})}/><F label="Data de nascimento" error={shown('guest.birthDate')}>{p=><Input {...p} type="date" min="1900-01-01" max={localDay()} value={guest.birthDate} onChange={e=>patchGuest({birthDate:e.target.value})}/>}</F></div>
       <div className="rsv-two"><F label="Documento">{p=><NativeSelect {...p} value={guest.documentType} onChange={e=>patchGuest({documentType:e.target.value as Guest['documentType']})}><NativeSelectOption value="">Por indicar</NativeSelectOption>{Object.entries(DOCUMENTS).map(([k,v])=><NativeSelectOption key={k} value={k}>{v}</NativeSelectOption>)}</NativeSelect>}</F><F label={guest.documentType==='passport'?'N.º do passaporte':'N.º do documento'}>{p=><Input {...p} autoComplete="off" value={guest.documentNumber} maxLength={40} onChange={e=>patchGuest({documentNumber:e.target.value})}/>}</F></div>
       <div className="rsv-two"><Country label="País emissor" value={guest.documentCountry} onChange={documentCountry=>patchGuest({documentCountry})}/><F label="Local de nascimento">{p=><Input {...p} autoComplete="off" value={guest.birthPlace} maxLength={80} onChange={e=>patchGuest({birthPlace:e.target.value})}/>}</F></div>
       <div className="rsv-two"><Country label="País de residência" value={guest.country} onChange={country=>patchGuest({country})}/><F label="Localidade">{p=><Input {...p} autoComplete="off" value={guest.city} maxLength={80} onChange={e=>patchGuest({city:e.target.value})}/>}</F></div></div>
      {guest.version>0?<p className="rsv-note">As alterações ficam guardadas na ficha do cliente.</p>:<button type="button" className="rsv-link" onClick={()=>{setMode('search');setGuest(emptyGuest());setDuplicate(null)}}>Procurar um cliente existente</button>}</>}
     {duplicate&&<div className="rsv-dup" role="alert"><p>Já existe um cliente com este email, telefone ou documento: <strong>{guestName(duplicate)}</strong>.</p><div><Button type="button" size="sm" onClick={()=>choose(duplicate)}>Usar {duplicate.firstName}</Button><Button type="button" size="sm" variant="outline" onClick={()=>save(true)}>Criar na mesma</Button></div></div>}</Section>
   </div>
   <div className="rsv-col">
    <Section icon={StickyNote} title="Detalhes">
     {!edit&&<F label="Estado">{p=><Select value={stays[0].status} onValueChange={v=>setStays(l=>l.map(s=>({...s,status:v as Status})))}><SelectTrigger {...p} className="w-full"><SelectValue/></SelectTrigger><SelectContent>{(['confirmed','pending'] as const).map(s=><SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent></Select>}</F>}
     <div className="rsv-two"><F label="Origem">{p=><Select value={channel||undefined} onValueChange={setChannel}><SelectTrigger {...p} className="w-full"><SelectValue placeholder="Selecionar"/></SelectTrigger><SelectContent>{CHANNELS.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>}</F>
      <F label="Valor total (€)" error={shown('totalCents')||(Number.isNaN(cents)?errors.totalCents:undefined)}>{p=><Input {...p} inputMode="decimal" autoComplete="off" placeholder="0,00" value={total} maxLength={12} onChange={e=>setTotal(e.target.value)}/>}</F></div>
     <div className="rsv-two"><F label="Voucher" error={shown('voucher')}>{p=><Input {...p} autoComplete="off" placeholder="N.º da reserva no canal" value={voucher} maxLength={80} onChange={e=>setVoucher(e.target.value)}/>}</F><F label="Fatura" error={shown('invoice')}>{p=><Input {...p} autoComplete="off" placeholder="Ex.: FR 2026RP/120" value={invoice} maxLength={200} onChange={e=>setInvoice(e.target.value)}/>}</F></div>
     <F label="Notas" hint="Só a equipa vê as notas.">{p=><Textarea {...p} rows={3} value={notes} maxLength={5000} placeholder="Hora de chegada, pedidos do cliente…" onChange={e=>setNotes(e.target.value)}/>}</F></Section>
   </div></fieldset></div>
  <footer className="rsv-foot">{notice?<p className="rsv-error" role="alert">{notice}</p>:<p>{rooms>0&&<><strong>{names.length===1?names[0]:plural(hotels.size,'alojamento','alojamentos')} · {plural(rooms,'quarto','quartos')}</strong><span>{shortDay(from)} a {shortDay(to)} · {people(group.adults,group.children)}</span></>}</p>}<Button type="button" variant="outline" disabled={saving} onClick={close}>Fechar</Button><Button type="button" className="primary-btn" disabled={saving} onClick={()=>save()}>{saving?<LoaderCircle className="spin"/>:<Check/>} {edit?'Guardar alterações':'Criar reserva'}</Button></footer>
 </DialogContent></Dialog>
 <AlertDialog open={leave} onOpenChange={setLeave}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{edit?'Sair sem guardar?':'Descartar esta reserva?'}</AlertDialogTitle><AlertDialogDescription>O que preencheste ainda não foi guardado.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Continuar a preencher</AlertDialogCancel><AlertDialogAction onClick={onClose}>{edit?'Sair sem guardar':'Descartar'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}

/** Quartos por tipologia, com os números: "12 Twin, 8 Duplo". */
function StayRooms({stay,properties}:{stay:Stay,properties:OccupancyProperty[]}){
 const p=properties.find(x=>x.id===stay.propertyId),types=new Map<string,string[]>();
 for(const u of [...stay.units].sort(byNumber)){const c=p?.units.find(x=>x.id===u.id)?.category||'';types.set(c,[...(types.get(c)||[]),u.number])}
 return <ul>{[...types].map(([name,numbers])=><li key={name}><strong>{numbers.length} {name||(numbers.length===1?'quarto':'quartos')}</strong><span>{numbers.join(', ')}</span></li>)}</ul>;
}
/** Detalhes de uma reserva, abertos a partir do mapa. */
export function ReservationDetails({id,properties,canEdit,onClose,onEdit,onChanged}:{id:string,properties:OccupancyProperty[],canEdit:boolean,onClose:()=>void,onEdit:(r:Reservation)=>void,onChanged:()=>void}){
 const [r,setR]=useState<Reservation|null>(null),[error,setError]=useState(''),[confirm,setConfirm]=useState<{status:Status,stay:Stay|null}|null>(null),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;call<{reservation:Reservation}>(`/api/reservations/${id}`).then(({ok,data})=>{if(!ok)throw Error(data.error);if(live)setR(data.reservation)}).catch(e=>{if(live)setError(message(e,'Não foi possível abrir a reserva.'))});return()=>{live=false}},[id]);
 async function change(status:Status,stay:Stay|null){if(!r||busy)return;setConfirm(null);setBusy(true);setError('');
  try{const {ok,data}=await call<{reservation:Reservation}>(`/api/reservations/${r.id}`,send('PATCH',{version:r.version,status,stay:stay&&{propertyId:stay.propertyId,arrival:stay.arrival,departure:stay.departure,status:stay.status}}));if(!ok)throw Error(data.error);setR(data.reservation);toast.success(`Reserva #${r.number}: ${STATUS_LABEL[status].toLowerCase()}.`);onChanged()}
  catch(e){setError(message(e,'Não foi possível mudar o estado.'))}finally{setBusy(false)}}
 // Estes dois libertam quartos, por isso pedem confirmação.
 const ask=(status:Status,stay:Stay|null)=>holdsRoom(status)?change(status,stay):setConfirm({status,stay});
 const open=r?.stays.filter(s=>s.status==='pending'||s.status==='confirmed')||[],states=new Set(r?.stays.map(s=>s.status)),missing=r&&!r.masked?sibaMissing(r.guest):[],today=localDay();
 const g=r?.guest,rows:[string,ReactNode][]=r&&g?[['Pessoas',people(r.adults,r.children)],['Email',g.email&&<a href={`mailto:${g.email}`}>{g.email}</a>],['Telefone',g.phone&&<a href={`tel:${g.phone.replace(/[^\d+]/g,'')}`}>{g.phone}</a>],['Nacionalidade',countryName(g.nationality)],...(r.masked?[]:[['Nascimento',[g.birthDate&&longDay(g.birthDate).replace(/^[^,]+, /,''),g.birthPlace].filter(Boolean).join(' · ')],['Documento',g.documentNumber&&[g.documentType&&DOCUMENTS[g.documentType],g.documentNumber,countryName(g.documentCountry)].filter(Boolean).join(' · ')]] as [string,ReactNode][]),['Residência',[g.city,countryName(g.country)].filter(Boolean).join(', ')],['Origem',r.channel],['Valor total',r.totalCents==null?'':euro(r.totalCents,2)],['Voucher',r.voucher],['Fatura',r.invoice],['Notas',r.notes&&<span className="rsv-notes">{r.notes}</span>]]:[];
 const target=confirm?.stay?[confirm.stay]:open,count=target.reduce((n,s)=>n+s.units.length,0);
 return <><Dialog open onOpenChange={o=>{if(!o&&!busy)onClose()}}><DialogContent className="rsv-dialog rsv-view">
  <DialogHeader><DialogTitle>{r?guestName(r.guest):'Reserva'}</DialogTitle><DialogDescription>{r?`Reserva #${r.number}${states.size===1?` · ${STATUS_LABEL[r.stays[0].status]}`:''}`:error?'':'A abrir…'}</DialogDescription></DialogHeader>
  <div className="rsv-body">{error&&<p className="rsv-error" role="alert">{error}</p>}{!r&&!error&&<p className="rsv-note" role="status"><LoaderCircle size={15} className="spin"/> A abrir a reserva…</p>}
   {r&&<><div className="rsv-stays">{r.stays.map(s=><article key={[s.propertyId,s.arrival,s.departure,s.status].join()} className={holdsRoom(s.status)?undefined:'off'}><header><div><strong>{s.propertyName}</strong><small>{shortDay(s.arrival)} a {shortDay(s.departure)} {s.departure.slice(0,4)} · {plural(nightsBetween(s.arrival,s.departure),'noite','noites')}</small></div>
      {canEdit?<Select value={s.status} disabled={busy} onValueChange={v=>{if(v!==s.status)ask(v as Status,s)}}><SelectTrigger aria-label={`Estado em ${s.propertyName}`} className={'rsv-status s-'+s.status}><SelectValue/></SelectTrigger><SelectContent>{STATUSES.map(x=><SelectItem key={x} value={x}>{STATUS_LABEL[x]}</SelectItem>)}</SelectContent></Select>:<em className={'rsv-status s-'+s.status}>{STATUS_LABEL[s.status]}</em>}</header>
      <StayRooms stay={s} properties={properties}/>{s.status==='checked_out'&&s.departure>today&&<p className="rsv-note">O quarto continua ocupado no mapa até {shortDay(s.departure)}. Se saiu mais cedo, edita a data de saída.</p>}</article>)}</div>
    {r.hidden>0&&<p className="rsv-note">Esta reserva inclui outros alojamentos a que não tens acesso.</p>}
    {!!missing.length&&<p className="rsv-warn"><TriangleAlert size={15}/><span>Para o SIBA falta: {listed(missing)}.</span></p>}
    {r.online&&<section className="rsv-online"><h4><Check size={15}/> Check-in online feito</h4><p>{new Date(r.online.completedAt).toLocaleString('pt-PT',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}{r.online.arrivalTime&&` · conta chegar às ${r.online.arrivalTime}`}</p>
     <ul>{r.online.guests.map((p,i)=><li key={i}><strong>{p.firstName} {p.lastName}</strong><span>{[countryName(p.nationality),p.birthDate&&longDay(p.birthDate).replace(/^[^,]+, /,''),p.documentNumber&&[p.documentType&&DOCUMENTS[p.documentType],p.documentNumber,countryName(p.documentCountry)].filter(Boolean).join(' '),p.country&&`reside em ${countryName(p.country)}`].filter(Boolean).join(' · ')}</span></li>)}</ul>{r.online.notes&&<p className="rsv-notes">{r.online.notes}</p>}</section>}
    <dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||<span className="rsv-none">Por indicar</span>}</dd></div>)}</dl><p className="rsv-note">Criada{r.createdBy&&` por ${r.createdBy}`} em {new Date(r.createdAt).toLocaleString('pt-PT',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}</p></>}</div>
  <footer className="rsv-foot">{canEdit&&!!open.length&&!r!.hidden&&<Button type="button" variant="ghost" className="rsv-cancel" disabled={busy} onClick={()=>setConfirm({status:'cancelled',stay:null})}>{busy&&<LoaderCircle className="spin"/>}Cancelar reserva</Button>}<p/><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Fechar</Button>{canEdit&&r&&!r.hidden&&<Button type="button" className="primary-btn" disabled={busy} onClick={()=>onEdit(r)}><Pencil/> Editar</Button>}</footer>
 </DialogContent></Dialog>
 <AlertDialog open={!!confirm} onOpenChange={o=>{if(!o)setConfirm(null)}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirm?.status==='no_show'?'Marcar como não compareceu?':confirm?.stay&&r&&r.stays.length>1?`Cancelar a estadia em ${confirm.stay.propertyName}?`:`Cancelar a reserva #${r?.number}?`}</AlertDialogTitle><AlertDialogDescription>{count===1?'O quarto volta':`Os ${count} quartos voltam`} a ficar {count===1?'livre':'livres'} no mapa{confirm&&!confirm.stay&&open.length>1?`, em ${plural(open.length,'paragem','paragens')}`:''}. Podes voltar atrás se entretanto não {count===1?'for reservado':'forem reservados'}. O cliente não recebe nenhum aviso do Hub.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={()=>confirm&&change(confirm.status,confirm.stay)}>{confirm?.status==='no_show'?'Não compareceu':'Cancelar reserva'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
