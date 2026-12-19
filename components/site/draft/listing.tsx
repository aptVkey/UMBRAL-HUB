'use client';
import {useEffect,useMemo,useState} from 'react';
import {Minus,Plus,X} from 'lucide-react';
import {DraftCard,type DraftCardData} from './card';

type Opt={value:string,label:string};
type F={region:string,type:string,guests:number,tags:string[],sort:string};
const EMPTY:F={region:'',type:'',guests:0,tags:[],sort:''};
const matches=(c:DraftCardData,f:F)=>(!f.region||c.region===f.region)&&(!f.type||c.category===f.type)&&(!f.guests||c.sleeps>=f.guests)&&f.tags.every(t=>t==='breakfast'?c.breakfast:c.highlights.includes(t));

/** Lista proposta: os filtros que mais decidem ficam à vista, dizem quantos alojamentos restam e ficam guardados no endereço (dá para partilhar ou voltar atrás). */
export function DraftListing({cards,regions,types,tags}:{cards:DraftCardData[],regions:Opt[],types:Opt[],tags:Opt[]}){
 const [f,setF]=useState<F>(EMPTY),[ready,setReady]=useState(false);
 useEffect(()=>{const q=new URLSearchParams(location.search);setF({region:regions.some(r=>r.value===q.get('regiao'))?q.get('regiao')!:'',type:types.some(t=>t.value===q.get('tipo'))?q.get('tipo')!:'',guests:Math.min(20,Math.max(0,Number(q.get('pessoas'))||0)),tags:(q.get('com')||'').split(',').filter(v=>tags.some(t=>t.value===v)),sort:['avaliacao','nome'].includes(q.get('ordem')||'')?q.get('ordem')!:''});setReady(true)},[regions,types,tags]);
 useEffect(()=>{if(!ready)return;const q=new URLSearchParams();if(f.region)q.set('regiao',f.region);if(f.type)q.set('tipo',f.type);if(f.guests)q.set('pessoas',String(f.guests));if(f.tags.length)q.set('com',f.tags.join(','));if(f.sort)q.set('ordem',f.sort);const s=q.toString();history.replaceState(history.state,'',location.pathname+(s?`?${s}`:''))},[f,ready]);
 const set=(v:Partial<F>)=>setF(o=>({...o,...v}));
 const list=useMemo(()=>{const l=cards.filter(c=>matches(c,f));if(f.sort==='nome')l.sort((a,b)=>a.name.localeCompare(b.name,'pt'));if(f.sort==='avaliacao')l.sort((a,b)=>(b.rating?.avg||0)-(a.rating?.avg||0));return l},[cards,f]);
 const count=(v:Partial<F>)=>cards.filter(c=>matches(c,{...f,...v})).length;
 const max=Math.max(1,...cards.map(c=>c.sleeps)),active=!!(f.region||f.type||f.guests||f.tags.length);
 return <div className="wd-list">
  <div className="wd-filters">
   <div className="wd-row">
    <div className="wd-seg" role="group" aria-label="Região">{[{value:'',label:'Todas as regiões'},...regions].map(r=><button key={r.value} type="button" aria-pressed={f.region===r.value} onClick={()=>set({region:r.value})}>{r.label}<small>{count({region:r.value})}</small></button>)}</div>
    <div className="wd-guests" role="group" aria-label="Pessoas na mesma unidade"><button type="button" aria-label="Menos uma pessoa" disabled={!f.guests} onClick={()=>set({guests:f.guests-1})}><Minus/></button><span aria-live="polite">{f.guests?`${f.guests} ${f.guests===1?'pessoa':'pessoas'}`:'Pessoas'}</span><button type="button" aria-label="Mais uma pessoa" disabled={f.guests>=max} onClick={()=>set({guests:f.guests+1})}><Plus/></button></div>
   </div>
   <div className="wd-chips" role="group" aria-label="Tipo e comodidades">
    {types.map(t=>{const on=f.type===t.value;return <button key={t.value} type="button" aria-pressed={on} disabled={!on&&!count({type:t.value})} onClick={()=>set({type:on?'':t.value})}>{t.label}</button>})}
    <i aria-hidden="true"/>
    {tags.map(t=>{const on=f.tags.includes(t.value),next=on?f.tags.filter(v=>v!==t.value):[...f.tags,t.value];return <button key={t.value} type="button" aria-pressed={on} disabled={!on&&!count({tags:next})} onClick={()=>set({tags:next})}>{t.label}</button>})}
   </div>
  </div>
  <div className="wd-bar"><p aria-live="polite"><b>{list.length}</b> {list.length===1?'alojamento':'alojamentos'}{active&&<button type="button" onClick={()=>setF({...EMPTY,sort:f.sort})}><X/>Limpar filtros</button>}</p>
   <label>Ordenar por <select value={f.sort} onChange={e=>set({sort:e.target.value})}><option value="">Recomendados</option><option value="avaliacao">Melhor avaliação</option><option value="nome">Nome</option></select></label></div>
  {list.length?<div className="wd-grid">{list.map(c=><DraftCard key={c.slug} c={c}/>)}</div>
   :<div className="wd-empty"><p>Nenhum alojamento tem tudo isto ao mesmo tempo.</p><button type="button" onClick={()=>setF(EMPTY)}>Ver todos os alojamentos</button></div>}
 </div>;
}
