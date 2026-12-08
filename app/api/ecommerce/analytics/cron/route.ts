import {syncAnalytics} from "@/lib/analytics-server";
import {addDays} from "@/lib/ecommerce";
export const dynamic="force-dynamic";
export const maxDuration=300;
/**
 * Sincronização diária do Google Analytics (Cron da Vercel, ver vercel.json).
 * Relê os últimos 4 dias: o GA4 ainda acerta os números até 48 h depois.
 */
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||request.headers.get("authorization")!==`Bearer ${secret}`)return Response.json({error:"Não autorizado."},{status:401});
 const today=new Date().toISOString().slice(0,10);
 try{return Response.json(await syncAnalytics(addDays(today,-4),addDays(today,-1)),{headers:{"Cache-Control":"no-store"}})}
 catch(e){console.error("Analytics cron",e);return Response.json({error:"Falhou."},{status:503})}
}
