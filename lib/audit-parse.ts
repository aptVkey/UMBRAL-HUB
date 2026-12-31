import {strFromU8,unzipSync} from "fflate";
import {dayPt,toCents,type FileKind} from "./audit";
/** Leitores dos ficheiros do PMS e do relatório de pagamentos da Booking. Reconhecem o ficheiro pelo conteúdo, nunca pelo nome. */
export class AuditFileError extends Error{}
export type MoveRow={id:string,day:string,user:string,method:string,methodName:string,time:string,doc:string,docDay:string|null,room:string,guest:string,cents:number,cashbox:string,reason:string};
export type InvoiceRow={id:string,doc:string,docDay:string,resno:string,house:string,room:string,guest:string,checkin:string|null,checkout:string|null,cents:number,method:string};
export type StayRow={id:string,resno:string,unit:string,guest:string,agency:string,market:string,ref:string,pax:number,checkin:string|null,checkout:string|null,cents:number,status:string};
export type PayoutRow={id:string,payout:string,paidOn:string,ref:string,guest:string,checkin:string|null,checkout:string|null,gross:number|null,net:number|null};
export type Declared={methods:Record<string,number>,users:Record<string,number>};
export type Parsed={kind:"diary",day:string,cents:number,rows:MoveRow[],declared:Declared}|{kind:"invoices"|"invoices_checkout"|"invoices_checkin",day:string,cents:number,rows:InvoiceRow[]}|{kind:"checkouts"|"checkins",day:string,cents:number,rows:StayRow[]}|{kind:"booking",day:string,cents:number,rows:PayoutRow[]};
export type {FileKind};

const plain=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
/** Identificador curto e estável de uma linha (FNV-1a em dois sentidos, 104 bits chegam para nunca colidir na prática). */
function hash(s:string){let a=0x811c9dc5,b=0x1000193,c=0x9e3779b9;for(let i=0;i<s.length;i++){const x=s.charCodeAt(i);a=Math.imul(a^x,0x01000193);b=Math.imul(b^x,0x5bd1e995)^(b>>>15);c=Math.imul(c+x,0x85ebca6b)^(c>>>13)}return [a,b,c].map(n=>(n>>>0).toString(36).padStart(7,"0")).join("")}
/** Duas linhas iguais no mesmo ficheiro são duas linhas: numeram-se. */
function numbered(prefix:string){const seen=new Map<string,number>();return (parts:unknown[])=>{const k=parts.join("|"),n=(seen.get(k)||0)+1;seen.set(k,n);return prefix+hash(k+"|"+n)}}

