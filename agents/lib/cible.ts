// Cible de prospection en cours (26/11, décision de Broise après 504 artisans contactés et 0 intéressé).
// « independants » : photographes et coachs sportifs qui ont un site, sans réservation en ligne, avec moins de 50 avis
// Google (tests du 26/11 : docs projet « nouvelle-cible » ; 1/12, décision de Broise : les tarifs affichés ne comptent
// plus, plafond d'avis passé de 30 à 50).
//   - Loïc ne prospecte plus d'artisans en automatique : il cherche ces indépendants (prospection-independants.ts).
//   - Sid leur fait une maquette « indépendant » (demo-independant.ts), Valérie un e-mail adapté.
//   - L'envoi ne fait plus partir de PREMIER e-mail à un artisan : seulement à la cible. Les relances des artisans
//     déjà contactés continuent.
// Pour revenir aux artisans : CIBLE = "artisans".
// Lu par les agents ET par le tableau de bord : il n'importe rien.

export const CIBLE: "artisans" | "independants" = "independants";

/**
 * Métiers de la nouvelle cible (valeur de prospects.category).
 * 2/12 (demande de Broise, après le STOP d'une coach en bilans de compétences contactée comme « coach sportif ») :
 * « Bilan de compétences » = cible À PART (campagne CAMPAGNE_BILANS, créée en pause) : maquette dans le style des coachs
 * en développement personnel, textes sur le bilan de compétences. Plus jamais rangé en « Coach sportif ».
 */
export const METIERS_INDEPENDANTS = ["Photographe", "Coach sportif", "Bilan de compétences"] as const;
export type MetierIndep = (typeof METIERS_INDEPENDANTS)[number];

export const estIndependant = (categorie: string | null | undefined): categorie is MetierIndep =>
  (METIERS_INDEPENDANTS as readonly string[]).includes(categorie ?? "");

/** Recherche Google pour chaque métier. */
export const RECHERCHE_METIER: Record<MetierIndep, string> = {
  "Photographe": "photographe",
  "Coach sportif": "coach sportif",
  "Bilan de compétences": "bilan de compétences",
};

/** Campagnes (2/12) : photographes et coachs ensemble ; bilans de compétences à part, pour ne pas refaire l'erreur. */
export const CAMPAGNE_PRINCIPALE = "Photographes et coachs";
export const CAMPAGNE_BILANS = "Bilans de compétences";
export const METIER_BILAN = "Bilan de compétences" satisfies MetierIndep;
export const campagneDuMetier = (m: string | null | undefined) => (m === METIER_BILAN ? CAMPAGNE_BILANS : CAMPAGNE_PRINCIPALE);

/**
 * Reconnaît un professionnel du bilan de compétences / coaching professionnel : sur le NOM (pluriel et majuscules
 * compris : « Bilans de Compétences » passait à travers le 2/12), ou sur le texte de son site quand il en parle
 * plusieurs fois et ne parle presque pas de sport.
 */
const BILAN_NOM = /bilans?\s+de\s+comp[ée]tences?|\bbilan\s+pro|coach(?:ing)?\s+(?:professionnel|de\s+carri[eè]re|carri[eè]re|emploi)|reconversion\s+pro|outplacement|orientation\s+professionnelle|accompagnement\s+(?:de\s+|à\s+la\s+)?reconversion/i;
export function estBilanCompetences(nom: string | null | undefined, texteSite?: string | null): boolean {
  if (nom && BILAN_NOM.test(nom)) return true;
  if (!texteSite) return false;
  const t = texteSite.toLowerCase();
  const bilan = (t.match(/bilans?\s+de\s+comp[ée]tences?|reconversion\s+professionnelle|outplacement|orientation\s+professionnelle|qualiopi/g) ?? []).length;
  const sport = (t.match(/musculation|fitness|cardio|remise en forme|perte de poids|running|crossfit|renforcement musculaire|s[ée]ance de sport/g) ?? []).length;
  return bilan >= 3 && sport <= 1;
}

