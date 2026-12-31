import {MIRAI_CHAIN_ID} from "./site";
type Tag={isHotel?:boolean,ids?:string[],tagId?:number,tags?:Tag[]};
/**
 * Código interno de cada alojamento na Mirai (idtokenprovider), por ID da Mirai. Sem o código certo, a página de escolha do
 * quarto mostra os quartos de outro alojamento. A lista é a oficial da Mirai (a mesma que a caixa de pesquisa usa) e
 * guarda-se um dia. Se não responder, a lista vem vazia e os cartões abrem a página do alojamento.
 */
export async function miraiTokens():Promise<Record<string,string>>{
 try{
  const r=await fetch(`https://engine.mirai.com/CHAIN/${MIRAI_CHAIN_ID}.json`,{signal:AbortSignal.timeout(5000),next:{revalidate:86400}});if(!r.ok)return {};
  const out:Record<string,string>={},walk=(tags:Tag[]|undefined)=>{for(const t of tags||[]){const id=t.ids?.length===1?String(t.ids[0]):'';if(t.isHotel&&t.tagId&&/^\d+$/.test(id))out[t.tagId]=id;walk(t.tags)}};
  const data=await r.json() as {chainSelector?:{trees?:{tags?:Tag[]}[]}};for(const t of data.chainSelector?.trees||[])walk(t.tags);
  return out;
 }catch{return {}}
}
