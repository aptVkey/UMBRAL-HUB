import {timingSafeEqual} from "node:crypto";
import {handleHook,signed,verifyToken} from "@/lib/inbox-meta";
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
 const raw=await request.text();if(raw.length>3_000_000)return new Response("Too large",{status:413});
 try{
  const channels=await loadChannels();if(!signed(raw,request.headers.get("x-hub-signature-256")||"",channels))return new Response("Forbidden",{status:403});
  await handleHook(JSON.parse(raw),channels);return new Response("ok");
  // Com erro, a Meta volta a tentar mais tarde; uma mensagem repetida não entra duas vezes.
 }catch(e){console.error("Inbox webhook",e instanceof Error?e.message:e);return new Response("Error",{status:500})}
}