/** Règle de sélection (validée par Broise le 26/11 ; 1/12 : 50 avis au lieu de 30, tarifs affichés acceptés). */
export const AVIS_MAX = 50;

/** Réservation en ligne : plateformes connues ou modules de réservation des créateurs de sites. */
export const RESA = /resalib\.fr|doctolib\.fr|planity\.com|calendly\.com|cal\.com\/|crenolibre\.fr|medoucine\.com|treatwell\.fr|booksy\.com|fresha\.com|simplybook\.|acuityscheduling|setmore\.com|zcal\.co|tidycal|agendize|clicrdv|rdv360|book-online|bookings-checkout|services-page|wix-bookings|webador[^"']*booking|reservation en ligne|réservation en ligne|réserver en ligne|prendre (?:un )?(?:rdv|rendez-vous) en ligne/i;

/**
 * 30/11 (demande de Broise) : fiches Google qui ne sont PAS un indépendant (Sid leur faisait une maquette, puis Coco les
 * écartait : CCAS, photo-club, association sportive, agence…). Écartées par Loïc dès la recherche, sur le nom.
 */
export const PAS_INDEPENDANT = new RegExp([
  "\\bc\\.?c\\.?a\\.?s\\b", "\\bmairie\\b", "\\bville d[e']", "\\bcommune d[e']", "centre communal", "centre social", "maison de quartier",
  "\\bm\\.?j\\.?c\\b", "office de tourisme", "\\bassociation\\b", "\\bassos?\\b", "\\bclub\\b", "\\bamicale\\b", "f[ée]d[ée]ration",
  "\\bcomit[ée]\\b", "\\bligue\\b", "union sportive", "\\bstade\\b", "\\bgymnase\\b", "centre sportif", "complexe sportif", "salle de sport", "basic.?fit", "fitness park",
  "keep cool", "orange bleue", "neoness", "\\bagence\\b", "\\bagency\\b", "communication", "marketing", "\\blyc[ée]e\\b",
  "\\bcoll[èe]ge\\b", "[ée]cole", "universit", "\\biut\\b", "\\bcci\\b", "chambre d[e']", "\\bsyndicat\\b", "\\behpad\\b",
  // 2/12 : « bilan de compétences » n'est plus écarté ici : c'est une cible à part (estBilanCompetences, vu AVANT ce filtre).
  "h[ôo]pital", "clinique", "orientation scolaire",
].join("|"), "i");

/** Sigles d'associations sportives en capitales (ASLTT, A.S. Lille…) : sensible à la casse. */
const SIGLE_ASSO = /^(?:A\.?S\.?|U\.?S\.?)(?:[A-Z]{1,5}\b|\s)/;

export const nEstPasIndependant = (nom: string | null | undefined): boolean =>
  Boolean(nom && (PAS_INDEPENDANT.test(nom) || SIGLE_ASSO.test(nom.trim())));

/**
 * 2/12 (demande de Broise : « que Loïc et Coco ne laissent plus passer d'erreurs comme ça ») : le métier de la fiche
 * colle-t-il à ce que Google a renvoyé ? Utilisé par Loïc (à la recherche, puis avec le texte du site, et en rattrapage),
 * par Coco (vérification par le code, avant toute relecture) et à l'envoi (dernier filet).
 *   - pas un indépendant (club, collectivité, agence…) → écarter ;
 *   - un bilan de compétences rangé ailleurs → le ranger en « Bilan de compétences » ;
 *   - un autre métier (sophrologue, naturopathe, kiné, institut de beauté… pour un coach ; studio de yoga, imprimerie,
 *     magasin… pour un photographe) → écarter, sauf si le nom dit AUSSI le métier cherché (« Coach sportif & naturopathe »).
 */
const AUTRES_METIERS_COACH: [RegExp, string][] = [
  [/sophrolog/i, "sophrologue"], [/naturopath/i, "naturopathe"], [/hypno/i, "hypnothérapeute"],
  [/psycholog|psychoth[ée]rap|psychopratic|psychanaly/i, "psychologue ou psychothérapeute"], [/nutrition|di[ée]t[ée]tic/i, "nutritionniste ou diététicien"],
  [/ost[ée]opath|[ée]tiopath|chiropract/i, "ostéopathe"], [/kin[ée]sith[ée]rap|\bkin[ée]\b/i, "kinésithérapeute"], [/r[ée]flexolog/i, "réflexologue"],
  [/masseu|massage|spa\b/i, "massage"], [/[ée]nerg[ée]tic|magn[ée]tis|reiki|chaman|voyan|m[ée]dium|astrolog/i, "soins énergétiques"],
  [/podolog|infirmi|m[ée]decin|docteur|\bdr\.?\s|pharmac|orthophon/i, "santé"], [/coiff|esth[ée]ti|onglerie|beaut[ée]|barbier|tatou|maquill/i, "beauté"],
  [/auto-?[ée]cole|avocat|comptab|immobili|assuranc|traiteur|restaurant|boutique|magasin/i, "commerce ou service"],
  [/photograph|vid[ée]aste/i, "photographe"],
];
const AUTRES_METIERS_PHOTO: [RegExp, string][] = [
  [/yoga|pilates|fitness|danse|coach/i, "sport ou coaching"], [/imprim|reprograph|photomaton|magasin|boutique|\bfnac\b|\blabo\b|laboratoire/i, "commerce photo ou imprimerie"],
  [/coiff|esth[ée]ti|onglerie|beaut[ée]|tatou|maquill/i, "beauté"], [/agence|immobili|mariage cl[ée] en main|wedding planner|traiteur|location/i, "autre service"],
];
const MOTS_COACH = /coach|sport|fitness|yoga|pilates|running|training|entra[iî]n|muscu|remise en forme|boxe|cross-?fit|personal/i;
const MOTS_PHOTO = /photo|vid[ée]o|studio|image|film|shooting/i;

export type VerifMetier =
  | { ok: true }
  | { ok: false; action: "ecarter"; pourquoi: string }
  | { ok: false; action: "ranger"; metier: MetierIndep; pourquoi: string };

export function verifierMetier(nom: string | null | undefined, categorie: string | null | undefined, texteSite?: string | null): VerifMetier {
  if (nEstPasIndependant(nom)) return { ok: false, action: "ecarter", pourquoi: "Pas un indépendant (club, association, collectivité, agence, école…)." };
  const n = nom ?? "";
  if (categorie === "Photographe") {
    const autre = AUTRES_METIERS_PHOTO.find(([re]) => re.test(n));
    // « Photo » dans le nom sauve un studio de yoga-photo, jamais une imprimerie ou un magasin.
    if (autre && (autre[1].startsWith("commerce") || !/photo/i.test(n))) return { ok: false, action: "ecarter", pourquoi: `Autre métier (${autre[1]}) : pas un photographe.` };
    if (!MOTS_PHOTO.test(n) && texteSite) {
      const t = texteSite.toLowerCase();
      if ((t.match(/photo|shooting|s[ée]ance photo|reportage/g) ?? []).length < 2) return { ok: false, action: "ecarter", pourquoi: "Son site ne parle pas de photo : pas un photographe." };
    }
    return { ok: true };
  }
  if (categorie === "Coach sportif" || categorie === "Bilan de compétences") {
    if (estBilanCompetences(n, texteSite)) {
      return categorie === "Bilan de compétences" ? { ok: true }
        : { ok: false, action: "ranger", metier: "Bilan de compétences", pourquoi: "Bilan de compétences, pas coach sportif." };
    }
    const autre = AUTRES_METIERS_COACH.find(([re]) => re.test(n));
    if (autre && !(categorie === "Coach sportif" ? MOTS_COACH : /coach|bilan|carri[eè]re|reconversion/i).test(n.replace(autre[0], ""))) {
      return { ok: false, action: "ecarter", pourquoi: `Autre métier (${autre[1]}) : pas la cible.` };
    }
    if (categorie === "Coach sportif" && texteSite) {
      const t = texteSite.toLowerCase();
      const sport = (t.match(/sport|fitness|musculation|cardio|remise en forme|perte de poids|running|course|yoga|pilates|entra[iî]nement|renforcement|boxe|s[ée]ance/g) ?? []).length;
      const ailleurs = AUTRES_METIERS_COACH.slice(0, 11).find(([re]) => (t.match(new RegExp(re.source, "gi")) ?? []).length >= 3);
      if (ailleurs && sport <= 1) return { ok: false, action: "ecarter", pourquoi: `Son site parle de ${ailleurs[1]}, pas de sport.` };
    }
    return { ok: true };
  }
  return { ok: true };
}

/**
 * Départements parcourus, dans l'ordre. 30/11 (demande de Broise : la zone du Nord s'épuisait en une semaine) : toute la
 * France métropolitaine, par proximité : Hauts-de-France, Île-de-France, Grand Est, Normandie, Centre, Bourgogne-Franche-Comté,
 * Pays de la Loire, Bretagne, Nouvelle-Aquitaine, Auvergne-Rhône-Alpes, Occitanie, Provence-Alpes-Côte d'Azur, Corse.
 */
export const DEPARTEMENTS_INDEPENDANTS: string[] = [
  "59", "62", "80", "02", "60",
  "75", "92", "93", "94", "95", "78", "91", "77",
  "08", "51", "10", "52", "55", "54", "57", "88", "67", "68",
  "76", "27", "14", "61", "50",
  "28", "45", "41", "37", "18", "36",
  "89", "21", "58", "71", "70", "25", "39", "90",
  "72", "53", "49", "44", "85",
  "35", "22", "29", "56",
  "86", "79", "17", "16", "87", "23", "19", "24", "33", "47", "40", "64",
  "03", "63", "15", "43", "42", "69", "01", "71", "38", "26", "07", "73", "74",
  "46", "12", "48", "30", "34", "11", "66", "09", "31", "32", "65", "81", "82",
  "13", "83", "84", "04", "05", "06",
  "2A", "2B",
].filter((d, i, t) => t.indexOf(d) === i);

/** Plafond mensuel de recherches Google de Loïc (1 000 gratuites chez Google, on garde une marge). Une recherche = jusqu'à 20 fiches. */
export const PLAFOND_RECHERCHES_MOIS = 950;
/** Recherches Google par passage automatique de Loïc (2 passages par jour). */
export const RECHERCHES_PAR_PASSAGE = 15;

/**
 * 1/12 (demande de Broise : « beaucoup de recherches pour pas beaucoup de résultats ») : avant chaque recherche payante,
 * Loïc fait la même recherche « identifiants seulement » (Text Search Essentials IDs Only, quota Google bien plus grand).
 * Une page dont moins de NOUVELLES_MIN fiches sont inconnues n'est pas demandée en recherche complète.
 */
export const NOUVELLES_MIN = 5; // 1/12 après-midi (décision de Broise) : 3 → 5, le quota va d'abord aux villes neuves
/**
 * Recherches « identifiants seulement » : SANS plafond de gratuité chez Google (grille tarifaire, 1/12). Limites
 * gardées seulement pour la durée du passage (Sid et Valérie tournent ensuite dans le même lancement de 60 min).
 */
export const RECHERCHES_IDS_PAR_PASSAGE = 400;
export const DUREE_EXPLORATION_MS = 9 * 60_000;
/**
 * Pages laissées de côté (moins de NOUVELLES_MIN fiches nouvelles) : Loïc y revient quand il n'a plus de couple
 * métier + commune jamais cherché, et seulement si la recherche date de plus de JOURS_AVANT_REVOIR jours (de
 * nouvelles fiches apparaissent aussi avec le temps). Il paie alors dès qu'une page a au moins une fiche nouvelle.
 */
export const JOURS_AVANT_REVOIR = 30;
