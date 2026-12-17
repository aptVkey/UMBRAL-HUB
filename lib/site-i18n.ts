import type {SiteLang} from "./site";

/** Textos fixos do website público nas 4 línguas. */
const pt={
 callMobile:"(chamada para a rede móvel nacional)",callFixed:"(chamada para a rede fixa nacional)",
 skip:"Saltar para o conteúdo",properties:"Alojamentos",region:"Região",about:"Sobre nós",contacts:"Contactos",menu:"Menu",close:"Fechar",
 opportunities:"Oportunidades",opportunitiesSub:"As que não podes deixar escapar",seeAll:"Ver todos os alojamentos",whoWeAre:"Quem somos",learnMore:"Saber mais",
 statProperties:"Alojamentos",statUnits:"Unidades",statReviews:"Avaliações",statCities:"Localidades",reviewsTitle:"Quem já ficou",reviewsSub:"Avaliações reais dos nossos hóspedes no Google",
 needHelp:"Precisas de ajuda?",needHelpSub:"Preenche o formulário abaixo e vamos dar-te a ajuda que precisas o mais rápido possível.",cfName:"Nome",cfPhone:"Telemóvel",cfSubject:"Assunto",cfRegion:"Região",cfMessage:"Mensagem",cfTerms:"Aceito os termos e condições",cfTermsLink:"termos e condições",cfSend:"Enviar Mensagem",cfSending:"A enviar…",cfSent:"Obrigado! Recebemos a tua mensagem e vamos responder o mais rápido possível.",cfError:"Não foi possível enviar. Tenta novamente ou escreve-nos por email.",cfInvalid:"Revê os campos assinalados.",socials:"Redes Sociais",filterBy:"Filtrar por:",name:"Nome",search:"Procurar...",capacity:"Capacidade",guestsPh:"Nº de Hóspedes",more:"Ver mais",less:"Ver menos",expand:"Mostrar localidades",breakfast:"Pequeno-almoço incluído",filters:"Filtrar",type:"Tipo de Alojamento",price:"Preço",guests:"Hóspedes",amenities:"Comodidades",all:"Todos",any:"Qualquer",clear:"Limpar filtros",
 results:(n:number)=>n===1?"1 alojamento":`${n} alojamentos`,noResults:"Nenhum alojamento corresponde aos filtros escolhidos.",upTo:(n:number)=>`Até ${n} hóspedes`,
 share:"Partilhar",copied:"Link copiado",gallery:"Galeria",photos:(n:number)=>`${n} fotos`,aboutPlace:"Sobre o alojamento",description:"Descrição",offers:"O que este espaço oferece",
 location:"Localização",showMap:"Mostrar mapa",mapNote:"O mapa é carregado a partir do Google Maps.",openMaps:"Abrir no Google Maps",useful:"Informações Úteis",contact:"Contacto",
 schedules:"Horários",checkin:"Check-in",checkout:"Check-out",until:"até",notes:"Notas",deposit:"Caução",rules:"Regras de Convivência",children:"Crianças e Ocupação",license:"Licença",
 bookNow:"Reserva já",bookDirect:"Reserva direta no site oficial",promoCode:"Código",moreInRegion:"Mais na mesma região",moreSub:"Outros alojamentos que combinam contigo",
 rights:"Todos os direitos reservados.",subscribe:"Subscrever",terms:"Termos e Condições",privacy:"Política de privacidade",cookies:"Política de Cookies",disputes:"Resolução de Litígios",complaints:"Livro de Reclamações",club:"Club de Membros",
 email:"Email",phone:"Telefone",whatsapp:"WhatsApp",social:"Redes sociais",letsTalk:"Vamos falar?",hereForYou:"Estamos aqui para ti",
 notFound:"Página não encontrada",notFoundText:"O endereço que procuras não existe ou deixou de estar disponível.",backHome:"Voltar ao início",
 prev:"Anterior",next:"Seguinte",info:"Info",photoOf:(n:number,t:number)=>`Foto ${n} de ${t}`,regionProps:(r:string)=>`Alojamentos em ${r}`,clubJoin:"Aderir ou entrar no Club",
 category:{Hotel:"Hotel",Apartamento:"Apartamento",Moradia:"Moradia"} as Record<string,string>,
};
type Dict=typeof pt;
const en:Dict={
 callMobile:"(call to a Portuguese mobile network)",callFixed:"(call to a Portuguese landline)",
 skip:"Skip to content",properties:"Accommodation",region:"Region",about:"About us",contacts:"Contact",menu:"Menu",close:"Close",
 opportunities:"Opportunities",opportunitiesSub:"The ones you can't miss",seeAll:"See all accommodation",whoWeAre:"Who we are",learnMore:"Learn more",
 statProperties:"Properties",statUnits:"Units",statReviews:"Reviews",statCities:"Towns",reviewsTitle:"From our guests",reviewsSub:"Real Google reviews from our guests",
 needHelp:"Need help?",needHelpSub:"Fill in the form below and we'll get back to you as soon as possible.",cfName:"Name",cfPhone:"Mobile",cfSubject:"Subject",cfRegion:"Region",cfMessage:"Message",cfTerms:"I accept the terms and conditions",cfTermsLink:"terms and conditions",cfSend:"Send Message",cfSending:"Sending…",cfSent:"Thank you! We've received your message and will reply as soon as possible.",cfError:"We couldn't send it. Please try again or email us.",cfInvalid:"Please check the highlighted fields.",socials:"Social Media",filterBy:"Filter by:",name:"Name",search:"Search...",capacity:"Capacity",guestsPh:"No. of guests",more:"See more",less:"See less",expand:"Show towns",breakfast:"Breakfast included",filters:"Filter",type:"Type of accommodation",price:"Price",guests:"Guests",amenities:"Amenities",all:"All",any:"Any",clear:"Clear filters",
 results:(n:number)=>n===1?"1 property":`${n} properties`,noResults:"No accommodation matches the selected filters.",upTo:(n:number)=>`Up to ${n} guests`,
 share:"Share",copied:"Link copied",gallery:"Gallery",photos:(n:number)=>`${n} photos`,aboutPlace:"About the accommodation",description:"Description",offers:"What this place offers",
 location:"Location",showMap:"Show map",mapNote:"The map is loaded from Google Maps.",openMaps:"Open in Google Maps",useful:"Useful information",contact:"Contact",
 schedules:"Times",checkin:"Check-in",checkout:"Check-out",until:"until",notes:"Notes",deposit:"Security deposit",rules:"House rules",children:"Children and occupancy",license:"Licence",
 bookNow:"Book now",bookDirect:"Book direct on the official website",promoCode:"Code",moreInRegion:"More in the same region",moreSub:"Other places you might like",
 rights:"All rights reserved.",subscribe:"Subscribe",terms:"Terms and conditions",privacy:"Privacy policy",cookies:"Cookie policy",disputes:"Dispute resolution",complaints:"Complaints book",club:"Members Club",
 email:"Email",phone:"Phone",whatsapp:"WhatsApp",social:"Social media",letsTalk:"Let's talk?",hereForYou:"We're here for you",
 notFound:"Page not found",notFoundText:"The page you are looking for doesn't exist or is no longer available.",backHome:"Back to home",
 prev:"Previous",next:"Next",info:"Info",photoOf:(n:number,t:number)=>`Photo ${n} of ${t}`,regionProps:(r:string)=>`Accommodation in ${r}`,clubJoin:"Join or sign in to the Club",
 category:{Hotel:"Hotel",Apartamento:"Apartment",Moradia:"Villa"},
};
const es:Dict={
 callMobile:"(llamada a la red móvil nacional portuguesa)",callFixed:"(llamada a la red fija nacional portuguesa)",
 skip:"Saltar al contenido",properties:"Alojamientos",region:"Región",about:"Sobre nosotros",contacts:"Contacto",menu:"Menú",close:"Cerrar",
 opportunities:"Oportunidades",opportunitiesSub:"Las que no te puedes perder",seeAll:"Ver todos los alojamientos",whoWeAre:"Quiénes somos",learnMore:"Saber más",
 statProperties:"Alojamientos",statUnits:"Unidades",statReviews:"Opiniones",statCities:"Localidades",reviewsTitle:"Quien ya se alojó",reviewsSub:"Opiniones reales de nuestros huéspedes en Google",
 needHelp:"¿Necesitas ayuda?",needHelpSub:"Rellena el formulario y te ayudaremos lo antes posible.",cfName:"Nombre",cfPhone:"Móvil",cfSubject:"Asunto",cfRegion:"Región",cfMessage:"Mensaje",cfTerms:"Acepto los términos y condiciones",cfTermsLink:"términos y condiciones",cfSend:"Enviar mensaje",cfSending:"Enviando…",cfSent:"¡Gracias! Hemos recibido tu mensaje y te responderemos lo antes posible.",cfError:"No se ha podido enviar. Inténtalo de nuevo o escríbenos por email.",cfInvalid:"Revisa los campos marcados.",socials:"Redes Sociales",filterBy:"Filtrar por:",name:"Nombre",search:"Buscar...",capacity:"Capacidad",guestsPh:"Nº de huéspedes",more:"Ver más",less:"Ver menos",expand:"Mostrar localidades",breakfast:"Desayuno incluido",filters:"Filtrar",type:"Tipo de alojamiento",price:"Precio",guests:"Huéspedes",amenities:"Servicios",all:"Todos",any:"Cualquiera",clear:"Quitar filtros",
 results:(n:number)=>n===1?"1 alojamiento":`${n} alojamientos`,noResults:"Ningún alojamiento coincide con los filtros elegidos.",upTo:(n:number)=>`Hasta ${n} huéspedes`,
 share:"Compartir",copied:"Enlace copiado",gallery:"Galería",photos:(n:number)=>`${n} fotos`,aboutPlace:"Sobre el alojamiento",description:"Descripción",offers:"Qué ofrece este espacio",
 location:"Ubicación",showMap:"Mostrar mapa",mapNote:"El mapa se carga desde Google Maps.",openMaps:"Abrir en Google Maps",useful:"Información útil",contact:"Contacto",
 schedules:"Horarios",checkin:"Entrada",checkout:"Salida",until:"hasta",notes:"Notas",deposit:"Fianza",rules:"Normas de convivencia",children:"Niños y ocupación",license:"Licencia",
 bookNow:"Reserva ya",bookDirect:"Reserva directa en la web oficial",promoCode:"Código",moreInRegion:"Más en la misma región",moreSub:"Otros alojamientos que te pueden gustar",
 rights:"Todos los derechos reservados.",subscribe:"Suscribirme",terms:"Términos y condiciones",privacy:"Política de privacidad",cookies:"Política de Cookies",disputes:"Resolución de litigios",complaints:"Libro de reclamaciones",club:"Club de Socios",
 email:"Email",phone:"Teléfono",whatsapp:"WhatsApp",social:"Redes sociales",letsTalk:"¿Hablamos?",hereForYou:"Estamos aquí para ti",
 notFound:"Página no encontrada",notFoundText:"La página que buscas no existe o ya no está disponible.",backHome:"Volver al inicio",
 prev:"Anterior",next:"Siguiente",info:"Info",photoOf:(n:number,t:number)=>`Foto ${n} de ${t}`,regionProps:(r:string)=>`Alojamientos en ${r}`,clubJoin:"Únete o entra en el Club",
 category:{Hotel:"Hotel",Apartamento:"Apartamento",Moradia:"Villa"},
};
const fr:Dict={
 callMobile:"(appel vers un réseau mobile portugais)",callFixed:"(appel vers un réseau fixe portugais)",
 skip:"Aller au contenu",properties:"Hébergements",region:"Région",about:"À propos",contacts:"Contact",menu:"Menu",close:"Fermer",
 opportunities:"Opportunités",opportunitiesSub:"Celles à ne pas manquer",seeAll:"Voir tous les hébergements",whoWeAre:"Qui sommes-nous",learnMore:"En savoir plus",
 statProperties:"Hébergements",statUnits:"Unités",statReviews:"Avis",statCities:"Localités",reviewsTitle:"Ils ont séjourné chez nous",reviewsSub:"Avis réels de nos clients sur Google",
 needHelp:"Besoin d'aide ?",needHelpSub:"Remplissez le formulaire ci-dessous et nous vous aiderons au plus vite.",cfName:"Nom",cfPhone:"Portable",cfSubject:"Objet",cfRegion:"Région",cfMessage:"Message",cfTerms:"J'accepte les conditions générales",cfTermsLink:"conditions générales",cfSend:"Envoyer le message",cfSending:"Envoi…",cfSent:"Merci ! Nous avons bien reçu votre message et vous répondrons au plus vite.",cfError:"Envoi impossible. Réessayez ou écrivez-nous par email.",cfInvalid:"Vérifiez les champs signalés.",socials:"Réseaux sociaux",filterBy:"Filtrer par :",name:"Nom",search:"Rechercher...",capacity:"Capacité",guestsPh:"Nombre de voyageurs",more:"Voir plus",less:"Voir moins",expand:"Afficher les localités",breakfast:"Petit-déjeuner inclus",filters:"Filtrer",type:"Type d'hébergement",price:"Prix",guests:"Voyageurs",amenities:"Équipements",all:"Tous",any:"Indifférent",clear:"Effacer les filtres",
 results:(n:number)=>n===1?"1 hébergement":`${n} hébergements`,noResults:"Aucun hébergement ne correspond aux filtres choisis.",upTo:(n:number)=>`Jusqu'à ${n} voyageurs`,
 share:"Partager",copied:"Lien copié",gallery:"Galerie",photos:(n:number)=>`${n} photos`,aboutPlace:"À propos de l'hébergement",description:"Description",offers:"Ce que propose ce logement",
 location:"Emplacement",showMap:"Afficher la carte",mapNote:"La carte est chargée depuis Google Maps.",openMaps:"Ouvrir dans Google Maps",useful:"Informations utiles",contact:"Contact",
 schedules:"Horaires",checkin:"Arrivée",checkout:"Départ",until:"jusqu'à",notes:"Notes",deposit:"Caution",rules:"Règlement intérieur",children:"Enfants et occupation",license:"Licence",
 bookNow:"Réservez",bookDirect:"Réservation directe sur le site officiel",promoCode:"Code",moreInRegion:"Plus dans la même région",moreSub:"D'autres hébergements qui pourraient vous plaire",
 rights:"Tous droits réservés.",subscribe:"M'abonner",terms:"Conditions générales",privacy:"Politique de confidentialité",cookies:"Politique de cookies",disputes:"Règlement des litiges",complaints:"Livre des réclamations",club:"Club des Membres",
 email:"Email",phone:"Téléphone",whatsapp:"WhatsApp",social:"Réseaux sociaux",letsTalk:"On en parle ?",hereForYou:"Nous sommes là pour vous",
 notFound:"Page introuvable",notFoundText:"La page que vous cherchez n'existe pas ou n'est plus disponible.",backHome:"Retour à l'accueil",
 prev:"Précédente",next:"Suivante",info:"Infos",photoOf:(n:number,t:number)=>`Photo ${n} sur ${t}`,regionProps:(r:string)=>`Hébergements en ${r}`,clubJoin:"Rejoindre ou se connecter au Club",
 category:{Hotel:"Hôtel",Apartamento:"Appartement",Moradia:"Villa"},
};
export const SITE_UI:Record<SiteLang,Dict>={pt,en,es,fr};
export type SiteDict=Dict;

