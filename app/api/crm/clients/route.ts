import {querySchema} from "@/lib/crm";
import {write} from "@/lib/crm-api";
import {exportClients,listClients} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const POST=write(querySchema,(a,q)=>listClients(a,q),{view:true});
/** Exportação: só para quem pode editar. */
export const PUT=write(querySchema,(a,q)=>exportClients(a,q));
