// =====================================================================
// Rappels des déclarations de la micro-entreprise (3/12, demande de Broise : « un mail la veille de l'échéance de
// chaque nouvelle déclaration que je dois faire »).
//
// Lancé chaque jour à 16 h 29 UTC par le Worker « devanture-reveil » (workflow rappels-declarations.yml). Si une
// échéance tombe DEMAIN (heure de Paris), un e-mail part par Resend (expéditeur alertes@, ignoré par Inès) vers
// RAPPELS_A (secret GitHub), sinon ALERTE_A, sinon ambroise@devanture-artisans.fr.
//
// Échéances couvertes (sources vérifiées le 3/12/2026 : service-public R19133 et F23999, Bpifrance Création) :
//   • Urssaf : chiffre d'affaires, selon PERIODICITE. 1re déclaration : au moins 90 jours après le début d'activité,
//     elle couvre du début d'activité à la fin de la période où tombent ces 90 jours, due à la fin du mois suivant.
//     Ensuite : fin du mois qui suit chaque période. « Même un chiffre d'affaires égal à 0 doit être déclaré. »
//   • CFE : déclaration initiale 1447-C-SD avant le 31/12 de l'année de création, puis paiement le 15/12 chaque année.
//   • Impôt sur le revenu : date limite en ligne selon le département (Paris : dernière zone), publiée chaque
//     printemps par impots.gouv. DATES_IMPOT à compléter ; sans date, estimation au 1er jeudi de juin.
// Une échéance qui tombe un samedi, un dimanche ou un jour férié est reportée au jour ouvré suivant, mais le rappel
// part quand même la veille de la date nominale (mieux vaut trop tôt).
//
// À la main : node agents/rappels-declarations.ts --liste (affiche les 15 prochaines, n'envoie rien ; --apercu : leurs e-mails)
//             node agents/rappels-declarations.ts --test  (envoie tout de suite la prochaine, objet « [Test] »)
// Secrets : RESEND_API_KEY, EMAIL_FROM (déjà en place), RAPPELS_A (facultatif).
// =====================================================================
import "./lib/sortie-publique.ts"; // journaux publics (18/11)

/** Début d'activité (RNE, 26/10/2026). */
const DEBUT = "2026-10-26";
/** Périodicité choisie à la création (etat-du-projet.md : trimestrielle). Mettre "mensuelle" si l'espace Urssaf dit autre chose. */
const PERIODICITE: "mensuelle" | "trimestrielle" = "trimestrielle";
/** Dates limites officielles de la déclaration de revenus en ligne pour Paris (zone départements 55 à 976). */
const DATES_IMPOT: Record<number, string> = {
  // 2027 : pas encore publié au 3/12/2026 (2026 : 4 juin ; 2025 : 5 juin). À remplacer par la date officielle en avril.
};

const URSSAF = "https://www.autoentrepreneur.urssaf.fr (ou l'appli « AutoEntrepreneur Urssaf »)";
const IMPOTS = "https://www.impots.gouv.fr";

interface Echeance { date: string; titre: string; texte: string[]; /** Simple information, pas une échéance. */ info?: boolean }

const iso = (d: Date) => d.toISOString().slice(0, 10);
const jour = (s: string) => new Date(`${s}T12:00:00Z`);
const ajouterJours = (s: string, n: number) => { const d = jour(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
/** Dernier jour du mois (mois 1-12, peut déborder sur l'année suivante). */
const finDeMois = (annee: number, mois: number) => iso(new Date(Date.UTC(annee, mois, 0, 12)));
const fr = (s: string) => jour(s).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const court = (s: string) => jour(s).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });

