import {BRAND} from "./email";
import {waPhone,type Channel,type Content,type MsgLang,type VarKey} from "./messaging";
import type {SiteText} from "./site";

/** Tudo o que uma mensagem pode mostrar sobre a reserva. Numa campanha só há nome e apelido. */
export type Ctx={nome:string,apelido:string,booking?:{property:string,city:string,address:string,phone:string,email:string,arrival:string,departure:string,inAt:string,outAt:string,nights:number,people:number,rooms:string[],number:number,
 general:string,codes:{room:string,code:string}[],checkinUrl:string,/** Vazio quando já está feito. */checkinPending:boolean,guideUrl:string,reviewUrl:string,mapsUrl:string}};
const LOCALE:Record<MsgLang,string>={pt:"pt-PT",en:"en-GB",es:"es-ES",fr:"fr-FR"};
export const L:Record<MsgLang,Record<"stay"|"in"|"out"|"from"|"until"|"rooms"|"room"|"people"|"address"|"number"|"codes"|"entrance"|"checkin"|"guide"|"review"|"maps"|"open"|"why"|"whyList"|"unsubscribe"|"questions",string>>={
 pt:{stay:"A tua reserva",in:"Entrada",out:"Saída",from:"a partir das",until:"até às",rooms:"Quartos",room:"Quarto",people:"Pessoas",address:"Morada",number:"Reserva n.º",codes:"Códigos de acesso",entrance:"Entrada",checkin:"Fazer o check-in online",guide:"Ver o livro de informações",review:"Deixar uma avaliação",maps:"Ver no mapa",open:"Saber mais",why:"Recebeste este email por causa da tua reserva",whyList:"Recebeste este email porque és cliente ou contacto da Umbral.",unsubscribe:"Não quero receber mais",questions:"Dúvidas? Fala connosco:"},
 en:{stay:"Your booking",in:"Arrival",out:"Departure",from:"from",until:"until",rooms:"Rooms",room:"Room",people:"Guests",address:"Address",number:"Booking no.",codes:"Access codes",entrance:"Entrance",checkin:"Complete online check-in",guide:"Open the guest guide",review:"Leave a review",maps:"View on map",open:"Find out more",why:"You received this email because of your booking",whyList:"You received this email because you are a guest or contact of Umbral.",unsubscribe:"Unsubscribe",questions:"Questions? Get in touch:"},
 es:{stay:"Tu reserva",in:"Entrada",out:"Salida",from:"a partir de las",until:"hasta las",rooms:"Habitaciones",room:"Habitación",people:"Personas",address:"Dirección",number:"Reserva n.º",codes:"Códigos de acceso",entrance:"Entrada",checkin:"Hacer el check-in online",guide:"Ver la guía del huésped",review:"Dejar una reseña",maps:"Ver en el mapa",open:"Saber más",why:"Recibes este correo por tu reserva",whyList:"Recibes este correo porque eres cliente o contacto de Umbral.",unsubscribe:"No quiero recibir más",questions:"¿Dudas? Escríbenos o llámanos:"},
 fr:{stay:"Votre réservation",in:"Arrivée",out:"Départ",from:"à partir de",until:"jusqu'à",rooms:"Chambres",room:"Chambre",people:"Personnes",address:"Adresse",number:"Réservation n°",codes:"Codes d'accès",entrance:"Entrée",checkin:"Faire l'enregistrement en ligne",guide:"Voir le guide du séjour",review:"Laisser un avis",maps:"Voir sur la carte",open:"En savoir plus",why:"Vous recevez cet e-mail en raison de votre réservation",whyList:"Vous recevez cet e-mail car vous êtes client ou contact d'Umbral.",unsubscribe:"Se désinscrire",questions:"Une question ? Contactez-nous :"},
};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]!);
const day=(iso:string,l:MsgLang)=>new Date(iso+"T00:00:00Z").toLocaleDateString(LOCALE[l],{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
const say=(t:SiteText,l:MsgLang)=>t[l].trim()||t.pt.trim();
const codeLines=(b:NonNullable<Ctx["booking"]>,l:MsgLang)=>[...(b.general?[`${L[l].entrance}: ${b.general}`]:[]),...b.codes.map(c=>`${L[l].room} ${c.room}: ${c.code}`)];
function values(c:Ctx,l:MsgLang):Record<VarKey,string>{
 const b=c.booking;
 return {nome:c.nome,apelido:c.apelido,alojamento:b?.property||"",localidade:b?.city||"",morada:b?.address||"",checkin:b?day(b.arrival,l):"",hora_checkin:b?.inAt||"",checkout:b?day(b.departure,l):"",hora_checkout:b?.outAt||"",noites:b?String(b.nights):"",pessoas:b?String(b.people):"",quartos:b?.rooms.join(", ")||"",reserva:b?String(b.number):"",telefone:b?.phone||"",email:b?.email||"",codigos:b?codeLines(b,l).join("\n"):"",link_checkin:b?.checkinUrl||"",link_guia:b?.guideUrl||"",link_avaliacao:b?.reviewUrl||"",link_mapa:b?.mapsUrl||""};
}
const fill=(t:string,v:Record<string,string>)=>t.replace(/\{([a-z_]+)\}/g,(m,k)=>k in v?v[k]:m);
/** Sem nome, «Olá {nome},» fica «Olá,». */
const greet=(t:string,c:Ctx)=>c.nome?t:t.replace(/ ?\{nome\}/g,"");
function button(c:Content,ctx:Ctx,l:MsgLang){
 const b=ctx.booking,kind=c.button;
 const url=kind==="url"?c.buttonUrl:kind==="checkin"?(b?.checkinPending?b.checkinUrl:""):kind==="guide"?b?.guideUrl||"":kind==="review"?b?.reviewUrl||"":kind==="maps"?b?.mapsUrl||"":"";
 return url?{url,label:say(c.buttonLabel,l)||(kind==="url"?L[l].open:kind==="none"?"":L[l][kind])}:null;
}
const HEAD="'Montserrat',Arial,Helvetica,sans-serif",BODY="'Inter',Arial,Helvetica,sans-serif";
/** Texto simples para HTML: parágrafos, listas com «- », **negrito** e endereços. Tudo escapado. */
function rich(text:string){
 const inline=(s:string)=>esc(s).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/https:\/\/[^\s<]+/g,u=>`<a href="${u}" style="color:${BRAND.navy}">${u}</a>`);
 return text.split(/\n{2,}/).filter(x=>x.trim()).map(block=>{const lines=block.split("\n");
  return lines.every(x=>x.startsWith("- "))?`<ul style="margin:0 0 18px;padding-left:20px;font-size:15px;line-height:1.65;color:${BRAND.ink}">${lines.map(x=>`<li style="margin:0 0 4px">${inline(x.slice(2))}</li>`).join("")}</ul>`:`<p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:${BRAND.ink}">${lines.map(inline).join("<br>")}</p>`}).join("");
}
export type Rendered={subject:string,html:string,text:string};
export function renderMessage(channel:Channel,c:Content,l:MsgLang,ctx:Ctx,o:{logo:string,unsubscribeUrl?:string}):Rendered{
 const v=values(ctx,l),b=ctx.booking,t=L[l],get=(x:SiteText)=>fill(greet(say(x,l),ctx),v).trim();
 const subject=get(c.subject).replace(/\s+/g," "),title=get(c.title),body=get(c.body),cta=button(c,ctx,l);
 const info:[string,string][]=b&&c.summary?[[t.in,`${day(b.arrival,l)}, ${t.from} ${b.inAt}`],[t.out,`${day(b.departure,l)}, ${t.until} ${b.outAt}`],[t.rooms,b.rooms.join(", ")],[t.people,String(b.people)],[t.address,b.address],[t.number,String(b.number)]].filter((x):x is [string,string]=>!!x[1]):[];
 const codes=b&&c.codes?codeLines(b,l):[];
 if(channel==="whatsapp"){
  const text=[title&&`*${title}*`,body.replace(/\*\*(.+?)\*\*/g,"*$1*"),info.length&&info.map(([k,x])=>`${k}: ${x}`).join("\n"),codes.length&&`*${t.codes}*\n${codes.join("\n")}`,cta&&`${cta.label}: ${cta.url}`].filter(Boolean).join("\n\n");
  return {subject:"",html:"",text};
 }
 const contact=b?[b.phone,b.email].filter(Boolean).join(" · "):"",why=b?`${t.why}${b.property?` (${b.property})`:""}.`:t.whyList;
 const cell=(i:number)=>i?"border-top:1px solid #ececec;":"";
 const table=info.length?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.line};border-radius:12px;border-collapse:separate;margin:4px 0 24px">${info.map(([k,x],i)=>`<tr><td style="padding:12px 16px;width:32%;vertical-align:top;font-size:13px;color:${BRAND.gray};${cell(i)}">${esc(k)}</td><td style="padding:12px 16px;font-family:${HEAD};font-size:14px;font-weight:600;color:${BRAND.navy};${cell(i)}">${esc(x)}</td></tr>`).join("")}</table>`:"";
 const keys=codes.length?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px"><tr><td style="background:${BRAND.turquoiseSoft};border:1px solid #bfe6e8;border-radius:12px;padding:18px 20px"><div style="font-family:${HEAD};font-size:12px;font-weight:700;letter-spacing:.6px;color:${BRAND.navy};margin:0 0 8px">${esc(t.codes)}</div>${codes.map(x=>{const i=x.lastIndexOf(": ");return `<div style="font-size:15px;line-height:1.9;color:${BRAND.ink}">${esc(x.slice(0,i))}: <strong style="font-family:${HEAD};font-size:19px;letter-spacing:1.5px;color:${BRAND.navy}">${esc(x.slice(i+2))}</strong></div>`}).join("")}</td></tr></table>`:"";
 const go=cta?`<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 22px"><tr><td style="border-radius:999px;background:${BRAND.navy}"><a href="${esc(cta.url)}" style="display:inline-block;padding:14px 28px;font-family:${HEAD};font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px">${esc(cta.label)}</a></td></tr></table>`:"";
 const html=`<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Montserrat:wght@600;700&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${BRAND.paper};font-family:${BODY};color:${BRAND.ink};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.paper}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${BRAND.line};border-radius:16px;overflow:hidden">
<tr><td style="background:${BRAND.coral};padding:24px 32px"><img src="${esc(o.logo)}" width="150" height="30" alt="UMBRAL" style="display:block;width:150px;height:30px;border:0;color:#ffffff;font-family:${HEAD};font-size:20px;font-weight:700"></td></tr>
<tr><td style="padding:32px 32px 14px">${b?`<div style="font-family:${HEAD};font-size:13px;font-weight:600;color:${BRAND.gray};margin:0 0 8px">${esc(b.property)}</div>`:""}${title?`<h1 style="margin:0 0 16px;font-family:${HEAD};font-size:24px;line-height:1.3;font-weight:700;color:${BRAND.navy}">${esc(title)}</h1>`:""}${rich(body)}${keys}${table}${go}</td></tr>
<tr><td style="padding:18px 32px 24px;background:${BRAND.paper};border-top:1px solid ${BRAND.line};font-size:12.5px;line-height:1.6;color:#6b6b6b">${contact?`<div style="margin:0 0 6px;color:${BRAND.ink}">${esc(t.questions)} ${esc(contact)}</div>`:""}${esc(why)}${o.unsubscribeUrl?` <a href="${esc(o.unsubscribeUrl)}" style="color:#6b6b6b">${esc(t.unsubscribe)}</a>`:""}</td></tr>
</table></td></tr></table></body></html>`;
 const text=[title,body.replace(/\*\*(.+?)\*\*/g,"$1"),codes.length&&`${t.codes}\n${codes.join("\n")}`,info.map(([k,x])=>`${k}: ${x}`).join("\n"),cta&&`${cta.label}: ${cta.url}`,"—",contact&&`${t.questions} ${contact}`,why+(o.unsubscribeUrl?`\n${t.unsubscribe}: ${o.unsubscribeUrl}`:"")].filter(Boolean).join("\n\n");
 return {subject,html,text};
}
/** O mesmo contexto com os códigos ocultos, para o texto que fica no histórico. */
export const hideCodes=(c:Ctx):Ctx=>c.booking?{...c,booking:{...c.booking,general:c.booking.general&&"••••",codes:c.booking.codes.map(x=>({...x,code:"••••"})),checkinUrl:c.booking.checkinUrl&&"[link pessoal]"}}:c;
export const waLink=(phone:string,text:string)=>`https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;
/** Reserva inventada, para pré-visualizar modelos e enviar testes. */
export function sampleCtx(origin:string,booking=true):Ctx{
 const d=(n:number)=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 return {nome:"Maria",apelido:"Exemplo",...(booking?{booking:{property:"Alojamento Exemplo",city:"Albufeira",address:"Rua do Exemplo, 12, Albufeira",phone:"+351 289 000 000",email:"reservas@exemplo.pt",arrival:d(2),departure:d(6),inAt:"15:00",outAt:"11:00",nights:4,people:2,rooms:["204"],number:1234,general:"1234#",codes:[{room:"204",code:"5678"}],checkinUrl:`${origin}/checkin/exemplo`,checkinPending:true,guideUrl:`${origin}/alojamento/livro-de-informacoes/exemplo`,reviewUrl:"https://g.page/r/exemplo",mapsUrl:"https://www.google.com/maps"}}:{})};
}
