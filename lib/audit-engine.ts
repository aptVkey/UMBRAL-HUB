import {addDay,agencyRule,dayPt,euro,groupOf,nights,plural,GROUPS,GROUP_LABEL,type AuditSettings,type CashLine,type Cell,type DaySummary,type FileKind,type Issue,type MethodLine,type Move,type Slip,type Span,type Totals,type TpaLine} from "./audit";
import type {Declared} from "./audit-parse";
/**
 * Motor da Auditoria: só contas, sem base de dados. Recebe o que se sabe até agora e diz, movimento a movimento,
 * o que está provado, o que falta confirmar, o que ainda está no prazo e o que não tem prova. Nunca altera os dados do PMS.
 */
export type RawMove={id:string,day:string,user:string,method:string,methodName:string,time:string,doc:string,docDay:string|null,room:string,guest:string,cents:number,cashbox:string,reason:string};
export type RawInvoice={id:string,doc:string,docDay:string,resno:string,house:string,room:string,guest:string,checkin:string|null,checkout:string|null,cents:number,method:string};
export type RawLine={payout:string,paidOn:string,ref:string,guest:string,checkin:string|null,checkout:string|null,gross:number|null,net:number|null,confirmed:boolean};
export type DayInput={day:string,settings:AuditSettings,files:Set<FileKind>,declared:Declared|null,/** Até que dia há faturas do PMS e pagamentos da Booking importados: os prazos contam até aqui, não até hoje. */frontier:string,/** Cada alojamento tem o seu relatório da Booking: que dias estão importados de cada um. */bookingHouses:Map<string,Span[]>,
 moves:RawMove[],/** Faturas do dia e as dos documentos dos movimentos. */invoices:RawInvoice[],refs:Map<string,string>,lines:RawLine[],/** Total recebido em Booking por reserva, em todos os dias. */bookingTotals:Map<string,number>,checks:Map<string,string>,slips:Slip[],terminals:Map<string,{name:string,cashboxes:string[]}>,counts:{cashbox:string,cents:number,note:string,by:string,at:string}[],notes:Set<string>};
export type DraftIssue=Omit<Issue,"note"|"noteBy">;
export type DayResult={moves:Move[],slips:Slip[],issues:DraftIssue[],summary:DaySummary,cash:CashLine[],tpa:TpaLine[]};

const total=(a:{cents:number}[])=>a.reduce((n,x)=>n+x.cents,0);
export const plain=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z]+/g," ").trim().split(" ").sort().join(" ");
function by<T>(a:T[],key:(x:T)=>string){const m=new Map<string,T[]>();for(const x of a){const k=key(x);const l=m.get(k);if(l)l.push(x);else m.set(k,[x])}return m}
const BY_VALUE="Só pelo valor";
const credit=(doc:string)=>/^NC\b/i.test(doc);
export const blankTotals=():Totals=>({total:0,ok:0,confirm:0,waiting:0,missing:0,count:0});
/** Junta os pagamentos iguais no meio, caixa, utilizador, alojamento e estado. */
export function cellsOf(moves:Move[]):Cell[]{
 const m=new Map<string,Cell>();
 for(const {group,cashbox,user,house,state,cents} of moves){const k=[group,cashbox,user,house,state].join("|"),c=m.get(k);if(c){c.cents+=cents;c.count++}else m.set(k,{group,cashbox,user,house,state,cents,count:1})}
 return [...m.values()];
}
export const slipNumbers=(s:string)=>s.split(/\D+/).filter(Boolean);

