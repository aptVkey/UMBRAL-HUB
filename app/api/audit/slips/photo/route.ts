import {answer,auditGuard,slipFile} from "@/lib/audit-server";
export const dynamic="force-dynamic";
/** A fotografia de um talão. Só com sessão e acesso à Auditoria; quem só envia vê apenas as suas. */
export async function GET(request:Request){
 const g=await auditGuard(request,"any");if("response" in g)return g.response;
 const q=new URL(request.url).searchParams;
 try{const r=await slipFile(g.access,(q.get("id")||"").slice(0,80),q.get("small")==="1",g.sendOnly);if(!r.ok)return answer({error:r.error},r.status);
  return new Response(r.body,{headers:{"Content-Type":r.type,"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow, noarchive","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}})}
 catch(e){console.error("Load slip photo",e);return answer({error:"Não foi possível obter a fotografia."},503)}
}
