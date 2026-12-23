import {z} from "zod";
/** Reservas → Comunicação: tipos e regras partilhados pelo servidor e pelo ecrã. */
export const CHANNELS_IN=["whatsapp","email","instagram","facebook","chat","form"] as const;
export type InChannel=typeof CHANNELS_IN[number];
export const CHANNEL_NAME:Record<InChannel,string>={whatsapp:"WhatsApp",email:"Email",instagram:"Instagram",facebook:"Facebook",chat:"Chat do site",form:"Formulário do site"};
export const THREAD_STATUS=["open","waiting","done"] as const;
export type ThreadStatus=typeof THREAD_STATUS[number];
export const STATUS_NAME:Record<ThreadStatus,string>={open:"Por responder",waiting:"A aguardar cliente",done:"Resolvida"};
export const VIEWS=["open","mine","waiting","done","auto"] as const;
export type View=typeof VIEWS[number];
export const VIEW_NAME:Record<View,string>={open:"Por responder",mine:"Minhas",waiting:"A aguardar",done:"Resolvidas",auto:"Automáticos"};

export type Attachment={name:string,type:string,size:number,/** Referência do ficheiro no canal; nunca segue para o ecrã. */ref?:string,index:number};
export type Thread={id:string,channel:InChannel,name:string,email:string,phone:string,handle:string,subject:string,status:ThreadStatus,auto:boolean,unread:number,assignee:string,assigneeName:string,propertyId:string,property:string,guestId:string,leadId:string,channelId:string,poleId:string,/** Equipa escolhida à mão; vazio: a que resulta do alojamento ou do canal. */teamId:string,/** Equipas responsáveis neste momento. */teams:string[],preview:string,lastDir:string,lastAt:string,lastInAt:string|null};
export type Message={id:string,dir:"in"|"out"|"note",body:string,attachments:Attachment[],author:string,status:string,error:string,at:string};
export type GuestInfo={id:string,name:string,stays:number,next:{number:number,property:string,arrival:string,departure:string}|null,last:{property:string,departure:string}|null};
export type Reply={id:string,title:string,body:string};
export const KINDS=["whatsapp","email","meta","chat"] as const;
export type Kind=typeof KINDS[number];
export const KIND_NAME:Record<Kind,string>={whatsapp:"WhatsApp",email:"Email",meta:"Instagram e Facebook",chat:"Chat do site"};
/** Um número, uma caixa de email ou uma página ligada ao Hub. Pode haver vários de cada. */
export type ChannelState={id:string,kind:Kind,name:string,enabled:boolean,ready:boolean,config:Record<string,string>,teamIds:string[],propertyId:string,okAt:string|null,error:string,/** Já tem conversas: pode desligar-se, mas não apagar-se. */used:boolean};
export type Pole={id:string,name:string};
export type DeskTeam={id:string,poleId:string,name:string,all:boolean,propertyIds:string[],memberIds:string[],emails:string[]};
export type DeskState={poles:Pole[],teams:(Omit<DeskTeam,"emails">&{covers:string[]})[],properties:{id:string,name:string,city:string,poleId:string}[],people:{id:string,name:string,role:string,/** Pode abrir a Comunicação. */access:boolean,/** Alojamentos a que a conta está limitada, ou null. */only:string[]|null}[]};
/** Nome que a equipa reconhece: "Algarve", ou o próprio número ou endereço. */
export const channelLabel=(c:Pick<ChannelState,"kind"|"name"|"config">)=>c.name||c.config.number||c.config.address||c.config.name||KIND_NAME[c.kind];
export type ThreadList={threads:Thread[],counts:Record<View,number>,more:boolean};
export type Boot={me:string,canEdit:boolean,canLead:boolean,isAdmin:boolean,team:{email:string,name:string}[],properties:{id:string,name:string,poleId:string}[],poles:Pole[],teams:{id:string,name:string,poleId:string,emails:string[],mine:boolean}[],/** Vê as conversas de mais do que uma equipa. */wide:boolean,replies:Reply[],channels:ChannelState[]};