export function reconcileDay(d:DayInput):DayResult{
 const S=d.settings,issues:DraftIssue[]=[],used=new Set<string>();
 const add=(type:string,ref:string,level:Issue["level"],title:string,o:Partial<DraftIssue>={})=>{let key=`${type}|${d.day}|${ref}`;for(let n=2;used.has(key);n++)key=`${type}|${d.day}|${ref}#${n}`;used.add(key);issues.push({key,scope:"day",type,level,day:d.day,due:null,resno:"",cashbox:"",user:"",cents:0,title,detail:"",...o});return key};
 const byDoc=by(d.invoices,i=>i.doc);
 const moves:Move[]=d.moves.map(m=>{const inv=m.doc?byDoc.get(m.doc):undefined,own=inv?.find(i=>i.room===m.room)||inv?.[0];return {...m,group:groupOf(S,m.method),resno:own?.resno||"",house:own?.house||"",state:"missing" as const,why:"",invoiced:false,checkedBy:"",slips:[],match:null}});
 const dayInvoices=d.invoices.filter(i=>i.docDay===d.day),hasDiary=d.files.has("diary"),hasInvoices=d.files.has("invoices");
 const who=(m:Move)=>[m.guest,m.room&&`quarto ${m.room}`,m.resno&&`reserva ${m.resno}`].filter(Boolean).join(", ");
 const of=(m:Move):Partial<DraftIssue>=>({resno:m.resno,cashbox:m.cashbox,user:m.user,cents:m.cents});

 // 1. O diário bate certo consigo próprio?
 if(hasDiary&&d.declared){
  const sums=by(moves,m=>m.method);
  for(const k of new Set([...Object.keys(d.declared.methods),...sums.keys()])){const said=d.declared.methods[k]??0,real=total(sums.get(k)||[]);if(said!==real)add("diary_total",k,"error",`${k}: o resumo do diário diz ${euro(said)}, os movimentos somam ${euro(real)}`,{cents:real-said})}
  for(const [u,l] of by(moves,m=>m.user)){const said=d.declared.users[u];if(said!==undefined&&said!==total(l))add("user_total",u,"error",`${u}: o diário diz ${euro(said)}, os movimentos somam ${euro(total(l))}`,{user:u,cents:total(l)-said})}
 }
 // 2. Cada movimento tem a sua fatura, e cada fatura o seu movimento?
 const free=new Set(d.invoices.map(i=>i.id));
 for(const m of moves){const i=m.doc?byDoc.get(m.doc)?.find(x=>free.has(x.id)&&x.method===m.method&&x.cents===m.cents):undefined;if(i){free.delete(i.id);m.invoiced=true;m.resno=i.resno;m.house=i.house}}
 if(hasDiary&&hasInvoices){
  const left=dayInvoices.filter(i=>free.has(i.id));
  for(const m of moves.filter(x=>!x.invoiced)){
   if(!m.doc){add("no_doc",m.id,"error",`${euro(m.cents)} recebidos sem documento`,{...of(m),detail:`${who(m)}. ${m.methodName||m.method}, caixa ${m.cashbox}, ${m.user} às ${m.time}.`});continue}
   if(m.docDay&&m.docDay!==d.day){if(!d.files.size)continue;add("doc_other_day",m.id,"info",`${m.doc} foi emitido a ${dayPt(m.docDay)}, mas o dinheiro entrou neste dia`,{...of(m),detail:who(m)});continue}
   const k=left.findIndex(i=>i.doc===m.doc);
   if(k>=0){const i=left.splice(k,1)[0];m.resno=i.resno;add("doc_diff",m.id,"error",`${m.doc}: o diário diz ${euro(m.cents)} em ${m.method}, a fatura diz ${euro(i.cents)} em ${i.method}`,{...of(m),cents:m.cents-i.cents,detail:who(m)})}
   else add("no_invoice",m.id,"error",`${m.doc}: ${euro(m.cents)} no diário sem linha nas faturas`,{...of(m),detail:who(m)});
  }
  for(const i of left)add("invoice_no_move",i.id,"error",`${i.doc}: ${euro(i.cents)} faturados sem pagamento no diário`,{resno:i.resno,cents:i.cents,detail:`${i.guest}, quarto ${i.room}, reserva ${i.resno}. ${i.method}.`});
 }
 const set=(m:Move,state:Move["state"],why:string)=>{m.state=state;m.why=why};
 // 3. Um pagamento e a sua anulação, do mesmo valor, anulam-se: não precisam de prova.
 const voided=new Set<string>();
 for(const n of moves.filter(m=>m.cents<0&&m.group!=="cash")){const p=moves.find(m=>m.cents===-n.cents&&!voided.has(m.id)&&m.group===n.group&&(n.resno?m.resno===n.resno:m.cashbox===n.cashbox));if(p){voided.add(p.id);voided.add(n.id);for(const x of [p,n])set(x,"ok",credit(n.doc)?`Anulado pela ${n.doc}`:"Lançado e anulado no mesmo dia")}}
 for(const doc of new Set(moves.filter(m=>credit(m.doc)).map(m=>m.doc))){const l=moves.filter(m=>m.doc===doc);add("credit_note",doc,"info",`${doc}: nota de crédito de ${euro(total(l))}`,{...of(l[0]),cents:total(l),detail:[who(l[0]),l[0].reason].filter(Boolean).join(". ")})}
 const live=(g:Move["group"])=>moves.filter(m=>m.group===g&&!voided.has(m.id));

 // 4. Cartões: cada pagamento precisa do seu talão.
 const slips=d.slips.map(s=>({...s,moves:[] as string[],matched:"",terminalName:d.terminals.get(s.terminal)?.name||""})),cards=live("card").filter(m=>m.cents>0),open=new Map(cards.map(m=>[m.id,m])),bought=slips.filter(s=>s.kind==="purchase"&&!s.dupOf&&s.cents!==null);
 const link=(s:typeof slips[number],ms:Move[],how:string)=>{s.moves=ms.map(m=>m.id);s.matched=how;for(const m of ms){open.delete(m.id);m.slips.push(s.id)}};
 const pending=()=>bought.filter(s=>!s.moves.length);
 for(const s of bought)if(s.manual&&d.slips.find(x=>x.id===s.id)!.moves.length){const ms=d.slips.find(x=>x.id===s.id)!.moves.map(id=>moves.find(m=>m.id===id)).filter((m):m is Move=>!!m);if(ms.length)link(s,ms,"Ligado à mão")}
 const mine=(s:Slip)=>{const n=slipNumbers(s.resno);return [...open.values()].filter(m=>n.includes(m.resno))},inBox=(s:Slip,m:Move)=>!!d.terminals.get(s.terminal)?.cashboxes.includes(m.cashbox);
 for(const s of pending()){const m=mine(s).filter(x=>x.cents===s.cents);if(m.length)link(s,[m.find(x=>inBox(s,x))||m[0]],"Reserva e valor")}
 for(const s of pending()){const m=mine(s);if(m.length>1&&total(m)===s.cents)link(s,m,"Reserva e soma dos pagamentos")}
 for(const [n,group] of by(pending().filter(s=>s.resno),s=>s.resno)){const m=[...open.values()].filter(x=>slipNumbers(n).includes(x.resno));if(group.length>1&&m.length&&total(m)===group.reduce((a,s)=>a+s.cents!,0)){group.forEach((s,i)=>{if(i===0)link(s,m,"Vários talões para a mesma reserva");else{s.moves=m.map(x=>x.id);s.matched="Vários talões para a mesma reserva";m.forEach(x=>x.slips.push(s.id))}})}}
 for(const s of pending()){const m=[...open.values()].filter(x=>x.cents===s.cents&&inBox(s,x));if(m.length===1)link(s,m,"Valor e terminal")}
 for(const s of pending()){const m=[...open.values()].filter(x=>x.cents===s.cents);if(m.length===1&&pending().filter(x=>x.cents===s.cents).length===1)link(s,m,BY_VALUE)}
 const slipOf=new Map(slips.map(s=>[s.id,s]));
 const closings=slips.filter(s=>s.kind==="closing"&&!s.dupOf&&s.cents!==null),boxes=(m:Move)=>[...d.terminals].filter(([,t])=>t.cashboxes.includes(m.cashbox)).map(([id])=>id);
 for(const m of live("card")){
  if(m.cents<0){set(m,"confirm","Devolução em cartão");continue}
  const s=m.slips.map(id=>slipOf.get(id)!);
  if(s.length)s.some(x=>x.matched===BY_VALUE)?set(m,"confirm","Ligado ao talão só pelo valor: confirma a ligação"):s.every(x=>x.status==="confirmed")?set(m,"ok",`Talão ${s[0].terminalName||s[0].terminal}${s[0].time?`, ${s[0].time.slice(0,5)}`:""}`):set(m,"confirm","Talão por confirmar");
  else{const own=closings.filter(c=>boxes(m).includes(c.terminal)),zero=own.length>0&&own.every(c=>c.cents===0);
   set(m,"missing","Falta o talão");
   const key=add("card_no_slip",m.id,"error",`Falta o talão de ${euro(m.cents)}, ${m.cashbox}`,{...of(m),detail:`${who(m)}. ${m.method}, ${m.doc}, ${m.user} às ${m.time}.${zero?` ${own.length===1?"O fecho do terminal desta caixa diz":`Os ${own.length} fechos dos terminais desta caixa dizem`} 0,00 €: o pagamento pode ter passado noutro terminal ou não ter sido em cartão.`:""}`});
   if(d.notes.has(key))set(m,"ok","Justificado")}
 }
 for(const s of pending()){const near=moves.filter(m=>m.group==="card"&&slipNumbers(s.resno).includes(m.resno));
  if(near.length)add("slip_diff",s.id,"error",`Talão de ${euro(s.cents!)}, mas o PMS tem ${euro(total(near))} na reserva ${near[0].resno}`,{resno:near[0].resno,cashbox:near[0].cashbox,cents:s.cents!-total(near),detail:`Terminal ${s.terminalName||s.terminal||"por identificar"}, ${s.time.slice(0,5)}.`});
  else if(hasDiary)add("slip_orphan",s.id,"error",`Talão de ${euro(s.cents!)} sem pagamento no PMS`,{resno:slipNumbers(s.resno)[0]||"",cents:s.cents!,detail:`Terminal ${s.terminalName||s.terminal||"por identificar"}, ${s.time.slice(0,5)}. Enviado por ${s.sentBy}.`})}
 for(const s of bought){const other=s.moves.map(id=>moves.find(m=>m.id===id)!).filter(m=>d.terminals.get(s.terminal)?.cashboxes.length&&!inBox(s,m));if(other.length)add("terminal_other",s.id,"info",`Pagamento da caixa ${other[0].cashbox} passado no terminal ${s.terminalName||s.terminal}`,{...of(other[0]),cents:s.cents!,detail:who(other[0])})}
 const tpa:TpaLine[]=[];
 for(const [t,l] of by(slips.filter(s=>s.terminal&&!s.dupOf),s=>s.terminal)){const b=l.filter(s=>s.kind==="purchase"&&s.cents!==null),c=l.filter(s=>s.kind==="closing"&&s.cents!==null),name=d.terminals.get(t)?.name||"",sold=b.reduce((n,s)=>n+s.cents!,0),closed=c.length?c.reduce((n,s)=>n+s.cents!,0):null;
  tpa.push({terminal:t,name,slips:b.length,cents:sold,closing:closed,closings:c.length});
  const label=name||t,box=d.terminals.get(t)?.cashboxes[0]||"";
  if(b.length&&closed===null)add("closing_missing",t,"warn",`Falta o fecho do terminal ${label}`,{cashbox:box,cents:sold,detail:`${plural(b.length,"talão","talões")} no total de ${euro(sold)}, sem o talão de fecho para conferir.`});
  else if(closed!==null&&closed!==sold)add("closing_diff",t,"warn",`Terminal ${label}: o fecho diz ${euro(closed)}, os talões somam ${euro(sold)}`,{cashbox:box,cents:closed-sold,detail:closed>sold?`Há ${euro(closed-sold)} passados neste terminal sem talão enviado.`:"Há talões a mais, ou falta um dos fechos do dia."})}
 tpa.sort((a,b)=>(a.name||a.terminal).localeCompare(b.name||b.terminal,"pt"));

 // 5. Dinheiro: cada caixa é contada por si.
 const cash:CashLine[]=[],counted=new Map(d.counts.map(c=>[c.cashbox,c])),coins=by(moves.filter(m=>m.group==="cash"),m=>m.cashbox);
 for(const box of [...new Set([...coins.keys(),...counted.keys()])].sort()){const l=coins.get(box)||[],c=counted.get(box),expected=total(l);cash.push({cashbox:box,expected,counted:c?c.cents:null,note:c?.note||"",by:c?.by||"",at:c?.at||null});
  if(!c){l.forEach(m=>set(m,"confirm","Falta contar a caixa"));continue}
  if(c.cents===expected||!hasDiary){l.forEach(m=>set(m,"ok",`Contado por ${c.by}`));continue}
  const diff=c.cents-expected,key=add("cash_diff",box,"error",`${box}: contados ${euro(c.cents)}, o PMS tem ${euro(expected)}`,{cashbox:box,cents:diff,detail:`${diff>0?"Sobram":"Faltam"} ${euro(Math.abs(diff))}. Contado por ${c.by}.${c.note?` Nota: ${c.note}`:""}`});
  l.forEach(m=>d.notes.has(key)?set(m,"ok","Diferença justificada"):set(m,"confirm",`${diff>0?"Sobram":"Faltam"} ${euro(Math.abs(diff))} nesta caixa`))}

 // 6. Transferências e pagamentos online: alguém viu o dinheiro e confirmou.
 for(const g of ["transfer","online","other"] as const)for(const m of live(g)){const c=d.checks.get(m.id);if(c!==undefined){m.checkedBy=c;set(m,"ok",`Confirmado por ${c}`);continue}
  set(m,"confirm",g==="online"?"Falta confirmar o pagamento":"Falta confirmar no banco");const due=addDay(d.day,S.transferDays);
  if(due<=d.frontier){const key=add("transfer_late",m.id,"warn",`${euro(m.cents)} por confirmar há mais de ${plural(S.transferDays,"dia","dias")}`,{...of(m),due,detail:`${who(m)}. ${m.methodName||m.method}, ${m.doc}.`});if(d.notes.has(key))set(m,"ok","Justificado")}}

 // 7. Booking: o PMS guarda o número da reserva da Booking no voucher, e é por ele que se encontra o pagamento.
 const byRef=by(d.lines,l=>l.ref),byGuest=by(d.lines.filter(l=>l.guest),l=>`${plain(l.guest)}|${l.checkin}|${l.checkout}`),seen=new Set<string>();
 for(const m of live("booking")){const inv=byDoc.get(m.doc)?.find(i=>i.resno===m.resno),ref=d.refs.get(m.resno)||"";
  const l=(ref&&byRef.get(ref))||(inv&&byGuest.get(`${plain(inv.guest)}|${inv.checkin}|${inv.checkout}`))||null;
  if(!l){const c=d.checks.get(m.id);if(c!==undefined){m.checkedBy=c;set(m,"ok",`Confirmado por ${c}`);continue}
   const start=addDay(inv?.checkout||d.day,1),due=addDay(inv?.checkout||d.day,S.bookingPayDays);
   if(m.cents<0){set(m,"waiting","Valor a acertar com a Booking");continue}
   // Só está atrasado se os relatórios importados deste alojamento cobrirem todos os dias em que podia ter sido pago.
   const spans=d.bookingHouses.get(m.house)||[],last=spans[spans.length-1]?.until||"";
   if(!spans.some(x=>x.from<=start&&x.until>=due)){set(m,"waiting",!last&&!d.bookingHouses.size||last&&due>last?`Pagamento esperado até ${dayPt(due)}`:`Falta o relatório da Booking deste alojamento, de ${dayPt(start)} a ${dayPt(due)}`);continue}
   set(m,"missing","Não está nos pagamentos da Booking");const key=add("booking_late",m.id,"error",`${euro(m.cents)} da Booking ainda não pagos`,{...of(m),due,detail:`${who(m)}${ref?`, Booking ${ref}`:""}. O pagamento era esperado até ${dayPt(due)}.`});if(d.notes.has(key))set(m,"ok","Justificado");continue}
  const gross=l.every(x=>x.gross!==null)?l.reduce((n,x)=>n+x.gross!,0):null,pms=d.bookingTotals.get(m.resno)??total(moves.filter(x=>x.resno===m.resno&&x.group==="booking"));
  const done=l.every(x=>x.confirmed),last=[...l].sort((a,b)=>+a.confirmed-+b.confirmed||(a.paidOn<b.paidOn?1:-1))[0],paid=dayPt(last.paidOn);m.match={payout:last.payout,paidOn:last.paidOn,same:gross===null?null:gross===pms};
  set(m,done?"ok":"confirm",done?`Pago pela Booking a ${paid} e visto no banco`:gross!==null&&gross!==pms?`Na Booking são ${euro(gross)}, no PMS ${euro(pms)}`:`Pago pela Booking a ${paid}, falta ver no banco`);
  if(m.resno&&!seen.has(m.resno)&&gross!==null){seen.add(m.resno);if(gross!==pms)add("booking_diff",m.resno,"warn",`Reserva ${m.resno}: a Booking tem ${euro(gross)}, o PMS tem ${euro(pms)}`,{...of(m),cents:gross-pms,detail:`${who(m)}${ref?`, Booking ${ref}`:""}.`})}
 }
 // 8. Falhas na numeração dos documentos: só para saber.
 if(hasDiary&&hasInvoices)for(const [serie,l] of by([...new Set([...moves.filter(m=>!m.docDay||m.docDay===d.day).map(m=>m.doc),...dayInvoices.map(i=>i.doc)])].filter(x=>/\/\d+$/.test(x)),x=>x.slice(0,x.lastIndexOf("/")))){const n=l.map(x=>+x.slice(x.lastIndexOf("/")+1)).sort((a,b)=>a-b),gaps:number[]=[];for(let k=n[0];k<=n[n.length-1]&&gaps.length<=200;k++)if(!n.includes(k))gaps.push(k);
  if(gaps.length)add("doc_gap",serie,"info",`Série ${serie}: ${plural(gaps.length,"número","números")} sem pagamento neste dia`,{detail:`Entre ${n[0]} e ${n[n.length-1]}: ${gaps.slice(0,40).join(", ")}${gaps.length>40?"…":""}.`})}

 const line=(l:Move[]):Totals=>l.reduce((t,m)=>{t.total+=m.cents;t[m.state]+=m.cents;t.count++;return t},blankTotals());
 const methods:MethodLine[]=GROUPS.map(g=>({group:g,label:GROUP_LABEL[g],...line(moves.filter(m=>m.group===g))})).filter(x=>x.count);
 const have=bought.filter(s=>s.moves.length).length,lost=[...open.values()].length;
 return {moves,slips,issues,cash,tpa,summary:{...line(moves),methods,slipsHave:have,slipsNeeded:have+lost,issues:issues.filter(i=>i.level!=="info"&&!d.notes.has(i.key)).length}};
}

