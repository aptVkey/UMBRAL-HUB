import {siteCover} from '@/lib/site-image';
/** Capa de uma página do site: a imagem é pedida logo no início, na versão certa para o ecrã. */
export function Cover({image,className,children}:{image:string,className:string,children:React.ReactNode}){
 if(!image)return <section className={className}>{children}</section>;
 const {desktop,mobile}=siteCover(image);
 return <section className={className+' ws-bg'} style={{'--bg':`url("${desktop}")`,'--bg-m':`url("${mobile}")`} as React.CSSProperties}>
  <link rel="preload" as="image" href={desktop} media="(min-width:768px)" fetchPriority="high"/><link rel="preload" as="image" href={mobile} media="(max-width:767.98px)" fetchPriority="high"/>{children}</section>;
}