export function decode(bytes:Uint8Array){
 if(bytes[0]===0xff&&bytes[1]===0xfe)return new TextDecoder("utf-16le").decode(bytes).replace(/^\ufeff/,"");
 const t=new TextDecoder("utf-8").decode(bytes).replace(/^\ufeff/,"");
 return t.includes("\ufffd")?new TextDecoder("windows-1252").decode(bytes):t;
}
const CP1252="€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
/** A extranet da Booking grava os acentos duas vezes ("NÃºmero" em vez de "Número"): desfaz a segunda. */
export function mend(text:string){
 const byte=(c:string)=>{const n=c.charCodeAt(0);return n<256?n:128+CP1252.indexOf(c)},next="[\\u0080-\\u00bf"+CP1252+"]";
 return text.replace(new RegExp(`[\\u00c2-\\u00df]${next}|[\\u00e0-\\u00ef]${next}{2}|[\\u00f0-\\u00f4]${next}{3}`,"g"),x=>{const t=new TextDecoder().decode(Uint8Array.from(x,byte));return t.includes("\ufffd")?x:t});
}
export function parseCsv(text:string,sep=","){
 const out:string[][]=[];let row:string[]=[],f="",q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
  else if(c==='"')q=true;else if(c===sep){row.push(f);f=""}else if(c==="\n"){row.push(f);out.push(row);row=[];f=""}else if(c!=="\r")f+=c}
 if(f||row.length){row.push(f);out.push(row)}
 return out;
}
const MONTHS=["jan","fev feb","mar","abr apr","mai may","jun","jul","ago aug","set sep","out oct","nov","dez dec"];
const serialDay=(n:number)=>n<36526||n>73050?null:new Date(Date.UTC(1899,11,30)+Math.floor(n)*864e5).toISOString().slice(0,10);
/** 05-10-2026, 05/10/2026, 2026-10-05, "5 out 2026" ou o número de dias do Excel (46357). */
export function toDay(v:unknown):string|null{
 const s=String(v??"").trim();let y=0,m=0,d=0,r:RegExpExecArray|null;
 if((r=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))){y=+r[1];m=+r[2];d=+r[3]}
 else if((r=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s))){d=+r[1];m=+r[2];y=+r[3]}
 else if(/^\d{5}(\.\d+)?$/.test(s))return serialDay(+s);
 else{const p=plain(s).replace(/\bde\b/g," "),a=/(\d{1,2}) +([a-z]{3})[a-z]* +(\d{4})/.exec(p),b=/([a-z]{3})[a-z]* +(\d{1,2}) +(\d{4})/.exec(p);
  const name=a?a[2]:b?b[1]:"";m=name?MONTHS.findIndex(x=>x.split(" ").includes(name))+1:0;d=a?+a[1]:b?+b[2]:0;y=a?+a[3]:b?+b[3]:0}
 if(y<2000||m<1||m>12||d<1||d>31)return null;
 return `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
}
function oneDay(days:(string|null)[],what:string){
 const all=[...new Set(days.filter(Boolean) as string[])].sort();
 if(!all.length)throw new AuditFileError(`${what} não tem nenhuma linha com data.`);
 if(all.length>1)throw new AuditFileError(`${what} tem ${all.length} dias (de ${dayPt(all[0])} a ${dayPt(all[all.length-1])}). Exporta um dia de cada vez.`);
 return all[0];
}
const empty=(r:string[])=>r.every(c=>!c.trim());
type Cell=string|number;
/** Primeira folha de um .xlsx: cada linha é uma lista de células, na coluna em que estão. */
function sheet(bytes:Uint8Array):Cell[][]{
 let z:Record<string,Uint8Array>,size=0;
 try{z=unzipSync(bytes,{filter:f=>{if(!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name))return false;size+=f.originalSize;if(size>60_000_000)throw new AuditFileError("Este ficheiro Excel é demasiado grande.");return true}})}
 catch(e){if(e instanceof AuditFileError)throw e;throw new AuditFileError("Não foi possível abrir este ficheiro Excel. Exporta-o outra vez.")}
 const first=Object.keys(z).filter(k=>k.includes("/sheet")).sort((a,b)=>parseInt(a.replace(/\D/g,""))-parseInt(b.replace(/\D/g,"")))[0];
 if(!first)throw new AuditFileError("Este ficheiro Excel não tem nenhuma folha.");
 const texts=(x:string)=>strip([...x.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>m[1]).join(""));
 const shared=z["xl/sharedStrings.xml"]?[...strFromU8(z["xl/sharedStrings.xml"]).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m=>texts(m[1])):[];
 const out:Cell[][]=[];
 for(const r of strFromU8(z[first]).matchAll(/<(?:\w+:)?row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)){const row:Cell[]=[];
  for(const c of (r[1]||"").matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){
   const at=/\sr="([A-Z]{1,3})\d+"/.exec(c[1]||"")?.[1],type=/\st="(\w+)"/.exec(c[1]||"")?.[1]||"n",v=/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2]||"")?.[1];
   const i=at?[...at].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1:row.length;
   while(row.length<i)row.push("");
   row[i]=type==="inlineStr"?texts(c[2]||""):v===undefined?"":type==="s"?shared[+v]??"":type==="n"&&Number.isFinite(+v)?+v:strip(v)}
  out.push(row)}
 return out;
}
/** Números inteiros (reservas, dias) ficam como estão; os outros são valores com cêntimos. */
const asText=(c:Cell|undefined)=>typeof c==="number"?Number.isInteger(c)?String(c):c.toFixed(2):(c??"").trim();
const clock=(n:number)=>{const s=Math.round((n%1)*86400)%86400;return [s/3600,s/60%60,s%60].map(x=>String(Math.floor(x)).padStart(2,"0")).join(":")};
const sum=(a:{cents:number}[])=>a.reduce((n,x)=>n+x.cents,0);

function diary(text:string):Parsed{
 const rows:MoveRow[]=[],declared:Declared={methods:{},users:{}},id=numbered("m");let head:string[]|null=null,block="";
 for(const r of parseCsv(text)){
  if(empty(r)){head=null;block="";continue}
  if(!head){head=r;block=r.includes("UserCode")&&r.includes("uAmount")?"moves":r.includes("Group22")?"totals":"";continue}
  const h=head,get=(n:string)=>{const i=h.indexOf(n);return i<0?"":(r[i]??"").trim()};
  if(block==="totals"){const c=toCents(get("Textbox161"));if(get("Group22")&&c!==null)declared.methods[get("Group22")]=c}
  else if(block==="moves"){const cents=toCents(get("uAmount")),day=toDay(get("BookingDate"));if(cents===null||!day)continue;
   const user=get("UserCode"),method=get("Group4"),time=get("CreatedOn"),room=get("Room"),cashbox=get("CashboxCode"),total=toCents(get("Textbox108"));
   if(total!==null)declared.users[user]=total;
   rows.push({id:id([day,user,time,method,cents,cashbox,room]),day,user,method,methodName:get("Description"),time,doc:get("Textbox70"),docDay:toDay(get("DocDate")),room,guest:get("NAME1"),cents,cashbox,reason:get("Reason").replace(/^Cancelamento:\s*/,"")})}
 }
 if(!rows.length)throw new AuditFileError("Este ficheiro parece um diário de caixa, mas não tem movimentos.");
 return {kind:"diary",day:oneDay(rows.map(r=>r.day),"O diário de caixa"),cents:sum(rows),rows,declared};
}
/** O mesmo diário em .xlsx: a folha como se imprime, com um bloco por utilizador e, dentro dele, um por meio de pagamento. */
function diarySheet(t:Cell[][]):Parsed{
 const rows:MoveRow[]=[],declared:Declared={methods:{},users:{}},id=numbered("m");
 let col:Record<"day"|"time"|"doc"|"docDay"|"room"|"guest"|"user"|"cashbox",number>|null=null,totals=-1,user="",method="",methodName="";
 for(const r of t){
  const text=r.map(asText),a=text[0]||"",filled=text.filter(Boolean).length;
  if(!filled)continue;
  // Resumo do topo: código do meio de pagamento e total.
  if(text.includes("Descrição")&&text.includes("Valor")){totals=text.indexOf("Valor");continue}
  if(totals>=0){const v=r[totals];if(a==="Total"||typeof v!=="number")totals=-1;else{declared.methods[a]=toCents(v)!;continue}}
  // Os recibos aplicados em contas correntes não são movimentos de caixa.
  if(/^(Pagamentos|Recebimentos) Aplicados/i.test(a)){col=null;continue}
  if(/^Utilizador:/.test(a)){user=a.slice(11).trim();col=null;method="";continue}
  if(a==="Data"){col=text.includes("Hora")&&text.includes("Caixa")?{day:0,time:text.indexOf("Hora"),doc:text.indexOf("Documento"),docDay:text.indexOf("Data",1),room:text.indexOf("Quarto"),guest:text.indexOf("Nome"),user:text.indexOf("Utilizador"),cashbox:text.indexOf("Caixa")}:null;continue}
  if(!col)continue;
  const c=col,get=(i:number)=>i<0?"":text[i]||"";
  if(a&&typeof r[0]==="string"&&!toDay(a)){if(get(c.time)&&filled===2){method=a;methodName=get(c.time)}continue}
  if(!a){
   const note=text.find(x=>/^Cancelamento:/.test(x)),total=text.indexOf(`Total (${user})`);
   if(note&&rows.length)rows[rows.length-1].reason=note.replace(/^Cancelamento:\s*/,"");
   else if(total>=0){const v=r.slice(total+1).find(x=>typeof x==="number");if(v!==undefined)declared.users[user]=toCents(v)!}
   continue}
  const day=toDay(a),value=r.slice(c.guest+1,c.user).find(x=>typeof x==="number"),cents=toCents(value),at=r[c.time];
  if(!day||cents===null)continue;
  const who=get(c.user)||user,time=typeof at==="number"?clock(at):get(c.time),room=get(c.room),cashbox=get(c.cashbox);
  rows.push({id:id([day,who,time,method,cents,cashbox,room]),day,user:who,method,methodName,time,doc:get(c.doc),docDay:toDay(get(c.docDay)),room,guest:get(c.guest),cents,cashbox,reason:""});
 }
 if(!rows.length)throw new AuditFileError("Este ficheiro parece um diário de caixa, mas não tem movimentos.");
 const day=oneDay(rows.map(r=>r.day),"O diário de caixa"),want=Object.values(declared.methods).reduce((n,c)=>n+c,0);
 // Se a folha mudar de formato, é melhor recusar do que guardar um dia incompleto.
 if(Object.keys(declared.methods).length&&want!==sum(rows))throw new AuditFileError("Os movimentos deste diário não somam o total que ele próprio indica. Exporta-o outra vez.");
 return {kind:"diary",day,cents:sum(rows),rows,declared};
}
/** O dia mais frequente numa coluna e quantas linhas o têm. */
function mode(a:(string|null)[]):[string,number]{const m=new Map<string,number>();for(const x of a)if(x)m.set(x,(m.get(x)||0)+1);return [...m].sort((x,y)=>y[1]-x[1])[0]||["",0]}
const SHEET_HEAD:Record<string,string>={"complexo":"housetypedescription","reserva":"resno","apar quarto":"room","nome do cliente":"guestname","check in":"globalcheckin","check out":"globalcheckout","data do doc":"invoicedate","documentos":"invoiceno_formatted","valor fatura":"amount_total","modo pagamento":"bookingcode"};
function invoices(t:string[][]):Parsed{
 const head=(t[0]||[]).map(c=>c.trim().replace(/\d+$/,"").toLowerCase()),col=(n:string)=>head.indexOf(n);
 const ix={house:col("housetypedescription"),resno:col("resno"),room:col("room"),guest:col("guestname"),ci:col("globalcheckin"),co:col("globalcheckout"),day:col("invoicedate"),doc:col("invoiceno_formatted"),cents:col("amount_total"),method:col("bookingcode")};
 if(ix.doc<0||ix.cents<0||ix.resno<0||ix.day<0)throw new AuditFileError("Faltam colunas neste relatório de faturas.");
 const id=numbered("f"),get=(r:string[],i:number)=>i<0?"":(r[i]??"").trim();
 const all=t.slice(1).filter(r=>!empty(r)&&get(r,ix.resno)).map(r=>({doc:get(r,ix.doc),docDay:toDay(get(r,ix.day)),resno:get(r,ix.resno),house:get(r,ix.house),room:get(r,ix.room),guest:get(r,ix.guest),checkin:toDay(get(r,ix.ci)),checkout:toDay(get(r,ix.co)),cents:toCents(get(r,ix.cents))??0,method:get(r,ix.method)}));
 if(!all.length)throw new AuditFileError("O relatório de faturas não tem linhas.");
 // Reservas ainda sem fatura vêm com o documento vazio e a data 01/01/1900.
 const rows:InvoiceRow[]=all.filter(r=>r.doc&&r.docDay).map(r=>({...r,docDay:r.docDay!,id:id([r.doc,r.resno,r.room,r.method,r.cents])}));
 const days=new Set(rows.map(r=>r.docDay));
 if(rows.length===all.length&&days.size===1)return {kind:"invoices",day:rows[0].docDay,cents:sum(rows),rows};
 const out=mode(all.map(r=>r.checkout)),into=mode(all.map(r=>r.checkin));
 if(Math.max(out[1],into[1])<all.length*.9)throw new AuditFileError("Este relatório de faturas mistura vários dias. Exporta-o por data da fatura, um dia de cada vez.");
 return out[1]>=into[1]?{kind:"invoices_checkout",day:out[0],cents:sum(rows),rows}:{kind:"invoices_checkin",day:into[0],cents:sum(rows),rows};
}
const ENT:Record<string,string>={nbsp:" ",amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
const strip=(s:string)=>s.replace(/<[^>]+>/g,"").replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d)).replace(/&([a-z]+);/gi,(m,n)=>ENT[n.toLowerCase()]??m).trim();
/** Lista de reservas: um .xls que na verdade é uma tabela HTML, com uma linha por quarto. */
function stays(html:string):Parsed{
 const t=html.split(/<tr[^>]*>/i).slice(1).map(tr=>[...tr.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(m=>strip(m[1]))),head=t[0]||[],col=(n:string)=>head.indexOf(n);
 const ix={resno:col("Reservation number"),ci:col("Check-In"),co:col("Check-Out"),unit:col("Unit"),guest:col("Guest"),agency:col("Agency"),market:col("Market"),voucher:col("Voucher"),pax:col("Pax"),total:col("Total Price"),status:col("Status")};
 if(ix.resno<0||ix.ci<0||ix.co<0||ix.total<0||ix.status<0)throw new AuditFileError("Faltam colunas nesta lista de reservas.");
 const id=numbered("r"),get=(r:string[],i:number)=>i<0?"":(r[i]??"").trim();
 const rows:StayRow[]=t.slice(1).filter(r=>get(r,ix.resno)).map(r=>{const resno=get(r,ix.resno),unit=get(r,ix.unit),agency=get(r,ix.agency),guest=get(r,ix.guest);
  // O voucher traz "código - número da reserva na Booking" (10 algarismos).
  const ref=/booking/i.test(agency)?(/(\d{10})(?!\d)/.exec(get(r,ix.voucher))||[])[1]||"":"";
  return {id:id([resno,unit,guest]),resno,unit,guest,agency,market:get(r,ix.market),ref,pax:parseInt(get(r,ix.pax))||0,checkin:toDay(get(r,ix.ci)),checkout:toDay(get(r,ix.co)),cents:toCents(get(r,ix.total))??0,status:get(r,ix.status)}});
 if(!rows.length)throw new AuditFileError("A lista de reservas não tem linhas.");
 const out=mode(rows.map(r=>r.checkout)),into=mode(rows.map(r=>r.checkin));
 return out[1]>=into[1]?{kind:"checkouts",day:out[0],cents:sum(rows),rows}:{kind:"checkins",day:into[0],cents:sum(rows),rows};
}
/** Relatório de pagamentos da Booking (CSV). Os nomes das colunas mudam com o idioma da extranet, por isso procuram-se por palavras. */
function booking(t:string[][]):Parsed{
 for(let i=0;i<Math.min(t.length,30);i++){
  const h=t[i].map(plain),find=(...re:RegExp[])=>{for(const r of re){const k=h.findIndex(x=>r.test(x));if(k>=0)return k}return -1};
  const ref=find(/^(booking|reservation) (number|id|reference)$/,/^reference( number)?$/,/^numero (da|de) (reserva|referencia)/,/^(n|no|id) (da )?reserva/,/^referencia/),paid=find(/^(payout|payment|paid) (date|on)$/,/^data (do|de) (pagamento|payout|transferencia)/,/^pago em/),net=find(/^net( amount)?$/,/^(payout|payment) amount$/,/liquido/,/^valor (do|de) pagamento/),gross=find(/^gross/,/^(final |original )?amount$/,/bruto/,/^(valor|montante)( final)?$/);
  if(ref<0||(net<0&&gross<0))continue;
  if(paid<0)throw new AuditFileError("Este relatório da Booking não traz a data do pagamento. Exporta o relatório de pagamentos (Finanças › Pagamentos).");
  const type=find(/^(type|transaction type|tipo)/),pid=find(/^(payout|payment|batch) (id|number|reference)/,/^(id|identificador|referencia) (do|de) (pagamento|payout)/),ci=find(/check ?in|chegada|arrival/),co=find(/check ?out|partida|departure/),guest=find(/guest|booker|hospede|nome/),prop=find(/^(property|hotel|legal entity) ?(id|number)/,/^id (da|do) (propriedade|alojamento)/);
  const get=(r:string[],k:number)=>k<0?"":(r[k]??"").trim(),id=numbered("b"),rows:PayoutRow[]=[];
  for(const r of t.slice(i+1)){const n=(/(\d{10})(?!\d)/.exec(get(r,ref))||[])[1],day=toDay(get(r,paid));if(!n||!day||(type>=0&&/payout|transfer/i.test(get(r,type))&&!/reserv/i.test(get(r,type))))continue;
   const g=toCents(get(r,gross)),v=toCents(get(r,net)),payout=get(r,pid)||`${day}${prop>=0?" · "+get(r,prop):""}`;
   rows.push({id:id([payout,n,g,v]),payout,paidOn:day,ref:n,guest:get(r,guest),checkin:toDay(get(r,ci)),checkout:toDay(get(r,co)),gross:g,net:v})}
  if(!rows.length)throw new AuditFileError("O relatório da Booking não tem reservas pagas.");
  return {kind:"booking",day:rows.map(r=>r.paidOn).sort().pop()!,cents:rows.reduce((n,r)=>n+(r.net??r.gross??0),0),rows};
 }
 throw new AuditFileError("");
}
// Um extrato bancário cai aqui de propósito: não é lido nem guardado.
const UNKNOWN="Não reconheço este ficheiro. São aceites o diário de caixa, as faturas, as listas de reservas do PMS e o relatório de pagamentos da Booking.";
function parseSheet(cells:Cell[][]):Parsed{
 const t=cells.map(r=>Array.from(r,asText)),top=t.slice(0,60);
 if(top.some(r=>r.some(c=>/di[aá]rio de caixa/i.test(c)))&&top.some(r=>r.includes("Hora")&&r.includes("Caixa")))return diarySheet(cells);
 const h=top.findIndex(r=>r.includes("Reserva")&&r.includes("Documentos")&&r.includes("Valor Fatura"));
 if(h>=0)return invoices([t[h].map(c=>SHEET_HEAD[plain(c)]||""),...t.slice(h+1)]);
 if(top.some(r=>r.some(c=>/booking|reserv|refer/i.test(c))))try{return booking(t)}catch(e){if(!(e instanceof AuditFileError)||e.message)throw e}
 throw new AuditFileError(UNKNOWN);
}
export function parseAuditFile(bytes:Uint8Array):Parsed{
 if(bytes[0]===0x50&&bytes[1]===0x4b)return parseSheet(sheet(bytes));
 if(bytes[0]===0xd0&&bytes[1]===0xcf)throw new AuditFileError("Este ficheiro é um Excel antigo. Guarda-o em .xlsx ou .csv e importa outra vez.");
 const text=decode(bytes),start=text.slice(0,6000);
 if(/<table/i.test(start))return stays(text);
 if(/UserCode|Group22/.test(start))return diary(text);
 if(/InvoiceNo_formatted/i.test(start))return invoices(parseCsv(text));
 const line=text.split(/\r?\n/).find(l=>l.trim())||"",sep=[",",";","\t"].sort((a,b)=>line.split(b).length-line.split(a).length)[0];
 if(/booking|reserv|refer/i.test(start))try{return booking(parseCsv(/Ã/.test(line)?mend(text):text,sep))}catch(e){if(!(e instanceof AuditFileError)||e.message)throw e}
 throw new AuditFileError(UNKNOWN);
}
