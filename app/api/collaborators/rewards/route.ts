import {guard} from "@/lib/access-server";
import {reply,sameOrigin} from "@/lib/collab-server";
import {listRewards,saveReward,deleteReward} from "@/lib/wallet-server";
import {rewardSchema} from "@/lib/wallet";
export const dynamic="force-dynamic";
/** Catálogo de prémios da wallet dos afiliados (todos, incluindo os desativados). */
export async function GET(request:Request){
 const g=await guard(request,"partnerships","view");if("response" in g)return g.response;
 try{return reply({rewards:await listRewards(false)});}catch(e){console.error("Load rewards",e);return reply({error:"Não foi possível carregar o catálogo."},503);}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"partnerships","edit");if("response" in g)return g.response;
 const p=rewardSchema.safeParse(await request.json().catch(()=>null));if(!p.success)return reply({error:p.error.issues[0].message,issues:p.error.issues},400);
 try{await saveReward(p.data);return reply({reward:p.data});}catch(e){console.error("Save reward",e);return reply({error:"Não foi possível guardar o prémio."},503);}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"partnerships","edit");if("response" in g)return g.response;
 const id=new URL(request.url).searchParams.get("id");if(!id)return reply({error:"Pedido inválido."},400);
 try{await deleteReward(id);return reply({ok:true});}catch(e){console.error("Delete reward",e);return reply({error:"Não foi possível eliminar o prémio."},503);}
}
