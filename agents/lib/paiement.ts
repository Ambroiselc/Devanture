// Formules et liens de paiement Stripe de PRODUCTION (créés par le workflow « Stripe — catalogue »).
// Lus par le tableau de bord (carte « Liens de paiement », fiche d'appel), par Inès (agents/lib/redaction-reponse.ts),
// par Valérie (ligne de prix) et par Coco. Les liens sont des adresses publiques : ce ne sont pas des secrets.
// Si le catalogue change, relancer le workflow en production et recopier ici les adresses de son résumé.
//
// 16/12 (décision de Broise : « supprime les autres offres, fais 2 offres, une Essentiel et une Pro sans grande différence
// de prix, mais où la Pro donne une vraie plus-value ») : DEUX formules pour tout le monde, 0 € de création, sans engagement,
// le premier mois payé à la commande. Essentiel 19 €/mois, Pro 29 €/mois (prix choisis par Broise le 16/12).
// Plus de création payante, plus de « 0 € de départ sur 12 mois », plus de tarif de lancement ni de code LANCEMENT.
// JAMAIS d'avis Google en contrepartie d'un avantage (interdit par Google et par la loi).

/** Prix mensuels en euros. À changer AUSSI dans agents/stripe-catalogue.ts (et sur le site vitrine, et dans les CGV). */
export const PRIX_ESSENTIEL = 19;
export const PRIX_PRO = 29;

/** Ce que comprend chaque formule, en une phrase (Inès, fiche d'appel). */
export const CONTENU_ESSENTIEL =
  "un site d'une page avec vos prestations, la réservation en ligne, une galerie jusqu'à 30 photos, une partie « à propos » et un formulaire de contact, le nom de domaine, l'hébergement et une modification par mois";
export const CONTENU_PRO =
  "tout l'Essentiel, plus une page par type de séance (jusqu'à 5) écrite pour ressortir sur Google, votre fiche Google (celle que vous avez déjà) tenue à jour : photos, horaires, une publication par mois et les réponses aux avis, un acompte payé en ligne à la réservation pour éviter les rendez-vous non honorés, des modifications sans limite faites sous 48 h, et un petit bilan chaque mois des visites et des réservations";

/** « 19 € par mois », « 29 € par mois ». */
export const PHRASE_PRIX_ESSENTIEL = `${PRIX_ESSENTIEL} € par mois`;
export const PHRASE_PRIX_PRO = `${PRIX_PRO} € par mois`;
/** Ce qui vaut pour les deux formules. */
export const CONDITIONS = "sans frais de création et sans engagement";

/** 16/12 : ligne ajoutée PAR LE CODE sous le lien de la maquette, dans le premier e-mail et la relance du groupe « avec prix »
 *  (test A/B, groupeAvecPrix). Coco l'accepte telle quelle (agents/lib/coco.ts) : ne la changer qu'ici. Elle doit commencer
 *  par PREFIXE_LIGNE_PRIX (lu par la base, migration 20261216000000, et par relance.ts). */
/** 17/12 (Broise : « revient à partir de », formulation bizarre) : « coûte à partir de ». Préfixe raccourci pour reconnaître
 *  l'ancienne et la nouvelle phrase (migration 20261217000000). */
export const PREFIXE_LIGNE_PRIX = "Si elle vous plaît, le site complet";
export const LIGNE_PRIX_INDEPENDANT = `${PREFIXE_LIGNE_PRIX} coûte à partir de ${PHRASE_PRIX_ESSENTIEL}, ${CONDITIONS}.`;
/** Lignes de prix déjà écrites dans des e-mails pas encore partis (16/12 matin : formule unique à 22 €). Acceptées par Coco. */
export const LIGNES_PRIX_ANCIENNES = [
  "Si elle vous plaît, le site complet revient à 22 € par mois, sans frais de création et sans engagement.",
  "Si elle vous plaît, le site complet revient à partir de 19 € par mois, sans frais de création et sans engagement.",
];

/** 16/12 (Broise : « 2 types d'e-mails, un avec le prix, un sans ») : test A/B. La moitié des photographes et coachs a le
 *  prix dans le premier e-mail, l'autre non, tiré une fois pour toutes d'après l'identifiant du prospect (stable : une
 *  réécriture demandée par Coco reste dans le même groupe). La relance suit le premier e-mail (prix s'il l'avait).
 *  Résultat : colonne emails.avec_prix (migration 20261216000000, remplie par la base d'après le texte). */
export function groupeAvecPrix(prospectId: string): boolean {
  let h = 0;
  for (const ch of prospectId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 2 === 0;
}

export interface LienPaiement {
  cle: string;
  formule: "Essentiel" | "Pro";
  titre: string;
  prix: string;
  url: string;
}

/** Liens de production (workflow « Stripe — catalogue », 16/12). Les anciens liens sont désactivés par ce workflow. */
export const LIENS_PAIEMENT: LienPaiement[] = [
  { cle: "essentiel", formule: "Essentiel", titre: "Premier mois, puis chaque mois", prix: `${PRIX_ESSENTIEL} €/mois`, url: "https://buy.stripe.com/cNi6oHafZcn85fk5efbo409" },
  { cle: "pro", formule: "Pro", titre: "Premier mois, puis chaque mois", prix: `${PRIX_PRO} €/mois`, url: "https://buy.stripe.com/4gM6oH3RB3QC0Z4367bo40a" },
];

/** Texte pour le message système d'Inès : quel lien, et quand. */
export function liensPourInes(): string {
  const l = (cle: string) => LIENS_PAIEMENT.find((x) => x.cle === cle)!.url;
  return [
    "Liens de paiement (à n'utiliser que si la personne a CLAIREMENT choisi sa formule et veut commander ; la réponse sera relue par Ambroise) :",
    `- Essentiel, premier mois à payer maintenant (${PRIX_ESSENTIEL} €/mois, ${CONDITIONS}) : ${l("essentiel")}`,
    `- Pro, premier mois à payer maintenant (${PRIX_PRO} €/mois, ${CONDITIONS}) : ${l("pro")}`,
    "- Mets le lien seul sur sa ligne et ajoute : « En payant, vous acceptez les conditions générales : devanture-artisans.fr/cgv ».",
    "- S'il n'a pas encore choisi entre Essentiel et Pro, demande-lui laquelle au lieu d'envoyer un lien.",
  ].join("\n");
}

/** Le lien d'après la clé lue chez Stripe : les liens portent en métadonnée « lien_<prix> » (stripe-catalogue.ts). */
export function lienParCle(cle: string | null | undefined): LienPaiement | undefined {
  const c = (cle ?? "").replace(/^lien_/, "").replace(/_\d+$/, "");
  return LIENS_PAIEMENT.find((x) => x.cle === c);
}

/** Ce qu'un paiement veut dire, d'après la clé de son lien (relève des paiements, page Clients). Toujours une commande
 *  « sans frais » (0 € de création, premier mois payé) : pas de nouvelle valeur en base. */
export function infosLien(cle: string | null | undefined):
  | { type: "commande"; formule: "essentiel" | "pro"; paiement: "creation" | "sans_frais"; lancement: boolean }
  | { type: "abonnement"; formule: "essentiel" | "pro" }
  | null {
  const l = lienParCle(cle);
  if (!l) return null;
  return { type: "commande", formule: l.formule === "Pro" ? "pro" : "essentiel", paiement: "sans_frais", lancement: false };
}
