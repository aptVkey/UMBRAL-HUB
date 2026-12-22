import {ArrowRight} from 'lucide-react';
import {pickText} from '@/lib/site';
import {SITE_UI} from '@/lib/site-i18n';
import {Shell,Rich,type SiteData} from './views';
import {MiraiSignup} from './mirai';

/** Uma secção do texto do Club (editado no Hub): título "## ", parágrafos e lista "- ". */
type Section={title:string,text:string[],items:string[]};
export function clubSections(raw:string):Section[]{
 const out:Section[]=[];
 for(const block of raw.replace(/\r/g,'').split(/\n{2,}/).map(b=>b.trim()).filter(Boolean)){
  const lines=block.split('\n');
  if(/^##\s/.test(lines[0])){out.push({title:lines[0].replace(/^##\s+/,''),text:lines.length>1?[lines.slice(1).join('\n')]:[],items:[]});continue}
  if(!out.length)out.push({title:'',text:[],items:[]});
  const cur=out[out.length-1];
  if(lines.every(l=>/^[-•]\s/.test(l)))cur.items.push(...lines.map(l=>l.replace(/^[-•]\s+/,'')));else cur.text.push(block);
 }
 return out;
}
/** "Nível 1 — Boas-vindas (até 5 reservas diretas)" → nível, nome e condição. */
function tierParts(title:string){
 const m=title.match(/^(.+?)\s+[—–]\s+(.+)$/),kicker=m?m[1]:'',rest=m?m[2]:title;
 const n=rest.match(/^(.*?)\s*\(([^()]+)\)$/);
 return {kicker,name:n?n[1]:rest,note:n?n[2]:''};
}

/**
 * Página do Club de Membros, com o mesmo padrão das outras páginas (cabeçalho como Contactos e Carreiras):
 * o primeiro título e texto abrem a página; cada título seguido de uma lista vira um cartão de vantagens;
 * à direita, a caixa para aderir ou entrar (Mirai) fica sempre visível no computador.
 */
export function ClubPage({data}:{data:SiteData}){
 const {lang,content:c}=data,t=SITE_UI[lang];
 const [lead,...rest]=clubSections(pickText(c.clubPage,lang));
 // Secções seguidas com lista ficam lado a lado na mesma grelha de cartões.
 const groups:({kind:'text',s:Section}|{kind:'cards',list:Section[]})[]=[];
 for(const s of rest){const last=groups[groups.length-1];if(s.items.length){if(last?.kind==='cards')last.list.push(s);else groups.push({kind:'cards',list:[s]})}else groups.push({kind:'text',s})}
 return <Shell data={data} path="signup">
  <div className="ws-ct ws-club">
   <header className="ws-ct-head"><p className="ws-opp-kicker">{t.clubKicker}</p><h1>{t.club}</h1></header>
   <div className="ws-club-grid">
    <div className="ws-club-main">
     {lead&&<div className="ws-cr-lead">{lead.title&&<h2>{lead.title}</h2>}{lead.text.length>0&&<Rich className="ws-cr-intro" text={lead.text.join('\n\n')}/>}{lead.items.length>0&&<Rich className="ws-club-list" text={lead.items.map(i=>'- '+i).join('\n')}/>}</div>}
     {groups.map((g,i)=>g.kind==='text'?<section key={i} className="ws-club-text">{g.s.title&&<h2 className="ws-cr-h2">{g.s.title}</h2>}<Rich text={g.s.text.join('\n\n')}/></section>
      :<ul key={i} className="ws-club-cards">{g.list.map((s,j)=>{const p=tierParts(s.title);return <li key={j} className={'ws-club-card'+(p.kicker?'':' base')}>
       {p.kicker&&<p className="ws-club-tier">{p.kicker}</p>}<h3>{p.name}</h3>{p.note&&<p className="ws-cr-meta"><span>{p.note}</span></p>}
       {s.text.length>0&&<Rich className="ws-club-card-text" text={s.text.join('\n\n')}/>}
       <Rich className="ws-club-list" text={s.items.map(x=>'- '+x).join('\n')}/></li>})}</ul>)}
    </div>
    <aside className="ws-job-apply ws-club-join" id="aderir"><h2>{t.clubJoin}</h2><MiraiSignup/>
     {c.clubRulesUrl&&<a className="ws-link ws-club-rules" href={c.clubRulesUrl} target="_blank" rel="noopener noreferrer">{t.clubRules}<ArrowRight/></a>}</aside>
   </div>
  </div>
 </Shell>;
}