const id=z.string().min(1).max(80);
export const listSchema=z.object({view:z.enum(VIEWS).default("open"),channel:z.enum(["",...CHANNELS_IN]).default(""),account:z.string().max(80).default(""),team:z.string().max(90).default(""),query:z.string().trim().max(120).default(""),limit:z.number().int().min(1).max(200).default(40)});
export const patchSchema=z.object({id,status:z.enum(THREAD_STATUS).optional(),assignee:z.string().max(180).optional(),propertyId:z.string().max(80).optional(),teamId:z.string().max(80).optional(),auto:z.boolean().optional(),unread:z.boolean().optional()});
export const sendSchema=z.object({id:z.string().uuid(),threadId:id,body:z.string().trim().min(1,"Escreve a mensagem.").max(20000),note:z.boolean().default(false)});
export const replySchema=z.object({id:z.string().uuid(),title:z.string().trim().min(1,"Dá um nome à resposta.").max(80),body:z.string().trim().min(1,"Escreve o texto da resposta.").max(4000)});
const host=z.string().trim().toLowerCase().max(200).regex(/^(?=.*[a-z])[a-z0-9-]+(\.[a-z0-9-]+)+$/,"Escreve o servidor sem https://, por exemplo mail.byumbral.com."),digits=(m:string)=>z.string().trim().regex(/^\d{5,25}$/,m);
const teamIds=z.array(id).max(100).default([]),place={id,name:z.string().trim().max(60).default(""),teamIds,propertyId:z.string().max(80).default("")};
/** Só nome, equipas e alojamento: não mexe na ligação nem a volta a testar. */
export const placeSchema=z.object(place);
export const channelSchema=z.discriminatedUnion("kind",[
 z.object({...place,kind:z.literal("email"),address:z.string().trim().toLowerCase().max(180).email("Introduz um email válido."),fromName:z.string().trim().max(80).default(""),user:z.string().trim().max(180).default(""),password:z.string().max(300).default(""),imapHost:host,smtpHost:host,smtpPort:z.enum(["465","587"]).default("465"),signature:z.string().trim().max(1500).default("")}),
 z.object({...place,kind:z.literal("whatsapp"),/** "360dialog": parceiro da Meta que deixa o mesmo número trabalhar no Hub e na app do telemóvel. "meta": ligação direta, só no Hub. */via:z.enum(["meta","360dialog"]).default("meta"),/** Aproveita o token e o segredo de outro número da mesma app. */from:z.string().max(80).default(""),phoneId:z.string().trim().max(30).default(""),wabaId:z.string().trim().max(30).default(""),token:z.string().trim().max(1000).default(""),appSecret:z.string().trim().max(200).default("")}),
 z.object({...place,kind:z.literal("meta"),from:z.string().max(80).default(""),pageId:digits("O identificador da página só tem algarismos."),token:z.string().trim().max(1000).default(""),appSecret:z.string().trim().max(200).default("")}),
 z.object({...place,kind:z.literal("chat"),enabled:z.boolean(),from:z.string().regex(/^\d\d:\d\d$/).default("09:00"),to:z.string().regex(/^\d\d:\d\d$/).default("20:00")}),
]).superRefine((v,ctx)=>{
 if(v.kind!=="whatsapp"||v.via!=="meta")return;
 for(const [k,m] of [["phoneId","O identificador do número só tem algarismos."],["wabaId","O identificador da conta WhatsApp só tem algarismos."]] as const)if(!/^\d{5,25}$/.test(v[k]))ctx.addIssue({code:"custom",path:[k],message:m});
});
export type ChannelInput=z.infer<typeof channelSchema>;
export const deskSchema=z.discriminatedUnion("type",[
 z.object({type:z.literal("team"),id,poleId:z.string().max(80).default(""),name:z.string().trim().min(1,"Dá um nome à equipa.").max(80),all:z.boolean(),propertyIds:z.array(id).max(500).default([]),memberIds:z.array(id).max(300).default([]),channelIds:z.array(id).max(100).default([]),grant:z.boolean().default(false)}),
 z.object({type:z.literal("pole"),id,name:z.string().trim().min(1,"Dá um nome ao polo.").max(60),propertyIds:z.array(id).max(500).default([])}),
]).superRefine((v,ctx)=>{if(v.type==="team"&&!v.all&&!v.propertyIds.length)ctx.addIssue({code:"custom",path:["propertyIds"],message:"Escolhe pelo menos um alojamento, ou deixa a equipa com todos os do polo."})});

/** Até quando se pode responder em texto livre. A Meta fecha a conversa um tempo depois da última mensagem do cliente. */
export function replyWindow(t:Pick<Thread,"channel"|"lastInAt">,now=Date.now()):{open:boolean,until:number|null}{
 const hours=t.channel==="whatsapp"?24:t.channel==="instagram"||t.channel==="facebook"?168:0;if(!hours)return {open:true,until:null};
 const until=t.lastInAt?Date.parse(t.lastInAt)+hours*36e5:0;return {open:until>now,until};
}
/** Plataforma de onde vem um email reencaminhado (as respostas chegam ao hóspede pela própria plataforma). */
export const viaOf=(email:string)=>/booking\.com$/i.test(email)?"Booking.com":/airbnb\.com$/i.test(email)?"Airbnb":/expedia/i.test(email)?"Expedia":/trip\.com$/i.test(email)?"Trip.com":"";
/** Retira de um email a conversa anterior citada: só interessa o que foi escrito de novo. */
export function stripQuoted(text:string){
 const lines=text.replace(/\r\n?/g,"\n").split("\n");
 const at=lines.findIndex((l,i)=>i>0&&(/^\s*(Em|No dia|On|El|Le|Am)\b.{4,200}(escreveu|wrote|escribi[óo]|a écrit|schrieb)\s*:?\s*$/i.test(l+(/[:]\s*$/.test(l)?"":" "+(lines[i+1]||"")))||/^-{2,}\s*(Mensagem original|Original Message|Mensaje original|Message d'origine|Forwarded message|Mensagem reencaminhada)/i.test(l)||/^_{10,}$/.test(l.trim())||(/^(De|From|Von):\s.+/.test(l)&&/^(Enviad[oa]|Sent|Date|Data|Fecha|Envoyé|Gesendet|Para|To):/m.test(lines.slice(i+1,i+4).join("\n")))));
 const kept=(at<0?lines:lines.slice(0,at)).filter((l,i,all)=>!/^\s*>/.test(l)||!all.slice(i).every(x=>/^\s*(>.*)?$/.test(x)));
 const out=kept.join("\n").replace(/\n{3,}/g,"\n\n").trim();return out||text.trim();
}
export const fillReply=(body:string,name:string,me:string,property="")=>body.replace(/\{alojamento\}/gi,property||"nosso alojamento").replace(/\{nome\}/gi,name.trim().split(/\s+/)[0]||"").replace(/\{eu\}/gi,me.split(/\s+/)[0]||"").replace(/ +([,.!])/g,"$1");
/** Tamanho máximo de uma mensagem em cada canal. */
export const MAX_TEXT:Record<InChannel,number>={whatsapp:4096,facebook:2000,instagram:1000,email:20000,chat:4000,form:20000};
