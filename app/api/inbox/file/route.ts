import {z} from "zod";
import {route} from "@/lib/inbox-api";
import {attachment} from "@/lib/inbox-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** Só estes tipos abrem no browser; tudo o resto é descarregado, para um ficheiro recebido nunca correr dentro do Hub. */
const INLINE=/^(image\/(png|jpeg|webp|gif)|audio\/(ogg|mpeg|mp4|aac|amr)|video\/mp4)$/;
export const GET=route({level:"view",schema:z.object({id:z.string().min(1).max(80),n:z.coerce.number().int().min(0).max(200)})},async(a,v)=>{
 const f=await attachment(a,v.id,v.n);if(!f)return null;const open=INLINE.test(f.type);
 return new Response(f.data as BodyInit,{headers:{"Content-Type":open?f.type:"application/octet-stream","Content-Disposition":`${open?"inline":"attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/'/g,"%27")}`,"X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Cache-Control":"private, max-age=3600"}});
});
