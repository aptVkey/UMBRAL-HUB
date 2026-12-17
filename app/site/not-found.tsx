import type {Metadata} from "next";
import {loadSiteContent,loadSiteProperties} from "@/lib/site-server";
import {NotFoundPage} from "@/components/site/views";
export const metadata:Metadata={title:"Página não encontrada – UMBRAL",robots:{index:false,follow:false}};
/** Página inexistente no site (devolve 404). */
export default async function SiteNotFound(){const [content,props]=await Promise.all([loadSiteContent(),loadSiteProperties()]);return <NotFoundPage data={{lang:"pt",content,props}}/>}
