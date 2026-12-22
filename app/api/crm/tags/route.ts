import {tagSchema} from "@/lib/crm";
import {write} from "@/lib/crm-api";
import {setTag} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const POST=write(tagSchema,(a,v)=>setTag(a,v.guestId,v.tag,v.remove));
