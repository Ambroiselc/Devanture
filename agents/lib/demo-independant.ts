// Modèle de maquette « indépendant » (26/11, nouvelle cible choisie par Broise : photographes et coachs sportifs).
// Ces métiers ont déjà un site, mais sans réservation en ligne (tarifs parfois affichés depuis le 1/12) : la maquette montre surtout ces deux manques
// comblés (bloc « Réserver en ligne » avec des créneaux d'exemple, prestations avec un emplacement de tarif).
// Même règle d'honnêteté que les maquettes d'artisans : aucune info inventée (pas de prix, d'avis, de diplôme,
// d'ancienneté). Ce qu'on ne sait pas s'affiche « à compléter » ; les créneaux et les photos sont marqués « exemple ».
// Ce fichier est lu par l'agent des maquettes ET par le tableau de bord ; il n'importe que ses modules (mises en page, cadrage, genre).
import { enPhrase, renderCoach } from "./demo-coach.ts";
import { renderPhotographe } from "./demo-photographe.ts";
import { avecCadrage, estEnHauteur, repartir, secondePhoto } from "./cadrage.ts";
import type { ReelIndependant } from "./site-reel.ts";
import { jetonsReels, versVraiSite, type ContenuSiteIndependant } from "./site-independant.ts";
import { devinerGenre, type Genre } from "./genre.ts";
import { humaniserContenu } from "./humain.ts";
import { avecVisionneuse } from "./visionneuse.ts";
import type { PhotoDuSite } from "./photos-site.ts";

/** 16/12 : nombre de photos du site actuel qu'il faut au moins pour remplacer les photos d'illustration (photos-site.ts). */
export const PHOTOS_SITE_MIN = 5;

export type MetierIndependant = "Photographe" | "Coach sportif";

export interface ContenuIndependant {
  modele: "independant";
  nom: string;
  metier: MetierIndependant;
  commune: string;
  /** Phrase d'accroche du haut de page. */
  accroche: string;
  intro: string;
  /** `prix` : seulement sur le site définitif, quand le client a donné son tarif (jamais inventé). */
  prestations: { titre: string; description: string; prix?: string | null }[];
  apropos: string;
  zone: string[];
  telephone?: string | null;
  email?: string | null;
  /** Palette d'avant le 27/11 (0 ou 1) : remplacée par habillage.p. */
  palette?: number;
  /** 27/11 (demande de Broise) : ce que fait la personne, pour choisir des photos qui lui ressemblent. */
  specialite?: Specialite;
  /** 27/11 : variante de la maquette (palette ; mise en page pour les coachs), choisie par Sid loin de celles des voisins. */
  habillage?: HabillageIndep;
  /** 27/11 : site définitif (Pedro) : photos, réservation et contact du client. Absent = maquette. */
  reel?: ReelIndependant;
  /** 16/12 (décision de Broise) : photographes, photos reprises de son site actuel (agents/lib/photos-site.ts), affichées
   *  à la place des photos d'illustration (sauf le portrait « À propos »). Absent ou trop peu = photos d'illustration. */
  photosSite?: PhotoDuSite[];
}

/** Spécialités reconnues (27/11) : un coach mental ne doit pas voir que des photos de musculation. */
export type Specialite = "fitness" | "running" | "yoga" | "mental" | "mariage" | "famille" | "portrait";
export const SPECIALITES: Record<MetierIndependant, Specialite[]> = {
  "Photographe": ["mariage", "famille", "portrait"],
  "Coach sportif": ["fitness", "running", "yoga", "mental"],
};

/** Variante d'une maquette (27/11 après-midi, demandes de Broise) : p = palette / couleurs (0-3) et m = mise en page (0-3),
 *  dessinées dans demo-coach.ts et demo-photographe.ts (refaites le 9/12 pour ne plus faire « gabarit »).
 *  h, s, g : champs du matin du 27/11 (haut de page, prestations, galerie), abandonnés et ignorés. */
export interface HabillageIndep { p: number; m?: number; h?: number; s?: number; g?: number }
export const NB_VARIANTES_INDEP = { p: 4, m: 4 } as const;

