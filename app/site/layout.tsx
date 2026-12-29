import {preload} from "react-dom";
import "./site.css";
import "./draft.css";
export default function SiteLayout({children}:{children:React.ReactNode}){
 // As duas letras do topo de todas as páginas: pedidas logo, sem esperar pelos estilos.
 for(const f of ["Inter_18pt-Regular","Montserrat-SemiBold"])preload(`/fonts/${f}.woff2`,{as:"font",type:"font/woff2",crossOrigin:"anonymous"});
 return children;
}
