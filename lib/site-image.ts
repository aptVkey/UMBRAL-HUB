import {siteMediaUrl} from "./site";
/** Larguras que o Next pode gerar: têm de estar também em `images`, no next.config.ts. */
const WIDTHS=[384,640,1080];
const own=(url:string)=>process.env.NODE_ENV==="production"&&url.startsWith("/api/site/media");
/** Endereço da imagem na largura pedida, no formato mais leve que o browser aceitar. */
const at=(url:string,w:number)=>`/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;
/** Imagens carregadas para o site: o browser escolhe o tamanho em que aparecem (`sizes` é a largura no ecrã). Em desenvolvimento vai a original. */
export function siteImage(v:string,sizes:string):{src:string,srcSet?:string,sizes?:string}{
 const url=siteMediaUrl(v);
 return own(url)?{src:at(url,1080),srcSet:WIDTHS.map(w=>`${at(url,w)} ${w}w`).join(", "),sizes}:{src:url};
}
/** Imagem de capa em fundo: uma versão para computador e outra para telemóvel. */
export const siteCover=(url:string)=>own(url)?{desktop:at(url,1920),mobile:at(url,1080)}:{desktop:url,mobile:url};
