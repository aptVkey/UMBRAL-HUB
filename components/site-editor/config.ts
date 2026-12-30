import {House,Info,Users,Phone,Crown,Scale,PanelBottom,Search,Inbox,BriefcaseBusiness,Megaphone,type LucideIcon} from 'lucide-react';
import type {SiteContent} from '@/lib/site';

/**
 * Mapa do editor do Website: cada página do site e, dentro dela, as secções pela ordem em que aparecem.
 * `path` é o caminho do campo em SiteContent (ex.: about.essence.title). Para acrescentar um campo ao editor basta
 * acrescentá-lo aqui: alterações por guardar, traduções em falta e erros são calculados a partir deste mapa.
 */
export type RichTool='bold'|'title'|'list'|'numbers';
export type TextSpec={path:string,label:string,rows:number,max:number,hint?:string,tools?:RichTool[]};
export type ImageSpec={path:string,label:string,help?:string,fit?:'contain',ratio?:string};
export type InputSpec={path:string,label:string,placeholder?:string,type?:'email'|'tel'|'url'};
export type Section={title:string,desc?:string,texts?:TextSpec[],images?:ImageSpec[],inputs?:InputSpec[],extra?:'stats'|'logos'|'team'|'indexable',note?:string};
export type PageId='home'|'sobre'|'equipa'|'carreiras'|'contactos'|'club'|'litigios'|'rodape'|'google'|'mensagens'|'landing';
export type Page={id:PageId,group:'Páginas'|'Campanhas'|'Todo o site'|'Caixa de entrada',label:string,icon:LucideIcon,desc:string,sitePath?:string,sections:Section[]};

const mosaic=(b:'essence'|'identity'):ImageSpec[]=>[{path:`about.${b}.images.0`,label:'Alta, à esquerda',ratio:'3/4'},{path:`about.${b}.images.1`,label:'Em cima, à direita',ratio:'3/4'},{path:`about.${b}.images.2`,label:'Em baixo, à direita',ratio:'3/4'}];
const block=(b:'essence'|'partners'|'identity',rows:number):TextSpec[]=>[
 {path:`about.${b}.kicker`,label:'Antetítulo',rows:1,max:60},{path:`about.${b}.title`,label:'Título',rows:1,max:120},
 {path:`about.${b}.text`,label:'Texto',rows,max:4000,hint:'Uma linha em branco separa parágrafos.',tools:['bold','numbers']}];

