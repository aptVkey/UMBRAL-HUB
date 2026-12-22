import {SEGMENTS,type Segment} from "@/lib/crm";
import {read} from "@/lib/crm-api";
import {audience} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const GET=read((a,q)=>{const s=q.get("segment") as Segment,p=q.get("period");return audience(a,{segment:SEGMENTS.includes(s)?s:"",propertyId:(q.get("property")||"").slice(0,80),period:p==="year"||p==="next"?p:"all"})});
