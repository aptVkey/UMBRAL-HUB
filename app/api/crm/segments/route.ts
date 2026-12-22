import {z} from "zod";
import {filterSchema,segmentSchema} from "@/lib/crm";
import {read,write} from "@/lib/crm-api";
import {countFilter,deleteSegment,listSegments,saveSegment} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const GET=read(async a=>({segments:await listSegments(a)}));
export const POST=write(segmentSchema,(a,v)=>saveSegment(a,v),{manage:true});
/** Quantos clientes cumprem um filtro que ainda não foi guardado. */
export const PUT=write(z.object({filter:filterSchema}),(a,v)=>countFilter(a,v.filter),{view:true});
export const DELETE=write(z.object({id:z.string().min(1).max(80)}),(_,v)=>deleteSegment(v.id),{manage:true});