/** Mises en page retirées (15/12, demande de Broise) : photographe 1 « Plein cadre » (grandes photos plein écran).
 *  Plus jamais choisies ; une maquette qui en avait une s'affiche avec une autre (`miseEnPageValide`), en attendant que
 *  agents/habiller-independants.ts (« remplacer ») lui en enregistre une loin de ses voisins. */
export const MISES_EN_PAGE_RETIREES: Record<MetierIndependant, readonly number[]> = { "Photographe": [1], "Coach sportif": [] };

export function miseEnPageValide(metier: MetierIndependant, m: number, p: number): number {
  const retirees = MISES_EN_PAGE_RETIREES[metier] ?? [];
  if (!retirees.includes(m)) return m;
  const ok = Array.from({ length: NB_VARIANTES_INDEP.m }, (_, i) => i).filter((i) => !retirees.includes(i));
  return ok[p % ok.length];
}

/** La variante à afficher. Sans habillage : l'apparence d'avant le 27/11 (palette 0 ou 1). */
export function habillageDe(c: Pick<ContenuIndependant, "metier" | "palette" | "habillage">): HabillageIndep {
  const p = (c.habillage?.p ?? c.palette ?? 0) % NB_VARIANTES_INDEP.p;
  return { p, m: miseEnPageValide(c.metier, (c.habillage?.m ?? 0) % NB_VARIANTES_INDEP.m, p) };
}

/** Code court d'une variante, pour ?v= dans les aperçus : « 21 » = palette 2, mise en page 1 (« 2 » seul = mise en page 0). */
export function codeHabillageIndep(_metier: MetierIndependant, h: HabillageIndep): string {
  return `${h.p}${h.m ?? 0}`;
}
export function lireCodeHabillageIndep(metier: MetierIndependant, code: string | null): HabillageIndep | null {
  const v = (code ?? "").match(/^(\d)(\d)?$/);
  if (!v) return null;
  return habillageDe({ metier, habillage: { p: +v[1], m: +(v[2] ?? 0) } });
}

/** Toutes les combinaisons du métier, puis celle qui ressemble le moins aux voisins (même métier, même département) ;
 *  à égalité, la moins utilisée par eux, puis au hasard. */
export function choisirHabillage(metier: MetierIndependant, voisins: HabillageIndep[], hasard: () => number = Math.random): HabillageIndep {
  const toutes: HabillageIndep[] = [];
  for (let p = 0; p < NB_VARIANTES_INDEP.p; p++) for (let m = 0; m < NB_VARIANTES_INDEP.m; m++) if (!MISES_EN_PAGE_RETIREES[metier]?.includes(m)) toutes.push({ p, m });
  const vois = voisins.map((v) => habillageDe({ metier, habillage: v }));
  // La mise en page compte double : deux voisins avec la même mise en page se ressemblent même en d'autres couleurs.
  const ecart = (a: HabillageIndep, b: HabillageIndep) => Number(a.p !== b.p) + 2 * Number((a.m ?? 0) !== (b.m ?? 0));
  const note = (x: HabillageIndep) => (vois.length ? Math.min(...vois.map((v) => ecart(x, v))) : 3) * 100
    - vois.filter((v) => ecart(x, v) === 0).length * 10
    - vois.filter((v) => (v.m ?? 0) === (x.m ?? 0)).length;
  const max = Math.max(...toutes.map(note));
  const meilleures = toutes.filter((x) => note(x) === max);
  return meilleures[Math.floor(hasard() * meilleures.length)];
}

/** Devine la spécialité d'après le nom, les textes de la maquette et de son site (sans IA). */
export function detecterSpecialite(metier: MetierIndependant, texte: string): Specialite {
  const t = texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const compte = (re: RegExp) => (t.match(re) ?? []).length;
  const scores: [Specialite, number][] = metier === "Photographe"
    ? [
      ["portrait", compte(/corporate|entreprise|portrait pro|professionnel|linkedin|packshot|produit|immobilier|culinaire|headshot|cv\b/g)],
      ["famille", compte(/naissance|nouveau-ne|newborn|bebe|grossesse|maternite|famille|familial|enfant/g)],
      ["mariage", compte(/mariage|wedding|maries|fiancailles|evjf|ceremonie/g)],
    ]
    : [
      ["mental", compte(/mental|preparat\w* mental|sophro|coach(ing)? de vie|life coach|developpement personnel|hypno|confiance en soi|stress|emotion|therap|psycho|reconversion|motivation personnelle/g) * 2],
      ["yoga", compte(/yoga|pilates|stretching|meditation|respiration|souplesse/g)],
      ["running", compte(/running|course a pied|trail|marathon|athletisme|runner|semi-marathon|10 ?km/g)],
      ["fitness", compte(/musculation|fitness|crossfit|remise en forme|perte de poids|boxe|cardio|renforcement|halt[eè]ro|salle/g)],
    ];
  const [meilleur, n] = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  return n > 0 ? meilleur : metier === "Photographe" ? "mariage" : "fitness";
}

