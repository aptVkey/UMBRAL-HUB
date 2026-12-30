import type {Metadata} from "next";
import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {getAccess} from "@/lib/access-server";
import {getLanding} from "@/lib/landing-server";
import {loadSiteContent,loadSiteProperties} from "@/lib/site-server";
import {isSiteLang} from "@/lib/site";
import {LandingPage} from "@/components/site/landing";
/** Pré-visualização de uma landing page, mesmo em rascunho: só para administradores com sessão no Hub. */
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Pré-visualização – UMBRAL",robots:{index:false,follow:false}};
export default async function LandingPreview({params,searchParams}:{params:Promise<{id:string}>,searchParams:Promise<{lang?:string}>}){
 const access=await getAccess(new Request("https://hub.local/",{headers:await headers()}));if(!access.isAdmin)notFound();
 const {id}=await params,{lang}=await searchParams,l=/^[0-9a-f-]{36}$/.test(id)?await getLanding(id):null;if(!l)notFound();
 const [content,props]=await Promise.all([loadSiteContent(),loadSiteProperties()]);
 return <><p className="ws-lp-preview">{l.published?"Pré-visualização da versão guardada.":"Pré-visualização: esta página está em rascunho e só a equipa a vê."}</p><LandingPage data={{lang:isSiteLang(lang)?lang:"pt",content,props}} l={l}/></>;
}