/** Jours fériés nationaux (Pâques par l'algorithme de Butcher). */
function feries(a: number): Set<string> {
  const b = Math.floor(a / 100), c = a % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * (a % 19) + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor(((a % 19) + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), j = ((h + l - 7 * m + 114) % 31) + 1;
  const paques = iso(new Date(Date.UTC(a, mois - 1, j, 12)));
  return new Set([`${a}-01-01`, ajouterJours(paques, 1), `${a}-05-01`, `${a}-05-08`, ajouterJours(paques, 39),
    ajouterJours(paques, 50), `${a}-07-14`, `${a}-08-15`, `${a}-11-01`, `${a}-11-11`, `${a}-12-25`]);
}
function jourOuvre(s: string): string {
  let d = s;
  while ([0, 6].includes(jour(d).getUTCDay()) || feries(Number(d.slice(0, 4))).has(d)) d = ajouterJours(d, 1);
  return d;
}
function report(s: string): string {
  const o = jourOuvre(s);
  return o === s ? "" : ` (ce jour n'est pas ouvré : la date limite est reportée au ${fr(o)}, mais n'attends pas)`;
}

/** Périodes de déclaration Urssaf qui se terminent avant la fin de l'année « annee » + 1 : [début, fin, échéance]. */
function periodesUrssaf(jusqua: number): [string, string, string][] {
  const pas = PERIODICITE === "mensuelle" ? 1 : 3;
  // Fin de la période où tombent les 90 jours.
  const j90 = jour(ajouterJours(DEBUT, 90));
  const moisFin = Math.ceil((j90.getUTCMonth() + 1) / pas) * pas;
  let fin = finDeMois(j90.getUTCFullYear(), moisFin);
  const res: [string, string, string][] = [];
  let debut = DEBUT;
  while (Number(fin.slice(0, 4)) <= jusqua) {
    const f = jour(fin);
    res.push([debut, fin, finDeMois(f.getUTCFullYear(), f.getUTCMonth() + 2)]);
    debut = ajouterJours(fin, 1);
    const n = jour(debut);
    fin = finDeMois(n.getUTCFullYear(), n.getUTCMonth() + pas);
  }
  return res;
}

function echeances(annee: number): Echeance[] {
  const liste: Echeance[] = [];
  const premiere = periodesUrssaf(annee + 1)[0];

  for (const [debut, fin, date] of periodesUrssaf(annee + 1)) {
    if (!date.startsWith(String(annee))) continue;
    const estPremiere = debut === premiere[0];
    liste.push({
      date,
      titre: `Déclaration Urssaf du chiffre d'affaires (${court(debut)} au ${court(fin)})`,
      texte: [
        `Date limite : ${fr(date)}${report(date)}.`,
        "",
        "Quoi déclarer :",
        `• Le chiffre d'affaires ENCAISSÉ entre le ${fr(debut)} et le ${fr(fin)} (sommes réellement reçues sur la période, pas les devis ni les factures impayées).`,
        "• S'il n'y a eu aucun encaissement : déclarer 0 €. La déclaration à zéro est obligatoire, sinon pénalité.",
        "• Rubrique : prestations de services BNC (activité libérale non réglementée).",
        debut <= "2027-09-30" ? "• Les cotisations (taux réduit grâce à l'ACRE jusqu'au 30/09/2027) se paient au moment de la déclaration." : "• Les cotisations se paient au moment de la déclaration.",
        ...(estPremiere ? ["• C'est ta toute première déclaration : elle couvre tout depuis le début d'activité. Vérifie dans ton espace que la période affichée est bien celle-ci."] : []),
        ...(fin >= "2027-10-01" && debut <= "2027-10-31" ? ["• L'ACRE s'arrête le 30/09/2027 : à partir du 1er octobre 2027, le taux plein s'applique."] : []),
        "",
        `Où : ${URSSAF}, rubrique « Déclarer et payer ».`,
      ],
    });
  }

  if (DEBUT.startsWith(String(annee))) {
    const date = `${annee}-12-31`;
    liste.push({
      date,
      titre: "CFE : déclaration initiale 1447-C-SD (année de création)",
      texte: [
        `Date limite : ${fr(date)} (le formulaire doit être arrivé).`,
        "",
        "Quoi faire :",
        "• Déposer la déclaration initiale de CFE (formulaire 1447-C-SD) auprès de ton service des impôts des entreprises (SIE).",
        "• Elle est obligatoire même sans chiffre d'affaires : c'est elle qui donne l'exonération de CFE pour l'année de création, puis la base réduite de moitié l'année suivante.",
        "",
        `Où : ${IMPOTS}, espace professionnel (messagerie sécurisée ou formulaire), ou par courrier au SIE de Paris dont tu dépends.`,
      ],
    });
  }

  if (annee > Number(DEBUT.slice(0, 4))) {
    const date = `${annee}-12-15`;
    liste.push({
      date,
      titre: `CFE ${annee} : paiement`,
      texte: [
        `Date limite : ${fr(date)}${report(date)}.`,
        "",
        "Quoi faire :",
        "• Ouvrir l'avis de CFE dans l'espace professionnel impots.gouv (il n'est pas envoyé par courrier) et le payer en ligne.",
        "• Pas d'avis ou montant à 0 € : normal si ton chiffre d'affaires de référence est sous 5 000 € (exonération). Vérifie quand même.",
        "",
        `Où : ${IMPOTS}, espace professionnel > Consulter > Avis CFE.`,
      ],
    });
  }

  if (annee > Number(DEBUT.slice(0, 4))) {
    const officielle = DATES_IMPOT[annee];
    let date = officielle;
    if (!date) { date = `${annee}-06-01`; while (jour(date).getUTCDay() !== 4) date = ajouterJours(date, 1); }
    liste.push({
      date,
      titre: `Déclaration de revenus ${annee} (revenus ${annee - 1})`,
      texte: [
        officielle ? `Date limite (Paris, déclaration en ligne) : ${fr(date)}.` : `Date limite estimée (Paris, déclaration en ligne) : ${fr(date)}. Ce n'est pas la date officielle : vérifie le calendrier sur impots.gouv.fr, elle peut être un peu différente.`,
        "",
        "Quoi déclarer :",
        `• Ton chiffre d'affaires encaissé en ${annee - 1} (le total de tes déclarations Urssaf de l'année, même s'il est à 0 €), sur la déclaration complémentaire des revenus des professions non salariées (2042-C-PRO), régime micro-BNC, revenus non commerciaux professionnels (case 5HQ).`,
        "• Pas de versement libératoire : l'abattement de 34 % est appliqué automatiquement, rien à calculer.",
        "",
        `Où : ${IMPOTS}, espace particulier > Déclarer mes revenus, puis cocher « revenus des professions non salariées ».`,
      ],
    });
    liste.push({
      date: `${annee}-04-16`,
      titre: `Déclaration de revenus ${annee} : vérifier la date limite`,
      info: true,
      texte: [
        "Ce n'est pas encore une échéance : la déclaration de revenus en ligne ouvre en général mi-avril.",
        `La date limite pour Paris n'était pas connue quand ce rappel a été programmé (estimation : ${fr(date)}).`,
        "Regarde le calendrier officiel sur impots.gouv.fr et demande à Claude de mettre la vraie date dans le rappel (DATES_IMPOT dans agents/rappels-declarations.ts).",
      ].filter(() => !officielle),
    });
  }
  return liste.filter((e) => e.texte.length).sort((a, b) => a.date.localeCompare(b.date));
}

function prochaines(depuis: string, n: number): Echeance[] {
  const a = Number(depuis.slice(0, 4));
  return [...echeances(a), ...echeances(a + 1), ...echeances(a + 2)].filter((e) => e.date >= depuis).slice(0, n);
}

function message(e: Echeance, test: boolean): { objet: string; texte: string } {
  return {
    objet: `${test ? "[Test] " : ""}${e.info ? "" : "Demain : "}${e.titre}`,
    texte: [
      "Bonjour Broise,",
      "",
      ...(e.info ? [] : [`Rappel : échéance demain, ${fr(e.date)}.`, ""]),
      ...e.texte,
      "",
      e.info ? "Rappel automatique de Devanture." : "Rappel automatique de Devanture, envoyé la veille de chaque échéance.",
    ].join("\n"),
  };
}

async function envoyer(e: Echeance, test: boolean): Promise<void> {
  const { objet, texte } = message(e, test);
  const cle = process.env.RESEND_API_KEY;
  const domaine = /@([a-z0-9.-]+)>?\s*$/i.exec(process.env.EMAIL_FROM ?? "")?.[1]?.toLowerCase();
  if (!cle || !domaine) throw new Error("Secrets RESEND_API_KEY / EMAIL_FROM manquants : rappel non envoyé.");
  const dest = process.env.RAPPELS_A?.trim() || process.env.ALERTE_A?.trim() || "ambroise@devanture-artisans.fr";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `Devanture (alerte) <alertes@${domaine}>`,
      to: [dest],
      subject: objet,
      text: texte,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Resend : erreur ${res.status} ${(await res.text()).slice(0, 300)}`);
  console.log(`::notice title=Rappel envoyé::${e.titre} (échéance du ${court(e.date)})`);
}

const parisAujourdhui = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const demain = ajouterJours(parisAujourdhui, 1);

if (process.argv.includes("--liste")) {
  for (const e of prochaines(parisAujourdhui, 15)) console.log(`${court(ajouterJours(e.date, -1))} (veille du ${court(e.date)}) : ${e.titre}`);
} else if (process.argv.includes("--apercu")) {
  for (const e of prochaines(parisAujourdhui, 15)) { const m = message(e, false); console.log(`\n=== ${m.objet}\n${m.texte}`); }
} else if (process.argv.includes("--test")) {
  await envoyer(prochaines(demain, 1)[0], true);
} else {
  const aEnvoyer = echeances(Number(demain.slice(0, 4))).filter((e) => e.date === demain);
  if (!aEnvoyer.length) console.log(`Aucune échéance demain (${court(demain)}).`);
  for (const e of aEnvoyer) await envoyer(e, false);
}