/** Photos d'illustration (Unsplash, licence libre), par spécialité : la 1re en haut de page, la dernière pour le portrait,
 *  les autres dans la galerie. Si une photo ne charge pas, elle s'efface (onerror). */
export const PHOTOS_INDEPENDANTS: Record<Specialite, string[]> = {
  mariage: [
    "1519741497674-611481863552", "1622277430358-f4d134452e2e", "1769540209420-f137f98194e8",
    "1757647630063-dd5cd82271f3", "1758810409996-583f3bad7d51", "1617724975854-70b5d0cedb0a", "1630526720753-aa4e71acf67d", "1519741196428-6a2175fa2557",
  ],
  famille: [
    "1602255680702-c47261041a97", "1685873875056-bb96de15555c", "1561524891-8e08ab8569f3", "1559734840-f9509ee5677f",
    "1542037104857-ffbb0b9155fb", "1529518152792-d08317b26e22", "1685873875872-ecd77ba5a2b0", "1573496358961-3c82861ab8f4",
  ],
  portrait: [
    "1573497019940-1c28c88b4f3e", "1560250097-0b93528c311a", "1781888681811-332968760c2a", "1500648767791-00dcc994a43e",
    "1573496359142-b8d87734a5a2", "1568602471122-7832951cc4c5", "1685760259914-ee8d2c92d2e0", "1494790108377-be9c29b29330",
  ],
  // 26/11 (avis de Broise : la 1re version « faisait généré par IA ») : photos en extérieur, plus naturelles.
  fitness: [
    // 27/11 (cadrage) : en premier la photo où l'on voit bien la personne (avant : personnes minuscules dans une aire de jeux).
    "1759300642211-4e81a270a358", "1759476532444-fa17a7131941", "1542354771-435b9f200e57",
    "1775850576250-d4296a7af153", "1746003625470-8dde780622f8", "1759300642338-c5c7cd576a22",
  ],
  running: [
    "1552674605-db6ffd4facb5", "1502904550040-7534597429ae", "1634921363975-46fa99024422",
    "1607962837359-5e7e89f86776", "1571008887538-b36bb32f4571", "1759300642338-c5c7cd576a22",
  ],
  yoga: [
    "1761035005546-62b8018b212a", "1758274535230-3641d0632878", "1506126613408-eca07ce68773",
    "1544367567-0f2fcb009e0b", "1787647089633-37e49ee2e054", "1588286840104-8957b019727f",
  ],
  // 27/11 (demande de Broise : un coach mental avait ouvert une maquette pleine de musculation)
  mental: [
    "1758273241078-8eec353836be", "1616740793717-0aca29b92221", "1461468611824-46457c0e11fd",
    "1642086545847-7b7c16631fa9", "1526779259212-939e64788e3c", "1573496358961-3c82861ab8f4",
  ],
};

const photo = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const img = (id: string, w: number, alt: string, cls = "") =>
  `<img class="${cls}" src="${photo(id, w)}" alt="${e(alt)}" loading="lazy" onerror="this.remove()">`;

