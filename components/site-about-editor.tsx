"use client";
import {ArrowDown,ArrowUp,Plus,Trash2,Globe,Users} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {SiteTexts} from '@/components/site-texts';
import {ImageField} from '@/components/site-image-field';
import {emptyText,type AboutContent,type SiteText} from '@/lib/site';

type Block='essence'|'partners'|'identity';
const BLOCKS:{key:Block,label:string,photos:boolean}[]=[{key:'essence',label:'Bloco 1 (Quem somos)',photos:true},{key:'partners',label:'Bloco 2 (Parceiros)',photos:false},{key:'identity',label:'Bloco 3 (Identidade)',photos:true}];
const PHOTO_LABEL=['Foto alta (esquerda)','Foto de cima (direita)','Foto de baixo (direita)'];
const move=<T,>(list:T[],i:number,d:number)=>{const j=i+d;if(j<0||j>=list.length)return list;const n=[...list];[n[i],n[j]]=[n[j],n[i]];return n};

/** Website → página "Sobre nós": capa, 3 blocos de texto com fotos, logótipos de parceiros, distinção e equipa. */
export function AboutEditor({a,onChange}:{a:AboutContent,onChange:(next:AboutContent)=>void}){
 const set=(v:Partial<AboutContent>)=>onChange({...a,...v});
 const texts:Record<string,SiteText>={heroTitle:a.heroTitle,heroSub:a.heroSub,awardText:a.awardText,teamKicker:a.teamKicker,teamTitle:a.teamTitle};
 for(const b of BLOCKS){texts[`${b.key}.kicker`]=a[b.key].kicker;texts[`${b.key}.title`]=a[b.key].title;texts[`${b.key}.text`]=a[b.key].text}
 const fields=[
  {key:'heroTitle',label:'Capa: título',rows:2,max:120},{key:'heroSub',label:'Capa: subtítulo',rows:2,max:240},
  ...BLOCKS.flatMap(b=>[{key:`${b.key}.kicker`,label:`${b.label}: antetítulo`,rows:1,max:60},{key:`${b.key}.title`,label:`${b.label}: título`,rows:1,max:120},{key:`${b.key}.text`,label:`${b.label}: texto`,rows:8,max:4000,hint:b.key==='essence'?'Uma linha em branco separa parágrafos. **texto** fica a negrito. {quartos}, {alojamentos} e {localidades} são substituídos pelos números atuais do Hub.':'Uma linha em branco separa parágrafos. **texto** fica a negrito.'}]),
  {key:'awardText',label:'Distinção: texto do cartão',rows:4,max:800,hint:'**texto** fica a negrito.'},
  {key:'teamKicker',label:'Equipa: antetítulo',rows:1,max:60},{key:'teamTitle',label:'Equipa: título',rows:1,max:120},
 ];
 function setTexts(next:Record<string,SiteText>){
  const n:AboutContent={...a,heroTitle:next.heroTitle,heroSub:next.heroSub,awardText:next.awardText,teamKicker:next.teamKicker,teamTitle:next.teamTitle};
  for(const b of BLOCKS)n[b.key]={...a[b.key],kicker:next[`${b.key}.kicker`],title:next[`${b.key}.title`],text:next[`${b.key}.text`]};
  onChange(n);
 }
 const setPhoto=(b:Block,i:number,v:string)=>{const imgs=[0,1,2].map(k=>a[b].images[k]||'');imgs[i]=v;set({[b]:{...a[b],images:imgs}} as Partial<AboutContent>)};
 const team=a.team,logos=a.logos;
 return <>
  <div className="policy-group"><h3>Página &quot;Sobre nós&quot;: imagens</h3><div className="site-images">
   <ImageField label="Capa" value={a.heroImage} onChange={v=>set({heroImage:v})} help="Horizontal, pelo menos 1920 px de largura. Ocupa o ecrã inteiro."/>
   {BLOCKS.filter(b=>b.photos).flatMap(b=>[0,1,2].map(i=><ImageField key={`${b.key}${i}`} label={`${b.label}: ${PHOTO_LABEL[i]}`} value={a[b.key].images[i]||''} onChange={v=>setPhoto(b.key,i,v)}/>))}
   <ImageField label="Distinção: imagem" value={a.awardImage} onChange={v=>set({awardImage:v})} help="PNG com fundo transparente, ao lado dos parceiros."/>
   <ImageField label="Distinção: selo" value={a.awardBadge} onChange={v=>set({awardBadge:v})} help="Ex.: Growth Mindset by Booking.com. Fica no canto da imagem."/>
  </div></div>
  <div className="policy-group"><h3><Globe size={16}/> Página &quot;Sobre nós&quot;: textos</h3>
   <SiteTexts fields={fields} values={texts} canEdit idPrefix="sc-about" onChange={setTexts}/></div>
  <div className="policy-group"><h3>Logótipos dos parceiros</h3><p className="field-help">Aparecem por baixo do bloco 2, 4 por linha. &quot;Largo&quot; ocupa o espaço de dois.</p>
   <div className="site-list">{logos.map((l,i)=><div className="site-list-row" key={i}>
    <ImageField label={`Logótipo ${i+1}`} value={l.image} onChange={v=>set({logos:logos.map((x,k)=>k===i?{...x,image:v}:x)})}/>
    <div className="site-list-fields"><div className="field"><label htmlFor={`sc-logo-${i}`}>Nome</label><Input id={`sc-logo-${i}`} value={l.name} maxLength={60} onChange={e=>set({logos:logos.map((x,k)=>k===i?{...x,name:e.target.value}:x)})}/></div>
     <label className="site-check"><input type="checkbox" checked={l.wide} onChange={e=>set({logos:logos.map((x,k)=>k===i?{...x,wide:e.target.checked}:x)})}/> Largo</label>
     <div className="site-list-actions"><Button variant="ghost" size="sm" aria-label="Subir" disabled={i===0} onClick={()=>set({logos:move(logos,i,-1)})}><ArrowUp/></Button><Button variant="ghost" size="sm" aria-label="Descer" disabled={i===logos.length-1} onClick={()=>set({logos:move(logos,i,1)})}><ArrowDown/></Button><Button variant="ghost" size="sm" onClick={()=>set({logos:logos.filter((_,k)=>k!==i)})}><Trash2/> Remover</Button></div></div>
   </div>)}</div>
   {logos.length<24&&<Button variant="outline" size="sm" onClick={()=>set({logos:[...logos,{image:'',name:'',wide:false}]})}><Plus/> Adicionar logótipo</Button>}</div>
  <div className="policy-group"><h3><Users size={16}/> Equipa</h3><p className="field-help">Cartões no fim da página, pela ordem desta lista. Fotos na vertical (proporção 5:6).</p>
   <div className="site-list">{team.map((m,i)=><div className="site-list-row" key={i}>
    <ImageField label={`Foto ${i+1}`} value={m.photo} onChange={v=>set({team:team.map((x,k)=>k===i?{...x,photo:v}:x)})}/>
    <div className="site-list-fields"><div className="field"><label htmlFor={`sc-team-${i}`}>Nome</label><Input id={`sc-team-${i}`} value={m.name} maxLength={80} onChange={e=>set({team:team.map((x,k)=>k===i?{...x,name:e.target.value}:x)})}/></div>
     <SiteTexts fields={[{key:'role',label:'Cargo',rows:1,max:80}]} values={{role:m.role}} canEdit idPrefix={`sc-team-role-${i}`} onChange={next=>set({team:team.map((x,k)=>k===i?{...x,role:next.role}:x)})}/>
     <div className="site-list-actions"><Button variant="ghost" size="sm" aria-label="Subir" disabled={i===0} onClick={()=>set({team:move(team,i,-1)})}><ArrowUp/></Button><Button variant="ghost" size="sm" aria-label="Descer" disabled={i===team.length-1} onClick={()=>set({team:move(team,i,1)})}><ArrowDown/></Button><Button variant="ghost" size="sm" onClick={()=>set({team:team.filter((_,k)=>k!==i)})}><Trash2/> Remover</Button></div></div>
   </div>)}</div>
   {team.length<24&&<Button variant="outline" size="sm" onClick={()=>set({team:[...team,{name:'',role:emptyText(),photo:''}]})}><Plus/> Adicionar pessoa</Button>}</div>
 </>;
}
