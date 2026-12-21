import {z} from "zod";
import {SITE_REGIONS,emptyText,siteText,type SiteLang} from "./site";

/** RH: vagas do site (Carreiras) e processo de recrutamento. Partilhado pelo hub, pelo site e pelo servidor. */

/** Etapas do processo, pela ordem do quadro. As três últimas fecham a candidatura. */
export const STAGES=["new","screening","interview1","interview2","offer","hired","declined","rejected"] as const;
export type Stage=typeof STAGES[number];
export const STAGE_LABEL:Record<Stage,string>={new:"Candidaturas",screening:"Triagem",interview1:"1.ª entrevista",interview2:"2.ª entrevista",offer:"Proposta",hired:"Contratados",declined:"Recusaram",rejected:"Não avançaram"};
/** O nome de uma pessoa nesta etapa (ficha e histórico). */
export const STAGE_ONE:Record<Stage,string>={new:"Nova candidatura",screening:"Em triagem",interview1:"1.ª entrevista",interview2:"2.ª entrevista",offer:"Proposta enviada",hired:"Contratado",declined:"Recusou",rejected:"Não avançou"};
export const STAGE_HELP:Record<Stage,string>={new:"Acabaram de chegar. Ainda ninguém as viu a fundo.",screening:"CV visto. A decidir se avança para entrevista.",interview1:"Primeira conversa marcada ou feita.",interview2:"Segunda conversa ou dia de experiência.",offer:"Proposta de trabalho enviada, à espera de resposta.",hired:"Aceitaram a proposta.",declined:"Recusaram a proposta ou desistiram.",rejected:"Não foram selecionados."};
export const CLOSED_STAGES:Stage[]=["hired","declined","rejected"];
export const isOpenStage=(s:Stage)=>!CLOSED_STAGES.includes(s);

/** Área da vaga e tipo de contrato, com as etiquetas que saem no site. */
type L4=Record<SiteLang,string>;
export const DEPARTMENTS:{key:string,label:L4}[]=[
 {key:"reception",label:{pt:"Receção",en:"Front desk",es:"Recepción",fr:"Réception"}},
 {key:"housekeeping",label:{pt:"Housekeeping",en:"Housekeeping",es:"Housekeeping",fr:"Housekeeping"}},
 {key:"maintenance",label:{pt:"Manutenção",en:"Maintenance",es:"Mantenimiento",fr:"Maintenance"}},
 {key:"fnb",label:{pt:"Restauração e bar",en:"Food & beverage",es:"Restauración y bar",fr:"Restauration et bar"}},
 {key:"kitchen",label:{pt:"Cozinha",en:"Kitchen",es:"Cocina",fr:"Cuisine"}},
 {key:"sales",label:{pt:"Comercial e marketing",en:"Sales & marketing",es:"Comercial y marketing",fr:"Commercial et marketing"}},
 {key:"office",label:{pt:"Gestão e escritório",en:"Management & office",es:"Gestión y oficina",fr:"Gestion et bureau"}},
 {key:"other",label:{pt:"Outra área",en:"Other",es:"Otra área",fr:"Autre"}},
];
export const EMPLOYMENT:{key:string,label:L4}[]=[
 {key:"full_time",label:{pt:"Tempo inteiro",en:"Full-time",es:"Jornada completa",fr:"Temps plein"}},
 {key:"part_time",label:{pt:"Part-time",en:"Part-time",es:"Media jornada",fr:"Temps partiel"}},
 {key:"seasonal",label:{pt:"Sazonal",en:"Seasonal",es:"Temporada",fr:"Saisonnier"}},
 {key:"internship",label:{pt:"Estágio",en:"Internship",es:"Prácticas",fr:"Stage"}},
];
export const departmentLabel=(k:string,lang:SiteLang="pt")=>DEPARTMENTS.find(d=>d.key===k)?.label[lang]||"";
export const employmentLabel=(k:string,lang:SiteLang="pt")=>EMPLOYMENT.find(d=>d.key===k)?.label[lang]||"";
/** Onde fica o trabalho: a localidade escrita à mão ou, sem ela, a região. */
export const placeOf=(o:{city:string,region:string},lang:SiteLang="pt")=>o.city||SITE_REGIONS.find(r=>r.key===o.region)?.label[lang]||"";