// Photographe : calme, beaucoup d'air, la photo d'abord. Les coachs ont leurs couleurs dans demo-coach.ts.
const PALETTES_PHOTOGRAPHE: { fond: string; encre: string; doux: string; accent: string; accentTexte: string; carte: string; ligne: string; titre: string; texte: string; url: string }[] = [
  { fond: "#FBF8F3", encre: "#1E1B18", doux: "#6E655C", accent: "#1E1B18", accentTexte: "#FBF8F3", carte: "#FFFFFF", ligne: "#E7E0D6",
    titre: "EB Garamond", texte: "Albert Sans", url: "EB+Garamond:wght@500;600&family=Albert+Sans:wght@400;500;600" },
  { fond: "#F4F6F5", encre: "#1B2A2A", doux: "#5D6B6A", accent: "#2F5D56", accentTexte: "#FFFFFF", carte: "#FFFFFF", ligne: "#DCE3E1",
    titre: "Newsreader", texte: "Karla", url: "Newsreader:wght@500;600&family=Karla:wght@400;600" },
  { fond: "#F3F0EB", encre: "#2A2522", doux: "#6E6660", accent: "#3F4A3A", accentTexte: "#FFFFFF", carte: "#FBF9F6", ligne: "#E3DCD3",
    titre: "Literata", texte: "Public Sans", url: "Literata:wght@500;600&family=Public+Sans:wght@400;600" },
  { fond: "#FFFFFF", encre: "#141414", doux: "#666666", accent: "#141414", accentTexte: "#FFFFFF", carte: "#F6F6F4", ligne: "#E6E6E3",
    titre: "Spectral", texte: "Onest", url: "Spectral:wght@500;600&family=Onest:wght@400;600" },
];

function e(texte: string | null | undefined): string {
  return String(texte ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const telHref = (t: string) => `tel:${t.replace(/[^\d+]/g, "")}`;

/** Les 5 prochains jours ouvrés, pour le bloc de réservation d'exemple. */
function prochainsJours(): string[] {
  const noms = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  const jours: string[] = [];
  const d = new Date();
  while (jours.length < 5) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0) continue;
    jours.push(`${noms[d.getDay()]} ${d.getDate()}`);
  }
  return jours;
}

/** 27/11 : toutes les maquettes reçoivent la feuille de cadrage des photos (agents/lib/cadrage.ts). */
/** Photos d'illustration pour « À propos », par genre (27/11). Prises de préférence hors de la spécialité affichée. */
const PORTRAITS: Record<"photographe" | "sport" | "calme", Record<Genre, string[]>> = {
  photographe: {
    f: ["1573496358961-3c82861ab8f4", "1685760259914-ee8d2c92d2e0", "1494790108377-be9c29b29330", "1573497019940-1c28c88b4f3e"],
    m: ["1568602471122-7832951cc4c5", "1500648767791-00dcc994a43e", "1560250097-0b93528c311a"],
  },
  sport: { f: ["1759476532444-fa17a7131941", "1542354771-435b9f200e57"], m: ["1759300642338-c5c7cd576a22", "1759300642211-4e81a270a358"] },
  calme: { f: ["1573496358961-3c82861ab8f4", "1494790108377-be9c29b29330"], m: ["1500648767791-00dcc994a43e", "1568602471122-7832951cc4c5"] },
};

function portraitPour(metier: MetierIndependant, spe: Specialite, genre: Genre, nom: string): string {
  const pool = PORTRAITS[metier === "Photographe" ? "photographe" : spe === "mental" || spe === "yoga" ? "calme" : "sport"][genre];
  const hors = pool.filter((id) => !PHOTOS_INDEPENDANTS[spe].slice(0, -1).includes(id));
  const liste = hors.length ? hors : pool;
  let h = 0;
  for (const ch of nom) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return liste[h % liste.length];
}

/** Met `portrait` en dernière position (case « À propos ») et l'enlève du reste ; la longueur de la liste ne baisse pas. */
function avecPortrait(ph: string[], portrait: string): string[] {
  if (ph[ph.length - 1] === portrait) return ph;
  return [...ph.filter((id) => id !== portrait), portrait];
}

/** Repères des photos du site actuel, comme jetonsReels : [0] en-tête, galerie (7 cases au moins), puis le portrait. */
function jetonsSite(photos: PhotoDuSite[], portrait: string): string[] {
  const jetons = photos.map((p, i) => `site${p.hauteur > p.largeur * 1.05 ? "H" : "L"}${i}`);
  const reste = jetons.slice(1);
  const galerie: string[] = [];
  while (galerie.length < 7) galerie.push(...reste);
  return [jetons[0], ...galerie.slice(0, Math.max(7, reste.length)), portrait];
}