export type RawStay={id:string,resno:string,unit:string,guest:string,agency:string,market:string,ref:string,pax:number,checkin:string|null,checkout:string|null,cents:number,status:string};
/** O PMS deixa vírgulas soltas no fim dos nomes. */
const tidy=(s:string)=>s.replace(/[,\s]+$/,"").trim();
const GONE=/^(cancel|no.?show)/i;
/** Segue cada reserva até o faturado ser igual ao total. Devolve o que ainda está em aberto e as que ficaram certas. */
export function reconcileStays(stays:RawStay[],invoices:RawInvoice[],S:AuditSettings,frontier:string):{issues:DraftIssue[],settled:string[]}{
 const issues:DraftIssue[]=[],settled:string[]=[],inv=by(invoices,i=>i.resno);
 for(const [resno,rows] of by(stays,s=>s.resno)){
  const active=rows.filter(r=>!GONE.test(r.status)),billed=total(inv.get(resno)||[]),base=active[0]||rows[0],moved=new Set<string>();let cost=0,people=0;
  for(const r of active){people+=r.pax*nights(r.checkin,r.checkout);
   // Uma troca de quarto (">>") aparece em duas linhas, cada uma com o total inteiro: conta uma vez.
   if(r.unit.includes(">>")){const k=r.guest+"|"+r.cents;if(moved.has(k))continue;moved.add(k)}cost+=r.cents}
  const out=rows.map(r=>r.checkout||"").sort().pop()||frontier,rule=agencyRule(S,base.agency),due=addDay(out,rule.days),diff=billed-cost,units=[...new Set(rows.map(r=>tidy(r.unit.replace(/>>/g,""))).filter(Boolean))].join(", ");
  const about=`${tidy(base.guest)}, ${units?`quarto ${units}, `:""}${base.agency||"direto"}. Saída a ${dayPt(out)}. Total ${euro(cost)}, faturado ${euro(billed)}.`;
  const put=(type:string,level:Issue["level"],title:string,cents:number)=>issues.push({key:`${type}|${resno}`,scope:"stay",type,level,day:out,due,resno,cashbox:"",user:"",cents,title,detail:about});
  if(!active.length){if(billed)put("cancelled_billed","warn",`Reserva ${resno} ${/show/i.test(base.status)?"não apareceu":"cancelada"}, mas tem ${euro(billed)} faturados`,billed);else settled.push(resno);continue}
  if(diff===0||(diff>0&&diff<=S.taxCents*people)){if(out<=frontier)settled.push(resno);continue}
  if(diff>0){put("billed_above","warn",`Reserva ${resno}: faturados ${euro(diff)} acima do total`,diff);continue}
  if(due>frontier)put(rule.kind==="booking"?"wait_booking":rule.kind==="agency"?"wait_agency":"wait_guest","info",`Reserva ${resno}: ${euro(-diff)} por faturar até ${dayPt(due)}`,-diff);
  else put("unbilled","error",`Reserva ${resno}: faltam faturar ${euro(-diff)}`,-diff);
 }
 return {issues,settled};
}
