/** Auditoria: tipos, regras e textos partilhados entre o servidor e o ecrã. Os valores andam sempre em cêntimos. */
export const GROUPS=["booking","transfer","card","cash","online","other"] as const;
export type Group=typeof GROUPS[number];
export const GROUP_LABEL:Record<Group,string>={booking:"Booking",transfer:"Transferência",card:"Cartão (TPA)",cash:"Dinheiro",online:"Pagamento online",other:"Outros"};
/** Como se prova cada meio de pagamento. */
export const GROUP_PROOF:Record<Group,string>={booking:"Relatório de pagamentos da Booking",transfer:"Confirmação de quem viu no banco",card:"Talões do terminal",cash:"Contagem da caixa",online:"Confirmação de quem viu o pagamento",other:"Confirmação à mão"};

export type AgencyKind="guest"|"booking"|"agency";
export const AGENCY_LABEL:Record<AgencyKind,string>={guest:"Paga o hóspede",booking:"Paga a Booking",agency:"Paga a agência"};
export type AgencyRule={kind:AgencyKind,days:number};
export type AuditSettings={version:number,methods:Record<string,Group>,agencies:Record<string,AgencyRule>,guestDays:number,agencyDays:number,/** Dias entre o check-out e o pagamento da Booking no banco. */bookingPayDays:number,/** Dias para uma transferência aparecer no banco. */transferDays:number,/** Taxa turística máxima, por pessoa e noite. */taxCents:number,/** Dias que as fotografias ficam depois de fechar o dia. */photoDays:number};
export const DEFAULT_SETTINGS:AuditSettings={version:0,methods:{TBBOOKING:"booking",TRFBANCO:"transfer",MB:"card",VISA:"card",MC:"card",AMEX:"card",MAESTRO:"card",CASH:"cash",STRIPE:"online"},agencies:{Booking:{kind:"booking",days:6}},guestDays:0,agencyDays:45,bookingPayDays:15,transferDays:5,taxCents:200,photoDays:90};
export const groupOf=(s:AuditSettings,method:string):Group=>s.methods[method]||"other";
export const agencyRule=(s:AuditSettings,agency:string):AgencyRule=>s.agencies[agency]||(agency?{kind:"agency",days:s.agencyDays}:{kind:"guest",days:s.guestDays});

export const FILE_KINDS=["diary","invoices","checkouts","booking","checkins","invoices_checkout","invoices_checkin"] as const;
export type FileKind=typeof FILE_KINDS[number];
export const FILE_LABEL:Record<FileKind,string>={diary:"Diário de caixa",invoices:"Faturas do dia",checkouts:"Lista de saídas",booking:"Pagamentos da Booking",checkins:"Lista de entradas",invoices_checkout:"Faturas das saídas",invoices_checkin:"Faturas das entradas"};
/** Os três ficheiros do PMS sem os quais o dia não fica completo. */
export const DAILY:FileKind[]=["diary","invoices","checkouts"];