/** Comodidades do catálogo base do hub nas outras línguas (as personalizadas aparecem como estão). */
const AMENITY:Record<string,[string,string,string]>={
 "Wi-Fi":["Wi-Fi","Wi-Fi","Wi-Fi"],"Ar condicionado":["Air conditioning","Aire acondicionado","Climatisation"],"Aquecimento":["Heating","Calefacción","Chauffage"],"Televisão":["TV","TV","TV"],
 "Cofre":["Safe","Caja fuerte","Coffre-fort"],"Minibar":["Minibar","Minibar","Minibar"],"Secretária":["Desk","Escritorio","Bureau"],"Varanda ou terraço":["Balcony or terrace","Balcón o terraza","Balcon ou terrasse"],"Roupeiro":["Wardrobe","Armario","Armoire"],
 "Casa de banho privativa":["Private bathroom","Baño privado","Salle de bains privée"],"Secador de cabelo":["Hairdryer","Secador de pelo","Sèche-cheveux"],"Produtos de higiene":["Toiletries","Artículos de aseo","Articles de toilette"],"Toalhas":["Towels","Toallas","Serviettes"],
 "Kitchenette":["Kitchenette","Cocina americana","Kitchenette"],"Cozinha equipada":["Equipped kitchen","Cocina equipada","Cuisine équipée"],"Frigorífico":["Fridge","Nevera","Réfrigérateur"],"Micro-ondas":["Microwave","Microondas","Micro-ondes"],"Máquina de café":["Coffee machine","Cafetera","Machine à café"],
 "Receção 24 horas":["24-hour reception","Recepción 24 horas","Réception 24h/24"],"Check-in autónomo":["Self check-in","Check-in autónomo","Arrivée autonome"],"Elevador":["Lift","Ascensor","Ascenseur"],"Depósito de bagagens":["Luggage storage","Consigna de equipaje","Bagagerie"],
 "Pequeno-almoço":["Breakfast","Desayuno","Petit-déjeuner"],"Restaurante":["Restaurant","Restaurante","Restaurant"],"Bar":["Bar","Bar","Bar"],"Lavandaria":["Laundry","Lavandería","Laverie"],"Transfer":["Airport transfer","Traslado","Navette"],
 "Piscina exterior":["Outdoor pool","Piscina exterior","Piscine extérieure"],"Piscina interior":["Indoor pool","Piscina cubierta","Piscine intérieure"],"Piscina infantil":["Children's pool","Piscina infantil","Pataugeoire"],"Jardim":["Garden","Jardín","Jardin"],
 "Ginásio":["Gym","Gimnasio","Salle de sport"],"Spa":["Spa","Spa","Spa"],"Parque infantil":["Playground","Parque infantil","Aire de jeux"],"Estacionamento privado":["Private parking","Aparcamiento privado","Parking privé"],"Estacionamento público":["Public parking nearby","Aparcamiento público","Parking public"],
 "Acesso sem degraus":["Step-free access","Acceso sin escalones","Accès de plain-pied"],"Quartos adaptados":["Accessible rooms","Habitaciones adaptadas","Chambres adaptées"],"Casa de banho adaptada":["Accessible bathroom","Baño adaptado","Salle de bains adaptée"],
 "Berço":["Cot","Cuna","Lit bébé"],"Cama extra":["Extra bed","Cama supletoria","Lit d'appoint"],"Cadeira de bebé":["High chair","Trona","Chaise haute"],"Animais de estimação permitidos":["Pets allowed","Se admiten mascotas","Animaux acceptés"],
};
export const amenityLabel=(label:string,lang:SiteLang)=>{if(lang==="pt")return label;const t=AMENITY[label];return t?t[lang==="en"?0:lang==="es"?1:2]:label};
