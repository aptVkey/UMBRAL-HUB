"use client";
import {ExternalLink,Globe,Star,Check} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Checkbox} from '@/components/ui/checkbox';
import {SiteTexts} from '@/components/site-texts';
import {HIGHLIGHTS,PRICE_LEVELS,SITE_CATEGORIES,PROPERTY_SITE_TEXTS,SITE_BASE,emptySite,type PropertySite,type SiteText} from '@/lib/site';
import {photoUrl,propertySlug,type Property,type RoomPhoto} from '@/lib/property';

const MAX:Record<string,number>={tagline:300,description:6000,notes:3000,deposit:1000,rules:3000,children:2000,seoTitle:120,seoDescription:320};
const FIELDS=PROPERTY_SITE_TEXTS.map(f=>({...f,max:MAX[f.key]}));
/** Separador "Website" da ficha: o que aparece em byumbral.com para este alojamento. */
export default function PropertySiteEditor({draft,patch,canEdit,photos,others}:{draft:Property,patch:(p:Partial<Property>)=>void,canEdit:boolean,photos:RoomPhoto[],others:{id:string,slug:string,name:string}[]}){
 const s:PropertySite={...emptySite(),...(draft.site||{})};
 const set=(v:Partial<PropertySite>)=>patch({site:{...s,...v}});
 const slug=s.slug||propertySlug(draft.name),clash=others.find(o=>o.id!==draft.id&&o.slug===slug);
 const roomName=new Map(draft.rooms.map(r=>[r.id,r.name]));
 const cover=s.coverPhotoId&&photos.some(p=>p.id===s.coverPhotoId)?s.coverPhotoId:photos[0]?.id||'';
 const texts=Object.fromEntries(PROPERTY_SITE_TEXTS.map(f=>[f.key,s[f.key]])) as Record<string,SiteText>;
 return <section className="panel form-panel gb-editor site-editor">
  <div className="section-heading"><div><h2>Website</h2><p>O que aparece em byumbral.com para este alojamento. Morada, telefone, licença, horários (Regras), comodidades e fotos vêm das outras secções da ficha.</p></div></div>
  <div className="gb-publish">
   <label className="gb-switch"><Switch checked={s.published} onCheckedChange={v=>set({published:v===true})} disabled={!canEdit}/><div><strong>{s.published?'Publicado no site':'Não publicado'}</strong><span>{s.published?'O alojamento aparece no site, nas listas e na pesquisa.':'O alojamento não aparece no site.'} A alteração aplica-se ao guardar a ficha.</span></div></label>
   {draft.version>0&&<div className="gb-link"><code>{`${SITE_BASE}/propriedades/${slug}`}</code><div><Button variant="outline" size="sm" asChild><a href={`${SITE_BASE}/propriedades/${slug}`} target="_blank" rel="noopener"><ExternalLink/> Abrir</a></Button></div></div>}
  </div>

  <div className="form-grid">
   <div className="field"><label htmlFor="site-slug">Endereço no site</label><Input id="site-slug" value={s.slug} placeholder={propertySlug(draft.name)} maxLength={80} disabled={!canEdit} onChange={e=>set({slug:e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-{2,}/g,'-')})}/>
    <p className={'field-help'+(clash?' field-error':'')}>{clash?`Já é usado por ${clash.name}. Escolhe outro.`:`…/propriedades/${slug}. Mudar o endereço quebra links antigos.`}</p></div>
   <div className="field"><label htmlFor="site-mirai">ID do alojamento na Mirai</label><Input id="site-mirai" inputMode="numeric" value={s.miraiId} maxLength={12} disabled={!canEdit} onChange={e=>set({miraiId:e.target.value.replace(/\D/g,'')})}/>
    <p className="field-help">Pré-seleciona este alojamento na caixa de reserva. Sem ID, a pesquisa abre para todos.</p></div>
   <div className="field"><label htmlFor="site-cat">Tipo no site</label><select id="site-cat" className="native-select" value={s.category} disabled={!canEdit} onChange={e=>set({category:e.target.value as PropertySite['category']})}><option value="">Automático ({draft.type||'—'})</option>{SITE_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
   <div className="field"><label htmlFor="site-price">Nível de preço</label><select id="site-price" className="native-select" value={s.priceLevel} disabled={!canEdit} onChange={e=>set({priceLevel:e.target.value as PropertySite['priceLevel']})}><option value="">Não mostrar</option>{PRICE_LEVELS.map(p=><option key={p} value={p}>{p}</option>)}</select></div>
   <div className="field"><label htmlFor="site-cap">Capacidade máxima (hóspedes)</label><Input id="site-cap" type="number" min={0} max={100} value={s.capacity||''} placeholder={String(Math.max(0,...draft.rooms.map(r=>r.capacity||0))||'')} disabled={!canEdit} onChange={e=>set({capacity:Math.max(0,Math.min(100,Number(e.target.value)||0))})}/>
    <p className="field-help">Se vazio, usa a maior capacidade das tipologias.</p></div>
   <div className="field"><span className="field-label">Destaque</span><label className="check-line"><Checkbox checked={s.featured} disabled={!canEdit} onCheckedChange={v=>set({featured:v===true})}/><Star size={15}/> Mostrar em "Oportunidades" na página inicial</label></div>
  </div>

  <div className="policy-group"><h3>Destaques e filtros</h3><p className="field-help">Aparecem em "O que este espaço oferece" e nos filtros do site, juntamente com as comodidades ativas na ficha.</p>
   <div className="site-chips">{HIGHLIGHTS.map(h=>{const on=s.highlights.includes(h.key);return <button type="button" key={h.key} aria-pressed={on} className={on?'on':''} disabled={!canEdit} onClick={()=>set({highlights:on?s.highlights.filter(x=>x!==h.key):[...s.highlights,h.key]})}>{on&&<Check size={14}/>}{h.label.pt}</button>})}</div></div>

  <div className="policy-group"><h3>Foto de capa</h3>
   {photos.length?<><p className="field-help">Aparece nos cartões e no topo da página. As restantes fotos seguem a ordem das tipologias.</p>
    <div className="site-covers">{photos.slice(0,60).map(p=><button type="button" key={p.id} className={p.id===cover?'on':''} aria-pressed={p.id===cover} disabled={!canEdit} title={roomName.get(p.roomId)||''} onClick={()=>set({coverPhotoId:p.id})}><img src={photoUrl(p.id,480)} alt="" loading="lazy"/>{p.id===cover&&<span><Check size={14}/> Capa</span>}</button>)}</div></>
   :<p className="field-help">Ainda não há fotos. Adiciona-as no separador Fotos.</p>}
  </div>

  <div className="policy-group"><h3><Globe size={16}/> Textos do site</h3><p className="field-help">Escreve em português e traduz para inglês, espanhol e francês; depois revê. Sem tradução, o site mostra o português. Sem descrição, usa a descrição do separador Geral.</p>
   <SiteTexts fields={FIELDS} values={texts} canEdit={canEdit} idPrefix="site" onChange={next=>set(next as Partial<PropertySite>)}/>
  </div>
 </section>;
}