/** ok: provado · confirm: falta uma pessoa confirmar · waiting: dentro do prazo · missing: sem prova. */
export type MoveState="ok"|"confirm"|"waiting"|"missing";
export const STATE_LABEL:Record<MoveState,string>={ok:"Provado",confirm:"Falta confirmar",waiting:"A aguardar",missing:"Sem prova"};
export type Move={id:string,day:string,user:string,method:string,methodName:string,group:Group,time:string,doc:string,docDay:string|null,room:string,guest:string,cents:number,cashbox:string,reason:string,resno:string,house:string,state:MoveState,/** Porquê, numa frase curta. */why:string,invoiced:boolean,checkedBy:string,slips:string[],/** O pagamento da Booking onde esta reserva aparece. `same`: o valor é o mesmo do PMS (null se o relatório não o traz). */match:{payout:string,paidOn:string,same:boolean|null}|null};
export type Slip={id:string,fileId:string,kind:"purchase"|"closing",day:string|null,terminal:string,terminalName:string,slipDay:string|null,time:string,cents:number|null,brand:string,last4:string,resno:string,purchases:number|null,status:"review"|"confirmed",dupOf:string|null,manual:boolean,moves:string[],matched:string,sentBy:string,sentAt:string,hasPhoto:boolean,pdf:boolean};
export type Issue={key:string,scope:"day"|"stay",type:string,level:"error"|"warn"|"info",day:string,due:string|null,resno:string,cashbox:string,user:string,cents:number,title:string,detail:string,note:string,noteBy:string};
export type Totals={total:number,ok:number,confirm:number,waiting:number,missing:number,count:number};
export type MethodLine=Totals&{group:Group,label:string};
export type CashLine={cashbox:string,expected:number,counted:number|null,note:string,by:string,at:string|null};
export type TpaLine={terminal:string,name:string,slips:number,cents:number,closing:number|null,closings:number};
export type DaySummary=Totals&{methods:MethodLine[],slipsNeeded:number,slipsHave:number,issues:number};
/** Pagamentos iguais em tudo o que o Resumo sabe filtrar, já somados. */
export type Cell={group:Group,cashbox:string,user:string,house:string,state:MoveState,cents:number,count:number};
/** O que se guarda de cada dia para o Resumo. Mudar DETAIL obriga a refazer as contas dos dias antigos quando forem pedidos. */
export const DETAIL=3;
export type DayDetail={v:number,cells:Cell[],cash:CashLine[],tpa:TpaLine[],/** Reservas encontradas nos pagamentos da Booking. */match:{payout:string,resno:string}[]};
export type PeriodDay={day:string,status:"open"|"closed",files:FileKind[],cells:Cell[],cash:CashLine[],tpa:TpaLine[]};
export type PeriodIssue=Issue&{house:string};
export type Billed={day:string,group:Group,house:string,cents:number};
/** Dias seguidos cobertos por relatórios importados. */
export type Span={from:string,until:string};
export type Period={from:string,to:string,/** Primeiro e último dia com ficheiros do PMS, em toda a Auditoria. */first:string,last:string,days:PeriodDay[],issues:PeriodIssue[],/** Há mais diferenças do que as enviadas. */more:boolean,payouts:Payout[],billed:Billed[],/** Talões por confirmar. */review:number,/** De que dia a que dia há pagamentos da Booking importados, por alojamento. Cada alojamento tem o seu relatório. */bookingHouses:Record<string,Span[]>,/** Caixas de cada terminal. */boxes:Record<string,string[]>,canEdit:boolean};
export const MAX_PERIOD=800;
export type FileInfo={kind:FileKind,name:string,rows:number,cents:number,by:string,at:string};
export type AuditDay={day:string,status:"open"|"closed",closedBy:string,closedAt:string|null,files:FileInfo[],summary:DaySummary,moves:Move[],slips:Slip[],issues:Issue[],waiting:Issue[],cash:CashLine[],tpa:TpaLine[],payouts:Payout[],log:{body:string,by:string,at:string}[],/** Até que dia há pagamentos da Booking importados. */bookingUntil:string,terminals:TerminalName[],canEdit:boolean,isAdmin:boolean};
export type TerminalName={id:string,name:string};
export type Payout={id:string,/** Alojamentos das reservas deste pagamento, quando já se conhecem. */house:string,paidOn:string,lines:number,gross:number,net:number,confirmedBy:string,/** Reservas deste pagamento já encontradas no PMS. */matched:number};
/** Uma reserva dentro de um pagamento da Booking; `pms` é o que o PMS tem recebido dela, null se ainda não tem nada. */
export type PayoutItem={ref:string,guest:string,checkin:string|null,checkout:string|null,cents:number,total:number,resno:string,pms:number|null};
export type DayRow={day:string,status:"open"|"closed",summary:DaySummary|null,files:FileKind[]};
export type SentFile={id:string,at:string,status:"reading"|"done"|"failed",error:string,pdf:boolean,slips:Slip[]};

export const euro=(c:number)=>(c/100).toLocaleString("pt-PT",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"} as unknown as Intl.NumberFormatOptions).replace(/\u00a0/g," ")+" €";
export const dayPt=(iso:string|null)=>iso?iso.split("-").reverse().join("/"):"";
export const addDay=(iso:string,n:number)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export const nights=(a:string|null,b:string|null)=>a&&b?Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/864e5)):0;
export const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
/** "1 234,56", "1234,56", "1.234,56" ou "1234.56" em cêntimos. */
export function toCents(v:unknown):number|null{
 if(typeof v==="number")return Number.isFinite(v)?Math.round(v*100):null;
 let s=String(v??"").replace(/[^\d,.\-]/g,"");if(!/\d/.test(s))return null;
 const comma=s.lastIndexOf(","),dot=s.lastIndexOf(".");
 // O último separador só é decimal se tiver 1 ou 2 algarismos a seguir; senão é de milhares.
 const cut=Math.max(comma,dot),decimals=cut<0?0:s.length-cut-1,isDecimal=cut>=0&&decimals<=2;
 s=isDecimal?s.slice(0,cut).replace(/[.,]/g,"")+"."+s.slice(cut+1):s.replace(/[.,]/g,"");
 const n=Number(s);return Number.isFinite(n)?Math.round(n*100):null;
}
/** Notas e moedas, em cêntimos. */
export const COINS=[50000,20000,10000,5000,2000,1000,500,200,100,50,20,10,5,2,1];
/** O que ainda impede fechar o dia. O servidor usa a mesma lista, por isso o ecrã nunca promete um fecho que depois é recusado. */
export function closeBlockers(d:Pick<AuditDay,"files"|"issues"|"cash"|"slips">):string[]{
 const files=DAILY.filter(k=>!d.files.some(f=>f.kind===k)),left=d.issues.filter(i=>i.scope==="day"&&i.level!=="info"&&!i.note).length,boxes=d.cash.filter(c=>c.counted===null).length,review=d.slips.filter(s=>s.status==="review"&&!s.dupOf).length;
 return [files.length&&`importar ${files.map(k=>FILE_LABEL[k].toLowerCase()).join(", ")}`,left&&`resolver ou justificar ${plural(left,"diferença","diferenças")}`,boxes&&`contar ${plural(boxes,"caixa","caixas")}`,review&&`confirmar ${plural(review,"talão","talões")}`].filter(Boolean) as string[];
}
