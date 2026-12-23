// Outils de la boîte mail : adresses de réponse par prospect, nettoyage des messages,
// et garde-fous codés en dur (ils ne dépendent pas de l'IA) pour l'agente des réponses.

/**
 * Adresse de réponse propre à un prospect : ambroise@devanture-artisans.fr → ambroise+p-<id>@devanture-artisans.fr.
 * Quand l'artisan répond, on sait exactement de qui vient la réponse, même s'il écrit depuis une autre adresse.
 */
export function adresseReponse(base: string, prospectId: string): string {
  const m = base.trim().match(/^(.*<)?\s*([^<>\s@+]+)(\+[^@]*)?@([^<>\s]+?)\s*(>)?$/);
  if (!m) return base;
  const [, avant = "", local, , domaine, apres = ""] = m;
  return `${avant}${local}+p-${prospectId}@${domaine}${apres}`;
}

const TAG = /\+p-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})@/i;

/** Identifiant du prospect caché dans l'adresse de réponse, s'il y en a un. */
export function prospectDepuisAdresse(adresse: string | null): string | null {
  return adresse?.match(TAG)?.[1]?.toLowerCase() ?? null;
}

/** Simple adresse e-mail extraite d'un « Nom <adresse> ». */
export function adresseSeule(texte: string): string {
  return (texte.match(/<([^>]+)>/)?.[1] ?? texte).trim().toLowerCase();
}

/**
 * Garde le message de l'artisan sans l'historique cité en dessous
 * (« Le 26 oct. 2026, Ambroise a écrit : », lignes commençant par « > », « De : … »).
 */
