import {rulesSchema} from "@/lib/crm";
import {write} from "@/lib/crm-api";
import {saveRules} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const POST=write(rulesSchema,(a,v)=>saveRules(a,v),{manage:true});