/** Photos du site actuel utilisables pour cette maquette (photographes, maquette seulement). */
function photosSiteDe(c: ContenuIndependant): PhotoDuSite[] | null {
  return !c.reel && c.metier === "Photographe" && (c.photosSite?.length ?? 0) >= PHOTOS_SITE_MIN ? c.photosSite! : null;
}

/** Repères « siteL3 » → l'adresse de la photo sur son site (16/12). Légendes « illustration » adaptées. */
function avecPhotosDuSite(html: string, photos: PhotoDuSite[]): string {
  return html
    .replace(/src="https:\/\/images\.unsplash\.com\/photo-site[HL](\d+)\?[^"]*"/g,
      (_, n: string) => `src="${e(photos[Number(n)]?.url ?? "")}" referrerpolicy="no-referrer"`)
    .replace(/Photos d'illustration : vos propres photos prendront leur place\./g, "J'ai repris quelques photos de votre site actuel pour vous montrer le rendu.")
    .replace(/<figcaption>Photo d'illustration\.<\/figcaption>/g, "")
    .replace(/alt="Photo d'illustration( \d+| : [^"]*)"/g, (_, s: string) => `alt="Photo${s.startsWith(" :") ? s : ""}"`);
}

export function renderIndependant(c: ContenuIndependant): string {
  const duSite = photosSiteDe(c);
  const brut = renderIndependantSansCadrage(c);
  const html = avecCadrage(duSite ? avecPhotosDuSite(brut, duSite) : brut);
  const page = c.reel ? versVraiSite(html, c as ContenuSiteIndependant) : html;
  // 1/12 (demande de Broise) : photographes, un clic sur une photo du portfolio l'agrandit (maquette ET vrai site).
  return c.metier === "Photographe" ? avecVisionneuse(page) : page;
}

function renderIndependantSansCadrage(c: ContenuIndependant): string {
  c = humaniserContenu(c); // 1/12 : tirets longs et autres marqueurs d'IA retirés, aussi des maquettes déjà faites
  const photographe = c.metier === "Photographe";
  const hab = habillageDe(c);
  const spe = c.specialite && SPECIALITES[c.metier].includes(c.specialite) ? c.specialite : photographe ? "mariage" : "fitness";
  // 27/11 (demande de Broise) : photo « À propos » du même genre que l'indépendant (genre.ts), ou par défaut femme pour les
  // photographes et le yoga, homme pour les coachs. Elle va en dernier (= case « À propos ») et sort de la galerie.
  const genre = devinerGenre(c.nom, c.email, [c.apropos, c.intro, c.accroche]) ?? (c.metier === "Photographe" || spe === "yoga" ? "f" : "m");
  // Site définitif (27/11) : repères des photos du client à la place des photos d'illustration (site-independant.ts).
  const duSite = photosSiteDe(c);
  const ph = c.reel ? jetonsReels(c.reel)
    : duSite ? jetonsSite(duSite, portraitPour(c.metier, spe, genre, c.nom))
    : avecPortrait(PHOTOS_INDEPENDANTS[spe], portraitPour(c.metier, spe, genre, c.nom));
  // Photos en hauteur de secours pour les cases larges (deux côte à côte) : jamais celle d'« À propos ».
  const reserveDuo = c.reel ? ph.filter((id) => estEnHauteur(id))
    : duSite ? ph.slice(0, -1).filter((id) => estEnHauteur(id))
    : [ph[0], ...SPECIALITES[c.metier].filter((x) => x !== spe).flatMap((x) => PHOTOS_INDEPENDANTS[x])]
      .filter((id) => id !== ph[ph.length - 1]);
  const jours = prochainsJours();
  if (!photographe) {
    const calme = spe === "mental" || spe === "yoga";
    return renderCoach({
      c, spe, ph, m: hab.m ?? 0, p: hab.p,
      // « Coach sportif » serait faux pour un coach mental.
      metierAffiche: spe === "mental" ? "Coach" : c.metier,
      jours, creneaux: calme ? ["09:00", "11:00", "14:30", "18:00"] : ["07:30", "12:15", "18:00", "19:15"],
    });
  }

  const pal = PALETTES_PHOTOGRAPHE[hab.p % PALETTES_PHOTOGRAPHE.length];
  // 9/12 (refus de Caroline, photographe) : les 4 mises en page, y compris l'ancienne « Classique », sont dans demo-photographe.ts.
  return renderPhotographe({ c, spe, ph, reserveDuo, m: hab.m ?? 0, couleurs: pal, jours, creneaux: ["10:00", "14:00", "16:30"] });
}