export const PAGES:Page[]=[
 {id:'home',group:'Páginas',label:'Página inicial',icon:House,desc:'A primeira página que os visitantes veem.',sitePath:'',sections:[
  {title:'Capa',desc:'Ocupa o ecrã inteiro, com o motor de reservas por cima.',images:[{path:'heroImage',label:'Imagem de fundo',ratio:'16/9',help:'Na horizontal, com pelo menos 1920 px de largura.'}],
   texts:[{path:'heroKicker',label:'Antetítulo',rows:1,max:80},{path:'heroTitle',label:'Título',rows:2,max:120,hint:'A primeira linha aparece maior; a segunda, mais pequena.'},{path:'heroSubtitle',label:'Subtítulo',rows:1,max:240}]},
  {title:'Oportunidades',note:'O carrossel preenche-se sozinho com os alojamentos publicados. Para um aparecer primeiro, marca-o como destaque na ficha do alojamento, no separador Website.'},
  {title:'Quem somos',desc:'As avaliações de 5 estrelas que aparecem sobre a imagem vêm da área Reviews.',images:[{path:'aboutImage',label:'Imagem ao lado do texto',fit:'contain',ratio:'1/1',help:'PNG com fundo transparente.'}],
   texts:[{path:'aboutTitle',label:'Título',rows:1,max:120},{path:'aboutText',label:'Texto',rows:7,max:3000,hint:'Uma linha em branco separa parágrafos. O início deste texto é também a descrição do site no Google.',tools:['bold','list']}]},
  {title:'Números',desc:'A caixa com 4 números por baixo de "Quem somos". Os que vêm do Hub atualizam-se sozinhos.',extra:'stats'},
 ]},
 {id:'sobre',group:'Páginas',label:'Sobre nós',icon:Info,desc:'A história da Umbral, os parceiros e a equipa.',sitePath:'sobre-nos',sections:[
  {title:'Capa',images:[{path:'about.heroImage',label:'Imagem de fundo',ratio:'16/9',help:'Na horizontal, com pelo menos 1920 px de largura.'}],texts:[{path:'about.heroTitle',label:'Título',rows:2,max:120},{path:'about.heroSub',label:'Subtítulo',rows:1,max:240}]},
  {title:'Quem somos',desc:'Mosaico de 3 fotos com o selo "Stay Local" ao centro.',images:mosaic('essence'),texts:block('essence',10)},
  {title:'Parceiros',texts:block('partners',6),extra:'logos'},
  {title:'Distinção',desc:'A imagem ao lado dos parceiros, com o selo e o cartão de texto por cima.',images:[{path:'about.awardImage',label:'Imagem',fit:'contain',ratio:'1/1',help:'PNG com fundo transparente.'},{path:'about.awardBadge',label:'Selo',fit:'contain',ratio:'1/1'}],texts:[{path:'about.awardText',label:'Texto do cartão',rows:5,max:800,tools:['bold']}]},
  {title:'Identidade',desc:'Segundo mosaico de 3 fotos.',images:mosaic('identity'),texts:block('identity',10)},
  {title:'Equipa',desc:'O título desta secção. As pessoas gerem-se no separador Equipa.',texts:[{path:'about.teamKicker',label:'Antetítulo',rows:1,max:60},{path:'about.teamTitle',label:'Título',rows:1,max:120}],extra:'team'},
 ]},
 {id:'equipa',group:'Páginas',label:'Equipa',icon:Users,desc:'As pessoas que aparecem no fim da página "Sobre nós", por esta ordem.',sitePath:'sobre-nos#equipa',sections:[]},
 {id:'carreiras',group:'Páginas',label:'Carreiras',icon:BriefcaseBusiness,desc:'Ofertas de emprego. Cada vaga publicada tem a sua página com formulário; as candidaturas chegam ao RH, em Processo de recrutamento.',sitePath:'carreiras',sections:[
  {title:'Capa',desc:'Sem imagem, a página abre como as outras (“Trabalha connosco” e “Carreiras”) e o título fica por cima do texto de abertura. Com imagem, o título vai para a capa. Vazios, usam o texto de origem.',images:[{path:'careersImage',label:'Imagem de fundo (opcional)',ratio:'16/9',help:'Na horizontal, com pelo menos 1920 px de largura.'}],
   texts:[{path:'careersTitle',label:'Título',rows:1,max:120,hint:'Vem fazer parte da equipa Umbral'},{path:'careersIntro',label:'Texto de abertura',rows:4,max:1200,hint:'Uma linha em branco separa parágrafos.',tools:['bold']}]},
  {title:'Aviso de novas candidaturas',desc:'Cada candidatura recebida pelo site gera um email para este endereço (sem o CV, que fica só no hub). Vazio: não envia email.',inputs:[{path:'careersEmail',label:'Email de recrutamento',placeholder:'rh@byumbral.com',type:'email'}]},
 ]},
 {id:'contactos',group:'Páginas',label:'Contactos',icon:Phone,desc:'A página de contactos. As mensagens do formulário chegam ao separador Mensagens.',sitePath:'contactos',sections:[
  {title:'Texto de abertura',texts:[{path:'contactIntro',label:'Texto por baixo de "Estamos aqui para ti!"',rows:2,max:600}]},
  {title:'Contactos',desc:'O que ficar vazio não aparece no site. Email e telefone saem também no rodapé.',inputs:[{path:'email',label:'Email de reservas',placeholder:'reservations@byumbral.com',type:'email'},{path:'phone',label:'Telefone',placeholder:'+351 …',type:'tel'},{path:'whatsapp',label:'WhatsApp',placeholder:'+351 …',type:'tel'}]},
  {title:'Redes sociais',desc:'Aparecem nos contactos e no rodapé de todas as páginas.',inputs:[{path:'instagram',label:'Instagram',placeholder:'https://www.instagram.com/…',type:'url'},{path:'facebook',label:'Facebook',placeholder:'https://www.facebook.com/…',type:'url'},{path:'tiktok',label:'TikTok',placeholder:'https://www.tiktok.com/@…',type:'url'},{path:'linkedin',label:'LinkedIn',placeholder:'https://www.linkedin.com/company/…',type:'url'}]},
 ]},
 {id:'club',group:'Páginas',label:'Club de Membros',icon:Crown,desc:'Vantagens e adesão ao Club.',sitePath:'signup',sections:[
  {title:'Texto da página',texts:[{path:'clubPage',label:'Texto',rows:14,max:6000,hint:'O primeiro título e o texto abrem a página. Cada título seguido de uma lista aparece como um cartão de vantagens (ex.: “Nível 1 — Boas-vindas (até 5 reservas diretas)” mostra o nível, o nome e a condição). Uma linha em branco separa parágrafos, títulos e listas.',tools:['bold','title','list']}]},
  {title:'Regulamento',inputs:[{path:'clubRulesUrl',label:'Link do regulamento',type:'url'}]},
 ]},
 {id:'litigios',group:'Páginas',label:'Resolução de litígios',icon:Scale,desc:'Página legal, com ligação no rodapé.',sitePath:'resolucao-de-litigios',sections:[
  {title:'Texto da página',texts:[{path:'disputes',label:'Texto',rows:12,max:6000,hint:'Uma linha em branco separa parágrafos. Os endereços https:// ficam clicáveis.',tools:['bold','title','list']}]},
 ]},
 {id:'landing',group:'Campanhas',label:'Landing pages',icon:Megaphone,desc:'Páginas de campanha, todas com o mesmo modelo: muda os textos, os alojamentos, o desconto e as datas.',sections:[]},
 {id:'rodape',group:'Todo o site',label:'Rodapé',icon:PanelBottom,desc:'Aparece no fim de todas as páginas.',sitePath:'',sections:[
  {title:'Textos',texts:[{path:'slogan',label:'Slogan por baixo do logótipo',rows:1,max:80},{path:'newsletterTitle',label:'Newsletter: título',rows:1,max:120},{path:'newsletterText',label:'Newsletter: texto',rows:2,max:300}]},
  {title:'Documentos',desc:'Links para os documentos. O que ficar vazio não aparece.',inputs:[{path:'termsUrl',label:'Termos e condições',type:'url'},{path:'privacyUrl',label:'Política de privacidade',type:'url'},{path:'cookiesUrl',label:'Política de cookies',type:'url'},{path:'complaintsUrl',label:'Livro de reclamações',type:'url'}]},
  {title:'Financiamento',desc:'A barra de logótipos no fundo (PRR, República Portuguesa, União Europeia).',images:[{path:'footerImage',label:'Logótipos',fit:'contain',ratio:'16/6'}],inputs:[{path:'fundingUrl',label:'Documento que abre ao clicar',type:'url'}]},
 ]},
 {id:'google',group:'Todo o site',label:'Google',icon:Search,desc:'Se o site pode aparecer nas pesquisas.',sitePath:'',sections:[{title:'Visibilidade',extra:'indexable'}]},
 {id:'mensagens',group:'Caixa de entrada',label:'Mensagens',icon:Inbox,desc:'Enviadas pelo formulário da página de contactos.',sections:[]},
];
const EXTRA_PATHS={stats:['aboutStats'],logos:['about.logos'],team:[],indexable:['indexable']} as const;
export const statTexts=[0,1,2,3].map((i):TextSpec=>({path:`aboutStats.${i}.label`,label:`Legenda do número ${i+1}`,rows:1,max:30}));
/** Textos traduzíveis de uma página (incluindo as legendas dos números). */
export const textsOf=(p:Page)=>p.sections.flatMap(s=>[...(s.texts||[]),...(s.extra==='stats'?statTexts:[])]);
/** Todos os campos que pertencem a uma página. */
export const pathsOf=(p:Page)=>p.sections.flatMap(s=>[...[...(s.texts||[]),...(s.images||[]),...(s.inputs||[])].map(x=>x.path),...(s.extra?EXTRA_PATHS[s.extra]:[])]);

export const getAt=(o:unknown,path:string):unknown=>path.split('.').reduce<unknown>((v,k)=>(v as Record<string,unknown>|undefined)?.[k],o);
/** Cópia com um só campo alterado (objetos e listas pelo caminho são copiados, o resto é partilhado). */
export function setAt<T>(o:T,path:string,value:unknown):T{
 const [k,...rest]=path.split('.'),copy=(Array.isArray(o)?[...o]:{...o}) as Record<string,unknown>;
 copy[k]=rest.length?setAt(copy[k],rest.join('.'),value):value;return copy as T;
}
/** Listas de tamanho fixo no editor: 4 números e 3 fotos por mosaico. */
export function normalize(c:SiteContent):SiteContent{
 const three=(l:string[])=>[0,1,2].map(i=>l[i]||'');
 return {...c,aboutStats:[0,1,2,3].map(i=>c.aboutStats[i]??{source:'' as const,value:'',label:{pt:'',en:'',es:'',fr:''}}),
  about:{...c.about,essence:{...c.about.essence,images:three(c.about.essence.images)},identity:{...c.about.identity,images:three(c.about.identity.images)}}};
}
