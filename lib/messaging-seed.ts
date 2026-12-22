import type {Branch,Channel,Content,Step,Trigger} from "./messaging";
import {contentSchema,triggerSchema} from "./messaging";
import type {SiteText} from "./site";

/** Jornada do hóspede pronta a usar: modelos nas 4 línguas e os respetivos gatilhos. Fica pausada até alguém a ativar. */
const t=(pt:string,en:string,es:string,fr:string):SiteText=>({pt,en,es,fr});
type Seed={key:string,name:string,channel:Channel,content:Content};
const mail=(key:string,name:string,c:Partial<Content>):Seed=>({key,name,channel:"email",content:contentSchema.parse(c)});
const wa=(key:string,name:string,c:Partial<Content>):Seed=>({key,name,channel:"whatsapp",content:contentSchema.parse(c)});
export const SEED_TEMPLATES:Seed[]=[
 mail("confirm","1. Confirmação da reserva",{button:"checkin",summary:true,
  subject:t("A tua reserva em {alojamento} está confirmada","Your booking at {alojamento} is confirmed","Tu reserva en {alojamento} está confirmada","Votre réservation à {alojamento} est confirmée"),
  title:t("Reserva confirmada","Booking confirmed","Reserva confirmada","Réservation confirmée"),
  body:t("Olá {nome},\n\nObrigado por escolheres {alojamento}. A tua reserva está confirmada e já estamos a preparar a tua chegada.\n\nPara não perderes tempo à chegada, faz já o check-in online. Demora cerca de 2 minutos e só precisas dos documentos de identificação.",
   "Hello {nome},\n\nThank you for choosing {alojamento}. Your booking is confirmed and we are getting ready to welcome you.\n\nTo save time on arrival, complete your online check-in now. It takes about 2 minutes and you only need your identity documents.",
   "Hola {nome}:\n\nGracias por elegir {alojamento}. Tu reserva está confirmada y ya estamos preparando tu llegada.\n\nPara no perder tiempo al llegar, haz ahora el check-in online. Se tarda unos 2 minutos y solo necesitas los documentos de identidad.",
   "Bonjour {nome},\n\nMerci d'avoir choisi {alojamento}. Votre réservation est confirmée et nous préparons déjà votre arrivée.\n\nPour gagner du temps à l'arrivée, faites dès maintenant votre enregistrement en ligne. Cela prend environ 2 minutes et il vous suffit d'avoir vos pièces d'identité.")}),
 mail("checkin","2. Check-in online por fazer",{button:"checkin",
  subject:t("Falta o check-in online da tua estadia em {alojamento}","Your online check-in for {alojamento} is still to do","Te falta el check-in online de tu estancia en {alojamento}","Il reste à faire votre enregistrement en ligne pour {alojamento}"),
  title:t("Faz o check-in antes de chegares","Check in before you arrive","Haz el check-in antes de llegar","Enregistrez-vous avant d'arriver"),
  body:t("Olá {nome},\n\nA tua chegada é já {checkin} e ainda falta o check-in online. Precisamos dos dados de todos os hóspedes, porque a lei portuguesa nos obriga a registá-los.\n\nSe o fizeres agora, à chegada é só entrar.",
   "Hello {nome},\n\nYou arrive on {checkin} and your online check-in is still to do. We need the details of every guest, because Portuguese law requires us to register them.\n\nIf you do it now, you can go straight in when you arrive.",
   "Hola {nome}:\n\nLlegas el {checkin} y todavía falta el check-in online. Necesitamos los datos de todos los huéspedes, porque la ley portuguesa nos obliga a registrarlos.\n\nSi lo haces ahora, al llegar solo tendrás que entrar.",
   "Bonjour {nome},\n\nVous arrivez le {checkin} et votre enregistrement en ligne n'est pas encore fait. Nous avons besoin des données de tous les voyageurs, car la loi portugaise nous oblige à les enregistrer.\n\nSi vous le faites maintenant, vous n'aurez plus qu'à entrer à votre arrivée.")}),
 mail("today","3. Hoje é o dia do check-in",{button:"maps",summary:true,
  subject:t("É hoje! Esperamos por ti em {alojamento}","Today is the day! See you at {alojamento}","¡Es hoy! Te esperamos en {alojamento}","C'est aujourd'hui ! Nous vous attendons à {alojamento}"),
  title:t("Hoje é o dia","Today is the day","Hoy es el día","C'est le grand jour"),
  body:t("Olá {nome},\n\nHoje recebemos-te em {alojamento}. Podes entrar a partir das {hora_checkin}.\n\nSe precisares de códigos de acesso, enviamo-los cerca de uma hora antes do check-in. Boa viagem!",
   "Hello {nome},\n\nWe look forward to welcoming you to {alojamento} today. You can check in from {hora_checkin}.\n\nIf you need access codes, we will send them about one hour before check-in. Have a good trip!",
   "Hola {nome}:\n\nHoy te recibimos en {alojamento}. Puedes entrar a partir de las {hora_checkin}.\n\nSi necesitas códigos de acceso, te los enviaremos aproximadamente una hora antes del check-in. ¡Buen viaje!",
   "Bonjour {nome},\n\nNous vous accueillons aujourd'hui à {alojamento}. Vous pouvez entrer à partir de {hora_checkin}.\n\nSi vous avez besoin de codes d'accès, nous vous les enverrons environ une heure avant l'arrivée. Bon voyage !")}),
 mail("codes","4. Códigos de acesso",{button:"guide",codes:true,
  subject:t("Os teus códigos de acesso a {alojamento}","Your access codes for {alojamento}","Tus códigos de acceso a {alojamento}","Vos codes d'accès pour {alojamento}"),
  title:t("Já podes entrar","Ready for you to come in","Ya puedes entrar","Vous pouvez entrer"),
  body:t("Olá {nome},\n\nA partir das {hora_checkin} usa estes códigos para entrar. Guarda este email e não partilhes os códigos com pessoas fora da reserva.\n\nMorada: {morada}\n\nNo livro de informações tens o Wi-Fi, as regras e as nossas sugestões na zona.",
   "Hello {nome},\n\nFrom {hora_checkin} you can use these codes to get in. Keep this email and please do not share the codes with anyone outside your booking.\n\nAddress: {morada}\n\nThe guest guide has the Wi-Fi details, house rules and our local tips.",
   "Hola {nome}:\n\nA partir de las {hora_checkin} usa estos códigos para entrar. Guarda este correo y no compartas los códigos con personas ajenas a la reserva.\n\nDirección: {morada}\n\nEn la guía del huésped tienes el Wi-Fi, las normas y nuestras recomendaciones de la zona.",
   "Bonjour {nome},\n\nÀ partir de {hora_checkin}, utilisez ces codes pour entrer. Conservez cet e-mail et ne partagez pas les codes avec des personnes extérieures à la réservation.\n\nAdresse : {morada}\n\nLe guide du séjour contient le Wi-Fi, le règlement et nos bonnes adresses.")}),
 mail("care","5. Está tudo bem?",{button:"guide",
  subject:t("Está tudo a correr bem, {nome}?","Is everything going well, {nome}?","¿Va todo bien, {nome}?","Tout se passe bien, {nome} ?"),
  title:t("Está tudo a correr bem?","Is everything going well?","¿Va todo bien?","Tout se passe bien ?"),
  body:t("Olá {nome},\n\nEsperamos que já te sintas em casa. Se faltar alguma coisa ou algo não estiver como esperavas, diz-nos agora, para ainda o podermos resolver durante a tua estadia.\n\nLiga para {telefone} ou responde a este email.",
   "Hello {nome},\n\nWe hope you already feel at home. If anything is missing or not as you expected, tell us now so we can put it right during your stay.\n\nCall {telefone} or reply to this email.",
   "Hola {nome}:\n\nEsperamos que ya te sientas como en casa. Si falta algo o algo no es como esperabas, dínoslo ahora para poder resolverlo durante tu estancia.\n\nLlama al {telefone} o responde a este correo.",
   "Bonjour {nome},\n\nNous espérons que vous vous sentez déjà chez vous. S'il manque quelque chose ou si quelque chose ne va pas, dites-le-nous maintenant afin que nous puissions y remédier pendant votre séjour.\n\nAppelez le {telefone} ou répondez à cet e-mail.")}),
 mail("leaving","6. Amanhã é o check-out",{
  subject:t("Amanhã é o teu check-out em {alojamento}","Your check-out at {alojamento} is tomorrow","Mañana es tu check-out en {alojamento}","Votre départ de {alojamento} est demain"),
  title:t("Amanhã é dia de check-out","Check-out is tomorrow","Mañana es el check-out","Le départ est demain"),
  body:t("Olá {nome},\n\nO check-out é amanhã, até às {hora_checkout}. Antes de saíres:\n\n- Confirma que não te esqueces de nada, sobretudo carregadores e documentos\n- Fecha as janelas e desliga o ar condicionado\n- Deixa as chaves onde as encontraste\n\nSe quiseres sair mais tarde, fala connosco. Se houver disponibilidade, ajudamos.",
   "Hello {nome},\n\nCheck-out is tomorrow, by {hora_checkout}. Before you leave:\n\n- Check that you have everything, especially chargers and documents\n- Close the windows and turn off the air conditioning\n- Leave the keys where you found them\n\nIf you would like to leave later, let us know. We will help if there is availability.",
   "Hola {nome}:\n\nEl check-out es mañana, hasta las {hora_checkout}. Antes de salir:\n\n- Comprueba que no olvidas nada, sobre todo cargadores y documentos\n- Cierra las ventanas y apaga el aire acondicionado\n- Deja las llaves donde las encontraste\n\nSi quieres salir más tarde, avísanos. Si hay disponibilidad, te ayudamos.",
   "Bonjour {nome},\n\nLe départ est demain, avant {hora_checkout}. Avant de partir :\n\n- Vérifiez que vous n'oubliez rien, surtout les chargeurs et les documents\n- Fermez les fenêtres et éteignez la climatisation\n- Laissez les clés là où vous les avez trouvées\n\nSi vous souhaitez partir plus tard, dites-le-nous. Nous vous aiderons selon les disponibilités.")}),
 mail("review","7. Como correu a estadia?",{button:"review",
  subject:t("Como correu a tua estadia em {alojamento}?","How was your stay at {alojamento}?","¿Qué tal tu estancia en {alojamento}?","Comment s'est passé votre séjour à {alojamento} ?"),
  title:t("Obrigado pela tua visita","Thank you for staying with us","Gracias por tu visita","Merci de votre visite"),
  body:t("Olá {nome},\n\nFoi um gosto receber-te. Como correu a estadia?\n\nA tua opinião ajuda outros viajantes a escolher e ajuda-nos a melhorar. Demora um minuto.\n\nEsperamos voltar a ver-te em breve.",
   "Hello {nome},\n\nIt was a pleasure to have you with us. How was your stay?\n\nYour review helps other travellers choose and helps us improve. It only takes a minute.\n\nWe hope to see you again soon.",
   "Hola {nome}:\n\nHa sido un placer recibirte. ¿Qué tal la estancia?\n\nTu opinión ayuda a otros viajeros a elegir y a nosotros a mejorar. Se tarda un minuto.\n\nEsperamos volver a verte pronto.",
   "Bonjour {nome},\n\nCe fut un plaisir de vous accueillir. Comment s'est passé votre séjour ?\n\nVotre avis aide d'autres voyageurs à choisir et nous aide à progresser. Cela prend une minute.\n\nAu plaisir de vous revoir bientôt.")}),
 wa("wa-confirm","Confirmação (sem email)",{button:"checkin",summary:true,
  body:t("Olá {nome}! A tua reserva em {alojamento} está confirmada. Para entrares sem esperas, faz já o check-in online:","Hello {nome}! Your booking at {alojamento} is confirmed. To skip the wait on arrival, complete your online check-in now:","¡Hola {nome}! Tu reserva en {alojamento} está confirmada. Para entrar sin esperas, haz ahora el check-in online:","Bonjour {nome} ! Votre réservation à {alojamento} est confirmée. Pour entrer sans attendre, faites dès maintenant votre enregistrement en ligne :")}),
 wa("wa-codes","Códigos de acesso",{codes:true,button:"maps",
  body:t("Olá {nome}! Já podes entrar em {alojamento} a partir das {hora_checkin}. Estes são os teus códigos. Se precisares de ajuda para entrar, responde por aqui.","Hello {nome}! You can check in at {alojamento} from {hora_checkin}. Here are your codes. If you need help getting in, just reply here.","¡Hola {nome}! Ya puedes entrar en {alojamento} a partir de las {hora_checkin}. Estos son tus códigos. Si necesitas ayuda para entrar, responde por aquí.","Bonjour {nome} ! Vous pouvez entrer à {alojamento} à partir de {hora_checkin}. Voici vos codes. Si vous avez besoin d'aide pour entrer, répondez ici.")}),
 wa("wa-care","Está tudo bem? (sem email)",{
  body:t("Olá {nome}! Está tudo a correr bem em {alojamento}? Se precisares de alguma coisa, responde por aqui.","Hello {nome}! Is everything going well at {alojamento}? If you need anything, just reply here.","¡Hola {nome}! ¿Va todo bien en {alojamento}? Si necesitas algo, responde por aquí.","Bonjour {nome} ! Tout se passe bien à {alojamento} ? Si vous avez besoin de quoi que ce soit, répondez ici.")}),
];
const JOURNEY:{trigger:Partial<Trigger>&{type:Trigger["type"]},steps:[string,Partial<Step>?][]}[]=[
 {trigger:{type:"created"},steps:[["confirm"],["wa-confirm",{condition:"no_email"}]]},
 {trigger:{type:"time",anchor:"arrival",when:"before",amount:2,unit:"days",at:"10:00"},steps:[["checkin",{condition:"checkin_missing"}]]},
 {trigger:{type:"time",anchor:"arrival",when:"same",amount:0,unit:"days",at:"09:00"},steps:[["today"]]},
 {trigger:{type:"time",anchor:"arrival",when:"before",amount:1,unit:"hours"},steps:[["codes"],["wa-codes"]]},
 {trigger:{type:"time",anchor:"arrival",when:"after",amount:1,unit:"days",at:"11:00"},steps:[["care"],["wa-care",{condition:"no_email"}]]},
 {trigger:{type:"time",anchor:"departure",when:"before",amount:1,unit:"days",at:"18:00"},steps:[["leaving"]]},
 {trigger:{type:"time",anchor:"departure",when:"after",amount:2,unit:"hours"},steps:[["review"]]},
];
export const journeyBranches=(templateId:(key:string)=>string,id:()=>string):Branch[]=>JOURNEY.map(b=>({id:id(),trigger:triggerSchema.parse(b.trigger),steps:b.steps.map(([key,s])=>({id:id(),templateId:templateId(key),active:true,delay:0,delayUnit:"hours" as const,condition:"always" as const,...s}))}));