/** 27/11 : exemple fictif d'un coach mental, pour voir les photos « mental » avec des textes qui vont avec. */
export const EXEMPLE_COACH_MENTAL: ContenuIndependant = {
  modele: "independant",
  nom: "Claire Delattre Coaching",
  metier: "Coach sportif",
  commune: "Arras",
  accroche: "Préparation mentale et coaching à Arras",
  intro: "J'aide les sportifs et les personnes en transition à gérer le stress, retrouver confiance et avancer vers leurs objectifs.",
  prestations: [
    { titre: "Premier échange", description: "Une séance pour faire le point sur votre situation et ce que vous voulez changer." },
    { titre: "Préparation mentale", description: "Gérer la pression avant une compétition, un examen ou un entretien important." },
    { titre: "Confiance en soi", description: "Des outils simples pour mieux vous connaître et oser avancer." },
    { titre: "Suivi sur plusieurs mois", description: "Des rendez-vous réguliers pour garder le cap sur vos objectifs." },
  ],
  apropos: "Je vous reçois dans un cadre calme. On part de votre situation, avec des exercices concrets à faire entre deux séances.",
  zone: ["Arras", "Saint-Laurent-Blangy", "Achicourt", "Beaurains", "Dainville"],
  telephone: null,
  email: null,
};

/** Exemples fictifs pour le tableau de bord (/demo/exemple-photographe, /demo/exemple-coach). */
export const EXEMPLES_INDEPENDANT: Record<"photographe" | "coach", ContenuIndependant> = {
  photographe: {
    modele: "independant",
    nom: "Camille Verhaeghe Photographie",
    metier: "Photographe",
    commune: "Lille",
    accroche: "Des photos qui vous ressemblent, pour les moments qui comptent",
    intro: "Mariages, portraits et séances en famille à Lille et dans la métropole, en lumière naturelle.",
    prestations: [
      { titre: "Mariage", description: "Des préparatifs à la soirée, un reportage discret qui raconte votre journée." },
      { titre: "Séance couple", description: "Une heure en extérieur, à Lille ou au bord de la mer, pour des images naturelles." },
      { titre: "Famille et naissance", description: "À la maison ou en extérieur, des photos simples et vraies de votre famille." },
      { titre: "Portrait professionnel", description: "Des portraits soignés pour votre site, LinkedIn ou votre équipe." },
    ],
    apropos: "Photographe installée à Lille, je photographie les gens tels qu'ils sont, sans poses figées. Je prends le temps de vous rencontrer avant chaque séance pour préparer les lieux et l'ambiance.",
    zone: ["Lille", "Lambersart", "Marcq-en-Barœul", "La Madeleine", "Villeneuve-d'Ascq", "Côte d'Opale"],
    telephone: null,
    email: null,
  },
  coach: {
    modele: "independant",
    nom: "Julien Dewaele Coaching",
    metier: "Coach sportif",
    commune: "Roubaix",
    accroche: "Coach sportif à Roubaix, chez vous ou au parc",
    intro: "Je vous accompagne en individuel ou en petit groupe, que vous repreniez le sport ou prépariez une course.",
    prestations: [
      { titre: "Séance découverte", description: "Un premier rendez-vous pour faire le point sur votre forme et votre objectif." },
      { titre: "Coaching individuel", description: "Un programme construit pour vous, chez vous, au parc ou en salle." },
      { titre: "Duo ou petit groupe", description: "Entraînez-vous à deux ou à quatre, motivation garantie, coût partagé." },
      { titre: "Remise en forme", description: "Reprendre le sport en douceur après une pause, une grossesse ou une blessure guérie." },
    ],
    apropos: "Coach sportif à Roubaix, j'accompagne des débutants comme des sportifs confirmés. Mon idée : des séances efficaces, adaptées à votre emploi du temps, et un suivi entre deux séances.",
    zone: ["Roubaix", "Tourcoing", "Croix", "Wasquehal", "Lys-lez-Lannoy", "Villeneuve-d'Ascq"],
    telephone: null,
    email: null,
  },
};