export const OPENING_STATUS_LABEL={draft:"Rascunho",published:"Publicada",closed:"Fechada"} as const;
export type OpeningStatus=keyof typeof OPENING_STATUS_LABEL;

export const DESCRIPTION_TEMPLATE="## O que vais fazer\n\n- \n- \n\n## O que procuramos\n\n- \n- \n\n## O que oferecemos\n\n- \n- ";
export const slugify=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,70);

const keyOf=(list:{key:string}[])=>z.string().refine(v=>!v||list.some(x=>x.key===v),"Opção inválida.").default("");
export const openingSchema=z.object({
 id:z.string().min(8).max(80),
 version:z.number().int().min(0),
 slug:z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/,"O endereço só pode ter letras minúsculas, números e hífenes.").min(2,"Escreve o endereço da vaga.").max(80).refine(v=>v!=="espontanea","Este endereço está reservado para as candidaturas espontâneas."),
 status:z.enum(["draft","published","closed"]),
 title:siteText(120).refine(t=>t.pt.trim().length>1,"Escreve o título da vaga em português."),
 summary:siteText(300),
 description:siteText(8000),
 department:keyOf(DEPARTMENTS),
 employment:keyOf(EMPLOYMENT),
 region:z.string().refine(v=>!v||SITE_REGIONS.some(r=>r.key===v),"Região inválida.").default(""),
 city:z.string().trim().max(80).default(""),
 propertyId:z.string().max(80).default(""),
});
export type OpeningInput=z.infer<typeof openingSchema>;
export type Opening=OpeningInput&{publishedAt:string|null,updatedAt:string,updatedBy:string,position:number,
 /** Candidaturas: todas, em processo (não fechadas) e ainda por abrir. */
 total:number,active:number,unseen:number};
export const newOpening=(id:string):OpeningInput=>({id,version:0,slug:"",status:"draft",title:emptyText(),summary:emptyText(),description:{...emptyText(),pt:DESCRIPTION_TEMPLATE},department:"",employment:"full_time",region:"",city:"",propertyId:""});

/** Um cartão do quadro. */
export type Applicant={id:string,version:number,openingId:string|null,openingTitle:string,stage:Stage,name:string,email:string,phone:string,
 rating:number,source:string,lang:string,hasCv:boolean,notes:number,seen:boolean,createdAt:string,stageAt:string};
export type ApplicantLog={id:string,kind:"note"|"created"|"stage"|"rating"|"opening",body:string,byName:string,byEmail:string,at:string};
export type ApplicantDetail={applicant:Applicant&{message:string,cvName:string,cvSize:number,cvType:string,emailStatus:string,consentAt:string|null},log:ApplicantLog[]};

export const applicantUpdateSchema=z.object({
 id:z.string().min(8).max(80),version:z.number().int().min(1),
 stage:z.enum(STAGES).optional(),rating:z.number().int().min(0).max(5).optional(),
 /** "" passa a candidatura espontânea. */
 openingId:z.string().max(80).optional(),
});
export const noteSchema=z.object({body:z.string().trim().min(1,"Escreve a nota.").max(4000)});

/** Ficheiros de CV aceites: PDF, Word e fotografias (há quem tire foto ao CV). Até 4 MB por causa do limite dos pedidos. */
export const CV_MAX=4*1024*1024;
export const CV_ACCEPT=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png";
export const fileSize=(n:number)=>n<1024*1024?`${Math.max(1,Math.round(n/1024))} KB`:`${(n/1024/1024).toFixed(1).replace(".",",")} MB`;

/** Formulário público e candidatos acrescentados à mão no hub. */
const line=(max:number)=>z.string().trim().max(max).transform(v=>v.replace(/[\r\n\t]+/g," "));
export const applySchema=z.object({
 name:line(120).pipe(z.string().min(2)),
 email:z.string().trim().max(180).email(),
 phone:line(40).pipe(z.string().min(6)),
 message:z.string().trim().max(3000).default(""),
 openingId:z.string().max(80).default(""),
 lang:z.enum(["pt","en","es","fr"]).default("pt"),
});
