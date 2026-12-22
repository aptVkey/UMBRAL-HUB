import {route} from "@/lib/inbox-api";
import {boot} from "@/lib/inbox-server";
export const dynamic="force-dynamic";
export const GET=route({level:"view"},a=>boot(a));
