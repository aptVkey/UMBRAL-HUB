import {revalidatePath} from "next/cache";
/**
 * As páginas do site são servidas já prontas e só voltam a ser montadas quando algo muda. Chama-se depois de gravar fichas, fotos,
 * textos do site ou vagas, para a alteração aparecer logo. O resto (ex.: avaliações novas) entra na renovação periódica da página.
 */
export function refreshSite(){try{revalidatePath("/site","layout")}catch(e){console.error("Refresh site",e)}}