export function sansCitation(texte: string): string {
  const lignes = texte.replace(/\r/g, "").split("\n");
  // 15/12 : Gmail coupe souvent « Le mar. 15 déc. 2026 à 16:28, Ambroise <\nadresse> a écrit : » sur deux lignes.
  const fin = lignes.findIndex((l, i) =>
    /^\s*>/.test(l)
    || /^\s*(le|on)\s.{3,120}(a écrit|wrote)\s*:?\s*$/i.test(l)
    || /^\s*(le|on)\s.{3,160}(a écrit|wrote)\s*:?\s*$/i.test(`${l} ${lignes[i + 1] ?? ""}`) && /^\s*(le|on)\s.*\d/i.test(l)
    || /^\s*-{2,}\s*(message d'origine|original message|message transféré)/i.test(l)
    || /^\s*(de|from)\s*:\s*.+@/i.test(l)
    || /^\s*_{5,}\s*$/.test(l));
  const garde = (fin === -1 ? lignes : lignes.slice(0, fin)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return garde || texte.trim();
}

/** Demande de désinscription claire : « STOP », « désinscrire », « ne plus m'écrire », « supprimez ce site » (27/11)… */
export function demandeStop(sujet: string, texte: string): boolean {
  const debut = sansCitation(texte).slice(0, 400);
  if (/^\s*stop\b/i.test(debut) || /^\s*(re\s*:\s*)?stop\s*$/i.test(sujet)) return true;
  return /d[ée]sinscri|d[ée]sabonn|ne (plus|jamais) (me |nous )?(recontacter|contacter|[ée]crire|envoyer)|retirez[- ]moi|supprimez (mon|notre) adresse|arr[êe]tez de m|(supprim|retir|effac)(er|ez)\s+(ce|le|mon|cette|la|votre)\s+(site|maquette|page)/i
    .test(debut);
}

/**
 * 7/12 (demande de Broise : un photographe qui avait répondu « Non merci ! » était proposé à l'appel comme « chaud ») :
 * refus clair et court, reconnu par le code, sans IA. Seulement un message court (≤ 300 caractères sans la citation),
 * pour ne pas confondre avec « non merci pour le style sobre, je préfère l'autre ». Le texte de la relance
 * (« répondez simplement « non merci » ») est dans la citation, donc ignoré.
 */
export function refusClair(texte: string): boolean {
  const propre = sansCitation(texte).replace(/\s+/g, " ").trim();
  if (!propre || propre.length > 300) return false;
  return /(^|[^\p{L}])(non,? merci|pas int[ée]ress[ée]e?s?|ne (suis|sommes) pas int[ée]ress|(ne|n')?(m|nous)'?int[ée]resse(nt)? pas|ne donner(ai|ons) pas suite|j'ai d[ée]j[àa] (un|mon) site|nous avons d[ée]j[àa] (un|notre) site|pas besoin d'un site|pas besoin de site)/iu
    .test(propre);
}

/**
 * Sujets sensibles : la réponse attend TOUJOURS Broise, même si l'IA la juge simple.
 * Prix, contrat, paiement, résiliation, litige, données personnelles, rendez-vous à fixer…
 */
const SENSIBLES: [RegExp, string][] = [
  [/(^|[^\p{L}])(prix|tarif|co[ûu]t|combien|euro|devis|remise|promo|gratuit|offre de lancement)|€/iu, "prix ou tarif"],
  [/(^|[^\p{L}])(contrat|engagement|cgv|conditions g[ée]n[ée]rales|r[ée]silia|r[ée]silier|abonnement)/iu, "contrat ou abonnement"],
  [/(^|[^\p{L}])(paiement|payer|virement|factur|pr[ée]l[èe]vement|iban|carte bancaire|rembours|acompte|stripe)/iu, "paiement"],
  [/(^|[^\p{L}])(avocat|plainte|litige|mise en demeure|cnil|rgpd|donn[ée]es personnelles|ill[ée]gal|harc[eè]lement|arnaque)/iu, "juridique ou plainte"],
  [/(^|[^\p{L}])(rendez-vous|rdv|appel|rappel|(me|vous|nous) t[ée]l[ée]phoner|par t[ée]l[ée]phone|num[ée]ro de t[ée]l|disponibilit|cr[ée]neau|visio)/iu, "rendez-vous ou appel"],
  [/(^|[^\p{L}])(mot de passe|identifiant|acc[èe]s (au|à) mon site|nom de domaine|transf[ée]rer le domaine)/iu, "accès ou domaine"],
];

export function sujetsSensibles(...textes: string[]): string[] {
  const tout = textes.join("\n");
  return SENSIBLES.filter(([re]) => re.test(tout)).map(([, nom]) => nom);
}

/** « D'où tenez-vous mon adresse ? » : il faut une vraie réponse (RGPD), pas un simple accusé de réception. */
const ORIGINE_ADRESSE = /(^|[^\p{L}])(o[ùu]|comment|qui)(?!\p{L}).{0,40}(?<!\p{L})(eu|obtenu|trouv[ée]e?|r[ée]cup[ée]r[ée]e?|tenez|donn[ée]e?|avez)(?!\p{L}).{0,30}(adresse|mail|coordonn[ée]es|contact)/iu;

/**
 * 23/12 (décision de Broise : « automatise complètement les réponses à ceux qui ne sont pas intéressés ou disent Stop,
 * juste ceux qui ne pourront pas être clients ») : raisons de NE PAS répondre seule à un refus ou à un STOP.
 * Liste vide = la réponse part sans relecture. Les autres garde-fous (mots « prix », « appel », pièce jointe, nouvelle cible,
 * plafond du jour) ne comptent pas ici : le prospect est perdu, et son adresse passe en opposition juste après.
 */
export function freinsRefus(r: {
  connu: boolean;
  /** Statut de la fiche AVANT ce message. */
  statut: string | null;
  objet: string;
  /** Le message reçu, sans la citation. */
  message: string;
  /** Refus sans porte ouverte (toujours vrai pour un STOP). */
  definitif: boolean;
}): string[] {
  const raisons: string[] = [];
  if (!r.connu) raisons.push("expéditeur inconnu");
  if (r.statut === "client") raisons.push("c'est un client");
  if (r.statut === "interesse") raisons.push("il s'était dit intéressé : à toi de voir");
  if (!r.definitif) raisons.push("refus pas définitif : il pourrait encore devenir client");
  if (sujetsSensibles(r.objet, r.message).includes("juridique ou plainte")) raisons.push("juridique ou plainte");
  if (ORIGINE_ADRESSE.test(r.message)) raisons.push("demande d'où vient son adresse");
  return raisons;
}

/**
 * Bouton « Se désabonner » de la messagerie (en-tête List-Unsubscribe) : e-mail neuf, objet « STOP », vide ou écrit par
 * la messagerie. La personne n'a rien écrit : on la retire sans lui renvoyer d'e-mail.
 */
export function boutonDesabonner(objet: string, texte: string, repondA: string | null): boolean {
  if (repondA || !/^\s*stop\s*$/i.test(objet)) return false;
  return !texte.trim() || /automatically generated|g[ée]n[ée]r[ée] automatiquement/i.test(texte);
}

/** Réponse de secours à un refus, quand celle de l'IA manque ou ne respecte pas les règles. */
export const REPONSE_REFUS =
  "Bonjour,\n\nMerci d'avoir pris le temps de me répondre. C'est bien noté, je ne vous recontacterai pas.\n\nBonne continuation à vous.";

/** Confirmation d'un STOP : texte fixe, sans IA. */
export function reponseStop(avecMaquette: boolean): string {
  return `Bonjour,\n\nC'est noté, je ne vous écrirai plus.${avecMaquette ? " La maquette que j'avais préparée n'est plus en ligne." : ""}\n\nDésolé pour le dérangement.`;
}

/** Adresses d'expéditeurs qui ne sont pas des personnes (on ne leur répond jamais). */
export function expediteurMachine(adresse: string): boolean {
  if (/^(no-?reply|ne-?pas-?repondre|mailer-daemon|postmaster|bounce|notifications?|alerts?)[@+.-]/i.test(adresse)) return true;
  // 10/11 : messages des services Google (workspace@google.com : « votre essai arrive à expiration »…), jamais un artisan.
  return /@([a-z0-9-]+\.)*google\.com$/i.test(adresse.trim());
}

/** Objet d'une réponse : « Re : … » sans les « Re : Re : » qui s'empilent. */
export function objetReponse(sujet: string): string {
  const s = sujet.replace(/^\s*((re|tr|fwd?|aw)\s*:\s*)+/i, "").trim();
  return `Re: ${s || "votre message"}`.slice(0, 150);
}
