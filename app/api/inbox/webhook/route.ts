import {timingSafeEqual} from "node:crypto";
import {from360,handleHook,signed,verifyToken} from "@/lib/inbox-meta";
import {loadChannels} from "@/lib/inbox-store";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** Endereço que a Meta chama: GET confirma que é nosso, POST entrega as mensagens novas (WhatsApp, Instagram e Facebook). */
export async function GET(request:Request){
 const q=new URL(request.url).searchParams,a=Buffer.from(q.get("hub.verify_token")||""),b=Buffer.from(process.env.INTEGRATIONS_KEY?verifyToken():"");
 if(q.get("hub.mode")!=="subscribe"||!b.length||a.length!==b.length||!timingSafeEqual(a,b))return new Response("Forbidden",{status:403});
 return new Response((q.get("hub.challenge")||"").replace(/[^\w-]/g,"").slice(0,200),{headers:{"Content-Type":"text/plain"}});
}
export async function POST(request:Request){
 const own=new URL(request.url).searchParams.get("c")||"";
 // Avisos da 360dialog: trazem a senha do canal no cabeçalho, em vez da assinatura da Meta.
 if(own&&!from360(own.slice(0,80),request.headers.get("authorization")||""))return new Response("Forbidden",{status:403});
 const raw=await request.text();if(raw.length>(own?6_000_000:3_000_000))return new Response("Too large",{status:413});
 try{
  const channels=await loadChannels();
  if(own){const c=channels.find(x=>x.id===own&&x.enabled&&x.config.via==="360dialog");if(c)await handleHook(JSON.parse(raw),[],c);return new Response("ok")}
  if(!signed(raw,request.headers.get("x-hub-signature-256")||"",channels))return new Response("Forbidden",{status:403});
  await handleHook(JSON.parse(raw),channels);return new Response("ok");
  // Com erro, a Meta volta a tentar mais tarde; uma mensagem repetida não entra duas vezes.
 }catch(e){console.error("Inbox webhook",e instanceof Error?e.message:e);return new Response("Error",{status:500})}
}
