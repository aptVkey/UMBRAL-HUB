import {listSchema} from "@/lib/inbox";
import {route} from "@/lib/inbox-api";
import {listThreads} from "@/lib/inbox-server";
export const dynamic="force-dynamic";
/** POST para o que se pesquisa (nomes, emails, telefones) não ficar no endereço. */
export const POST=route({level:"view",schema:listSchema},(a,v)=>listThreads(a,v));
