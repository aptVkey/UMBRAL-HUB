import {mergeSchema} from "@/lib/crm";
import {write} from "@/lib/crm-api";
import {mergeGuests} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const POST=write(mergeSchema,(a,v)=>mergeGuests(a,v.keepId,v.dropId),{manage:true});
