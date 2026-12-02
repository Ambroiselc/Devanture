// Loïc, nouvelle cible (26/11, décision de Broise) : photographes et coachs sportifs du Nord, du Pas-de-Calais,
// puis des départements voisins. Voir agents/lib/cible.ts.
//
// Méthode (testée le 26/11 sur 150 fiches : 11 retenus) :
//   1. Recherche Google « par lot » : une requête = jusqu'à 20 fiches avec site, note, nombre d'avis et téléphone
//      (Text Search Enterprise, 1 000 requêtes gratuites par mois : plafond suivi ci-dessous). Aucune fiche détaillée.
//   2. Visite du site : e-mail (même méthode que pour les artisans), réservation en ligne, tarifs affichés.
//   3. Règle : e-mail trouvé, moins de 50 avis, pas de réservation en ligne → « qualifié » (Sid prend le relais).
//      Les autres sont enregistrés « écarté » avec la raison (pour ne jamais les relire).
//      (1/12, décision de Broise : les tarifs affichés ne comptent plus, plafond d'avis 30 → 50.)
//
// 1/12 (demande de Broise : « beaucoup de recherches pour pas beaucoup de résultats ») :
//   - A. Les fiches d'une commune voisine (Google cherche dans un rectangle) sont gardées, rangées dans leur vraie commune,
//        au lieu d'être jetées (un photographe de village n'était jamais retenu).
//   - B. Avant chaque recherche payante, la même recherche « identifiants seulement » (quota bien plus grand) : si une page
//        ne ramène presque que des fiches connues, la recherche complète n'est pas faite.
//   - E. Le bilan détaille les raisons d'écart, les fiches hors commune et les recherches évitées.
// Tout va dans UNE campagne « Photographes et coachs » (demande de Broise, 26/11). Un couple métier + commune n'est
// cherché qu'une fois : il est noté dans public.recherches_independants (migration 20261126000000).
//
// Usage : node agents/prospection-independants.ts [--recherches 15]
import { parseArgs } from "node:util";
import { connecter, sansNul, type Sql } from "./lib/db.ts";
import { http, httpTenace, SIMULATION, USER_AGENT } from "./lib/http.ts";
import { analyserSite, estReseauSocial, hote } from "./lib/site.ts";
import { ajouterResume, masquer } from "./lib/sortie-publique.ts";
import { AVIS_MAX, CAMPAGNE_BILANS, CAMPAGNE_PRINCIPALE, DEPARTEMENTS_INDEPENDANTS, estBilanCompetences, METIER_BILAN, METIERS_INDEPENDANTS, verifierMetier, DUREE_EXPLORATION_MS, JOURS_AVANT_REVOIR, NOUVELLES_MIN, PLAFOND_RECHERCHES_MOIS, RECHERCHES_IDS_PAR_PASSAGE, RECHERCHES_PAR_PASSAGE, RECHERCHE_METIER, RESA, type MetierIndep } from "./lib/cible.ts";

const { values: args } = parseArgs({ options: { recherches: { type: "string", default: String(RECHERCHES_PAR_PASSAGE) } } });

// Départements parcourus : DEPARTEMENTS_INDEPENDANTS dans lib/cible.ts (lu aussi par la page de Loïc).
const DEPARTEMENTS = DEPARTEMENTS_INDEPENDANTS;

/**
 * Recherches en plus dans les villes d'au moins 40 000 habitants (30/11, demande de Broise) : « photographe » ne renvoie
 * que les 20 à 60 premiers ; ces variantes trouvent d'autres indépendants dans la même ville. Une page chacune.
 * Notées dans recherches_independants avec le métier « Photographe · <texte> » (la recherche de base garde « Photographe »).
 */
const VARIANTES: Record<MetierIndep, string[]> = {
  "Photographe": ["photographe mariage", "photographe famille naissance", "photographe portrait", "photographe événementiel"],
  "Coach sportif": ["coach sportif à domicile", "professeur de yoga", "coach pilates", "coach running"],
  // 2/12 : cible à part, cherchée seulement quand sa campagne est « en cours » (créée en pause).
  "Bilan de compétences": ["coach professionnel", "reconversion professionnelle"],
};
const POPULATION_VARIANTES = 40_000;
/** Communes d'au moins ce nombre d'habitants (les plus peuplées d'abord). */
const POPULATION_MIN = 8000;
/** Plafond mensuel de recherches (1 000 gratuites chez Google, on garde une marge). */
const PLAFOND_MOIS = PLAFOND_RECHERCHES_MOIS;
/** Pages de 20 résultats pour une grande ville (chaque page = 1 recherche). */
const pagesPour = (population: number) => (population >= 100_000 ? 3 : population >= 40_000 ? 2 : 1);

interface Commune { code: string; nom: string; population: number; codesPostaux: string[]; zone: { sud: number; ouest: number; nord: number; est: number } }

async function communesDuDepartement(dep: string): Promise<Commune[]> {
  const res = await httpTenace(`https://geo.api.gouv.fr/departements/${dep}/communes?fields=nom,code,codesPostaux,population,bbox&format=json`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`geo.api.gouv.fr : erreur ${res.status} (département ${dep})`);
  const data = (await res.json()) as { nom: string; code: string; codesPostaux?: string[]; population?: number; bbox?: { coordinates?: number[][][] } }[];
  return data
    .filter((c) => (c.population ?? 0) >= POPULATION_MIN && c.bbox?.coordinates?.[0]?.length)
    .map((c) => {
      const pts = c.bbox!.coordinates![0];
      const lngs = pts.map((p) => p[0]);
      const lats = pts.map((p) => p[1]);
      return {
        code: c.code, nom: c.nom, population: c.population ?? 0, codesPostaux: c.codesPostaux ?? [],
        zone: { sud: Math.min(...lats), nord: Math.max(...lats), ouest: Math.min(...lngs), est: Math.max(...lngs) },
      };
    })
    .sort((a, b) => b.population - a.population);
}

interface Fiche {
  placeId: string; nom: string; adresse: string; site: string | null; nbAvis: number; note: number | null;
  statut: string | null; telephone: string | null;
}

const FIELD_MASK = [
  "places.id", "places.displayName", "places.formattedAddress", "places.websiteUri", "places.rating",
  "places.userRatingCount", "places.businessStatus", "places.nationalPhoneNumber", "nextPageToken",
].join(",");

async function appelerGoogle(masque: string, texte: string, c: Commune, pageToken?: string): Promise<Response> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("GOOGLE_PLACES_API_KEY manquante.");
  const res = await http("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": masque },
    body: JSON.stringify({
      textQuery: `${texte} ${c.nom}`, languageCode: "fr", regionCode: "FR", pageSize: 20,
      locationRestriction: { rectangle: { low: { latitude: c.zone.sud, longitude: c.zone.ouest }, high: { latitude: c.zone.nord, longitude: c.zone.est } } },
      ...(pageToken ? { pageToken } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Google Places : erreur ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res;
}

/**
 * B (1/12) : même recherche, identifiants seulement (« Text Search Essentials (IDs Only) », quota séparé et bien plus
 * grand que la recherche complète). Renvoie les identifiants de chaque page, dans l'ordre.
 */
async function rechercherIds(texte: string, c: Commune, pages: number): Promise<string[][]> {
  const resultat: string[][] = [];
  let token: string | undefined;
  for (let page = 0; page < pages; page++) {
    const res = await appelerGoogle("places.id,nextPageToken", texte, c, token);
    const data = (await res.json()) as { nextPageToken?: string; places?: { id: string }[] };
    resultat.push((data.places ?? []).map((p) => p.id));
    if (!data.nextPageToken) break;
    token = data.nextPageToken;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return resultat;
}

async function rechercherLot(texte: string, c: Commune, pageToken?: string): Promise<{ fiches: Fiche[]; suivante: string | null }> {
  const res = await appelerGoogle(FIELD_MASK, texte, c, pageToken);
  const data = (await res.json()) as { nextPageToken?: string; places?: Array<{
    id: string; displayName?: { text?: string }; formattedAddress?: string; websiteUri?: string; rating?: number;
    userRatingCount?: number; businessStatus?: string; nationalPhoneNumber?: string;
  }> };
  const fiches = (data.places ?? []).map((p) => {
    masquer(p.displayName?.text, p.formattedAddress, p.websiteUri); // journaux publics
    return {
      placeId: p.id, nom: p.displayName?.text ?? "", adresse: p.formattedAddress ?? "", site: p.websiteUri ?? null,
      nbAvis: p.userRatingCount ?? 0, note: p.rating ?? null, statut: p.businessStatus ?? null, telephone: p.nationalPhoneNumber ?? null,
    };
  });
  return { fiches, suivante: data.nextPageToken ?? null };
}

const dansLaCommune = (f: Fiche, c: Commune) =>
  c.codesPostaux.some((cp) => f.adresse.includes(cp)) || f.adresse.toLowerCase().includes(c.nom.toLowerCase());

/** A (1/12) : vraie commune de la fiche, lue dans l'adresse (« …, 59650 Villeneuve-d'Ascq, France »). France seulement. */
function communeDeLAdresse(adresse: string): { cp: string; ville: string } | null {
  const m = [...adresse.matchAll(/\b(\d{5})\s+([^,\d][^,]*)/g)].at(-1);
  if (!m) return null;
  if (/,\s*(?!France\b)[A-Z][a-zé]+\s*$/.test(adresse.trim())) return null; // autre pays (Belgique…)
  return { cp: m[1], ville: m[2].trim() };
}

/** E (1/12) : raison d'écart courte, pour compter (le texte complet reste sur la fiche). */
function raisonCourte(raison: string): string {
  if (raison.startsWith("Pas un indépendant")) return "pas_independant";
  if (raison.startsWith("Autre métier") || raison.startsWith("Son site parle de") || raison.startsWith("Son site ne parle pas")) return "autre_metier";
  if (raison.includes("avis Google")) return "trop_d_avis";
  if (raison.startsWith("Pas de vrai site")) return "pas_de_site";
  if (raison.startsWith("Son site ne répond")) return "site_muet";
  if (raison.startsWith("Pas d'e-mail")) return "pas_d_email";
  if (raison.includes("réservation")) return "reservation";
  if (raison.includes("opposition")) return "opposition";
  return "autre";
}

async function lire(url: string): Promise<{ html: string; url: string } | null> {
  try {
    const res = await http(url, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, redirect: "follow" }, 10_000);
    if (!res.ok || !(res.headers.get("content-type") ?? "text/html").includes("html")) return null;
    return { html: (await res.text()).slice(0, 600_000), url: res.url || url };
  } catch { return null; }
}

/** Le site a-t-il déjà une réservation en ligne ? (accueil + 2 pages tarifs / rendez-vous). 1/12 : les tarifs ne comptent plus. */
async function equipement(site: string): Promise<{ repond: boolean; resa: boolean; texte: string }> {
  const accueil = await lire(site);
  if (!accueil) return { repond: false, resa: false, texte: "" };
  // 2/12 : texte de l'accueil, pour reconnaître un coach en bilans de compétences rangé par Google en « coach sportif ».
  const texte = accueil.html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").slice(0, 30_000);
  let resa = RESA.test(accueil.html);
  if (resa) return { repond: true, resa, texte };
  const liens = new Set<string>();
  for (const m of accueil.html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (!/tarif|prix|rendez|rdv|r[ée]serv|booking|prestation|s[ée]ance|formule/i.test(`${m[1]} ${m[2]}`)) continue;
    try { const u = new URL(m[1], accueil.url); if (u.hostname === new URL(accueil.url).hostname) liens.add(u.toString()); } catch { /* ignoré */ }
  }
  for (const page of [...liens].slice(0, 2)) {
    if (resa) break;
    const p = await lire(page);
    if (!p) continue;
    resa ||= RESA.test(p.html);
  }
  return { repond: true, resa, texte };
}

async function recherchesDuMois(sql: Sql): Promise<number> {
  const [r] = await sql<{ n: number }[]>`
    select coalesce(sum((output->>'recherches')::int), 0)::int as n from public.tasks
    where agent = 'prospection' and output ? 'recherches' and output ? 'cible'
      and started_at >= date_trunc('month', now())`;
  return r?.n ?? 0;
}

type Bilan = {
  cible: string; recherches: number; fiches: number; deja_connues: number; hors_commune: number; hors_france: number;
  avec_email: number; qualifies: number; ecartes: number; opposes: number; erreurs: number;
  recherches_ids: number; recherches_evitees: number; revues: number; raisons: Record<string, number>; couples: string[]; arret?: string;
};

async function main() {
  const sql = connecter();
  const bilan: Bilan = {
    cible: "independants", recherches: 0, fiches: 0, deja_connues: 0, hors_commune: 0, hors_france: 0, avec_email: 0, qualifies: 0,
    ecartes: 0, opposes: 0, erreurs: 0, recherches_ids: 0, recherches_evitees: 0, revues: 0, raisons: {}, couples: [], arret: undefined,
  };
  let taskId: string | null = null;
  try {
    const [loic] = await sql<{ enabled: boolean }[]>`select enabled from public.agent_settings where agent = 'prospection'`;
    if (loic && !loic.enabled) { console.log("Loïc est en pause : rien à faire."); return; }
    const deja = await recherchesDuMois(sql);
    const budget = Math.min(Number.parseInt(args.recherches!, 10) || RECHERCHES_PAR_PASSAGE, PLAFOND_MOIS - deja);
    if (budget <= 0) { console.log(`Plafond du mois atteint (${deja} recherches Google) : rien à faire.`); return; }
    // B : recherches « identifiants seulement » permises dans ce passage (0 = on fait comme avant, sans tri préalable).
    // 1/12 après-midi : plus de plafond mensuel (gratuit sans limite chez Google), seulement une limite par passage.
    const budgetIds = RECHERCHES_IDS_PAR_PASSAGE;
    const debut = Date.now();
    const vus = new Set<string>(); // fiches déjà rencontrées pendant ce passage

    const [tache] = await sql<{ id: string }[]>`
      insert into public.tasks (agent, title, status, input, attempts, started_at, is_demo)
      values ('prospection', 'Loïc : photographes et coachs', 'en_cours', ${sql.json({ cible: "independants", recherches: budget })}, 1, now(), ${SIMULATION})
      returning id`;
    taskId = tache.id;

    const campagneId = await campagne(sql, CAMPAGNE_PRINCIPALE);
    // 2/12 : campagne à part des bilans de compétences, créée EN PAUSE (Valérie n'écrit pas, Loïc ne la cherche pas exprès)
    // jusqu'à ce que Broise la reprenne depuis la page Campagnes.
    const campagneBilansId = await campagne(sql, CAMPAGNE_BILANS);
    const [{ status: statutBilans }] = await sql<{ status: string }[]>`select status from public.campaigns where id = ${campagneBilansId}`;
    const bilansActifs = statutBilans === "en_cours";
    const campagnes = { principale: campagneId, bilans: campagneBilansId };
    // 2/12 : rattrapage des « coachs sportifs » qui sont en fait en bilans de compétences (nom) : rangés dans leur campagne.
    // Pas encore contactés → maquette à refaire par Sid (ancienne archivée, e-mail pas parti annulé). Déjà contactés →
    // seulement rangés (leur campagne en pause empêche la relance « coach sportif »).
    const coachs = await sql<{ id: string; name: string; status: string }[]>`
      select id, name, status from public.prospects
      where campaign_id = ${campagneId} and category = 'Coach sportif' and status in ('qualifie', 'demo_prete', 'contacte')`;
    const aRanger = coachs.filter((p) => estBilanCompetences(p.name));
    if (aRanger.length) {
      const pasContactes = aRanger.filter((p) => p.status !== "contacte").map((p) => p.id);
      await sql`update public.prospects set category = ${METIER_BILAN}, campaign_id = ${campagneBilansId}, updated_at = now()
                where id = any(${aRanger.map((p) => p.id)})`;
      if (pasContactes.length) {
        await sql`update public.emails set status = 'annule'
                  where prospect_id = any(${pasContactes}) and sent_at is null and status in ('brouillon', 'a_valider', 'valide')`;
        await sql`update public.websites set status = 'archive' where prospect_id = any(${pasContactes}) and kind = 'demo' and status <> 'archive'`;
        await sql`update public.prospects set status = 'qualifie' where id = any(${pasContactes})`;
      }
      await sql`update public.emails set campaign_id = ${campagneBilansId} where prospect_id = any(${aRanger.map((p) => p.id)})`;
      console.log(`${aRanger.length} « coach(s) sportif(s) » rangé(s) en bilans de compétences.`);
    }
    // 30/11 : rattrapage des fiches déjà retenues qui ne sont pas des indépendants (pas encore contactées) :
    // fiche « écarté » avec la raison, e-mails pas encore partis « annule ». Leur maquette n'a jamais été envoyée.
    const enAttente = await sql<{ id: string; name: string }[]>`
      select id, name from public.prospects
      where campaign_id = any(${[campagneId, campagneBilansId]}) and status in ('qualifie', 'demo_prete')`;
    // 2/12 : même vérification que pour les nouvelles fiches (autre métier : sophrologue, kiné, imprimerie…).
    const enAttenteCat = await sql<{ id: string; category: string | null }[]>`
      select id, category from public.prospects where id = any(${enAttente.map((p) => p.id)})`;
    const cat = new Map(enAttenteCat.map((p) => [p.id, p.category]));
    const aRetirer = enAttente.filter((p) => { const v = verifierMetier(p.name, cat.get(p.id)); return !v.ok && v.action === "ecarter"; }).map((p) => p.id);
    if (aRetirer.length) {
      await sql`update public.emails set status = 'annule'
                where prospect_id = any(${aRetirer}) and sent_at is null and status in ('brouillon', 'a_valider', 'valide')`;
      await sql`update public.prospects set status = 'ecarte',
                score_reason = 'Pas la cible : pas un indépendant ou autre métier (rattrapage).', updated_at = now()
                where id = any(${aRetirer})`;
      console.log(`${aRetirer.length} fiche(s) déjà retenue(s) écartée(s) : pas des indépendants.`);
    }
    // Couples déjà cherchés.
    const cle = (m: string, d: string, c: string) => `${m}|${d}|${c}`;
    const faits = new Set((await sql<{ metier: string; departement: string; commune: string }[]>`
      select metier, departement, commune from public.recherches_independants`).map((r) => cle(r.metier, r.departement, r.commune)));

    // Une recherche (métier + commune) : tri préalable gratuit, puis recherche complète des pages utiles.
    // seuil = fiches nouvelles qu'une page doit apporter pour être payée.
    const chercher = async (metier: MetierIndep, texte: string, base: boolean, c: Commune, seuil: number) => {
      let pages = base ? pagesPour(c.population) : 1;
      // B : tri préalable. On ne garde que les pages jusqu'à la dernière qui apporte au moins NOUVELLES_MIN fiches inconnues.
      if (bilan.recherches_ids + pages <= budgetIds) {
        try {
          const ids = await rechercherIds(texte, c, pages);
          bilan.recherches_ids += ids.length;
          const tous = ids.flat();
          const connus = new Set(tous.length ? (await sql<{ google_place_id: string }[]>`
            select google_place_id from public.prospects where google_place_id = any(${tous})`).map((r) => r.google_place_id) : []);
          const nouvelles = ids.map((p) => p.filter((id) => !connus.has(id) && !vus.has(id)).length);
          const derniere = nouvelles.findLastIndex((n) => n >= seuil);
          bilan.recherches_evitees += ids.length - (derniere + 1);
          pages = derniere + 1;
        } catch (e) {
          bilan.erreurs++;
          console.log(`Tri préalable impossible (${(e as Error).message.slice(0, 120)}) : recherche complète.`);
        }
      }
      let token: string | undefined;
      for (let page = 0; page < pages && bilan.recherches < budget; page++) {
        let lot: { fiches: Fiche[]; suivante: string | null };
        try { lot = await rechercherLot(texte, c, token); }
        catch (e) { bilan.erreurs++; console.log(`${metier} · ${c.nom} : ${(e as Error).message}`); break; }
        bilan.recherches++;
        for (const f of lot.fiches) {
          if (vus.has(f.placeId)) { bilan.deja_connues++; continue; }
          vus.add(f.placeId);
          if (f.statut && f.statut !== "OPERATIONAL") continue;
          // A : une fiche d'une commune voisine est gardée, rangée dans sa vraie commune.
          let lieu = { ville: c.nom, cp: f.adresse.match(/\b(\d{5})\b/)?.[1] ?? c.codesPostaux[0] ?? null };
          if (!dansLaCommune(f, c)) {
            const vraie = communeDeLAdresse(f.adresse);
            if (!vraie) { bilan.hors_france++; continue; }
            lieu = vraie;
            bilan.hors_commune++;
          }
          const [connu] = await sql`select 1 from public.prospects where google_place_id = ${f.placeId}`;
          if (connu) { bilan.deja_connues++; continue; }
          bilan.fiches++;
          await traiter(sql, campagnes, metier, lieu, f, bilan);
        }
        if (!lot.suivante) break;
        token = lot.suivante;
        await new Promise((r) => setTimeout(r, 2000)); // Google demande un court délai avant la page suivante
      }
    };
    const tropLong = () => Date.now() - debut > DUREE_EXPLORATION_MS;

    dehors: for (const dep of DEPARTEMENTS) {
      const communes = await communesDuDepartement(dep);
      for (const c of communes) {
        for (const [metier, texte, base] of (METIERS_INDEPENDANTS as readonly MetierIndep[]).filter((m) => m !== METIER_BILAN || bilansActifs).flatMap((m) => [
          [m, RECHERCHE_METIER[m], true] as const,
          ...(c.population >= POPULATION_VARIANTES ? VARIANTES[m].map((v) => [m, v, false] as const) : []),
        ])) {
          const nomRecherche = base ? metier : `${metier} · ${texte}`;
          if (faits.has(cle(nomRecherche, dep, c.nom))) continue;
          if (bilan.recherches >= budget) { bilan.arret = `Budget de ${budget} recherche(s) atteint.`; break dehors; }
          if (tropLong()) { bilan.arret = "Temps d'exploration écoulé (la suite au prochain passage)."; break dehors; }
          faits.add(cle(nomRecherche, dep, c.nom));
          bilan.couples.push(`${nomRecherche} · ${c.nom}`);
          const avant = { recherches: bilan.recherches, fiches: bilan.fiches, qualifies: bilan.qualifies };
          await chercher(metier, texte, base, c, NOUVELLES_MIN);
          await sql`insert into public.recherches_independants (metier, departement, commune, recherches, fiches, qualifies)
                    values (${nomRecherche}, ${dep}, ${c.nom}, ${bilan.recherches - avant.recherches}, ${bilan.fiches - avant.fiches}, ${bilan.qualifies - avant.qualifies})
                    on conflict do nothing`;
        }
      }
    }
    // 1/12 après-midi (demande de Broise : ne rien perdre) : plus aucune recherche neuve possible → Loïc revient sur les
    // recherches faites il y a plus de JOURS_AVANT_REVOIR jours, et paie dès qu'une page a au moins une fiche nouvelle.
    if (!bilan.arret && bilan.recherches < budget) {
      const anciennes = await sql<{ metier: string; departement: string; commune: string }[]>`
        select metier, departement, commune from public.recherches_independants
        where fait_le < now() - make_interval(days => ${JOURS_AVANT_REVOIR}) order by fait_le limit 300`;
      const parDep = new Map<string, Commune[]>();
      for (const r of anciennes) {
        if (bilan.recherches >= budget || tropLong()) break;
        const [nomMetier, variante] = r.metier.split(" · ") as [MetierIndep, string | undefined];
        if (!(METIERS_INDEPENDANTS as readonly string[]).includes(nomMetier)) continue;
        if (!parDep.has(r.departement)) parDep.set(r.departement, await communesDuDepartement(r.departement));
        const c = parDep.get(r.departement)!.find((x) => x.nom === r.commune);
        if (!c) continue;
        const avant = { recherches: bilan.recherches, fiches: bilan.fiches, qualifies: bilan.qualifies };
        bilan.couples.push(`(revue) ${r.metier} · ${c.nom}`);
        await chercher(nomMetier, variante ?? RECHERCHE_METIER[nomMetier], !variante, c, 1);
        bilan.revues++;
        await sql`update public.recherches_independants set fait_le = now(),
                    recherches = recherches + ${bilan.recherches - avant.recherches}, fiches = fiches + ${bilan.fiches - avant.fiches},
                    qualifies = qualifies + ${bilan.qualifies - avant.qualifies}
                  where metier = ${r.metier} and departement = ${r.departement} and commune = ${r.commune}`;
      }
    }
    if (!bilan.arret && bilan.recherches < budget) bilan.arret = "Toutes les communes de France prévues ont été cherchées (et rien à revoir pour l'instant).";
    await sql`update public.tasks set status = 'terminee', finished_at = now(), output = ${sql.json(bilan as never)} where id = ${taskId}`;
    const raisons = Object.entries(bilan.raisons).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} ${n}`).join(", ");
    const md = `## Loïc · photographes et coachs\n\n${bilan.recherches} recherche(s) Google (${deja + bilan.recherches} ce mois-ci sur ${PLAFOND_MOIS}), ${bilan.fiches} nouvelle(s) fiche(s) (dont ${bilan.hors_commune} d'une commune voisine), ${bilan.deja_connues} déjà connue(s), ${bilan.avec_email} avec e-mail, **${bilan.qualifies} qualifié(s)**, ${bilan.ecartes} écarté(s)${raisons ? ` (${raisons})` : ""}.\n\nTri préalable : ${bilan.recherches_ids} recherche(s) « identifiants seulement », ${bilan.recherches_evitees} recherche(s) complète(s) évitée(s).\n\n${bilan.arret ?? ""}\n`;
    console.log(md);
    ajouterResume(md);
  } catch (err) {
    const message = (err as Error).message;
    console.error(message);
    if (taskId) await sql`update public.tasks set status = 'echouee', finished_at = now(), error_message = ${message}, output = ${sql.json(bilan as never)} where id = ${taskId}`;
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

/** Une campagne de la cible, créée si besoin (« Photographes et coachs » en cours ; « Bilans de compétences » en pause). */
async function campagne(sql: Sql, nom: string): Promise<string> {
  const [c] = await sql<{ id: string }[]>`select id from public.campaigns where name = ${nom} limit 1`;
  if (c) return c.id;
  const bilans = nom === CAMPAGNE_BILANS;
  const [n] = await sql<{ id: string }[]>`
    insert into public.campaigns (name, description, status, target_category, started_at, is_demo)
    values (${nom},
            ${bilans ? "Cible à part depuis le 2/12 : bilans de compétences, coaching professionnel, reconversion. En pause tant que Broise ne l'a pas reprise."
                     : "Nouvelle cible depuis le 26/11 : photographes et coachs sportifs, recherche Google par lot."},
            ${bilans ? "en_pause" : "en_cours"}, ${bilans ? METIER_BILAN : "Photographe, Coach sportif"}, now(), ${SIMULATION})
    returning id`;
  return n.id;
}

async function traiter(sql: Sql, campagnes: { principale: string; bilans: string }, metierCherche: MetierIndep, lieu: { ville: string; cp: string | null }, f: Fiche, bilan: Bilan) {
  // 2/12 : un professionnel du bilan de compétences n'est jamais rangé en « coach sportif » (nom, puis texte de son site).
  let metier: MetierIndep = metierCherche;
  let raison: string | null = null;
  // 2/12 (demande de Broise) : métier vérifié sur le nom (verifierMetier, cible.ts), puis sur le texte du site.
  const avant = verifierMetier(f.nom, metier);
  if (!avant.ok && avant.action === "ranger") metier = avant.metier;
  let email: string | null = null;
  let emailSource: string | null = null;
  let siteUrl: string | null = null;
  // 30/11 (demande de Broise) : club, association, collectivité, agence… écartés sur le nom, avant toute maquette.
  if (!avant.ok && avant.action === "ecarter") raison = avant.pourquoi;
  else if (f.nbAvis >= AVIS_MAX) raison = `${f.nbAvis} avis Google : déjà une clientèle installée.`;
  else if (!f.site || estReseauSocial(f.site) || !hote(f.site)) raison = "Pas de vrai site : pas d'e-mail trouvable.";
  else {
    const [analyse, eq] = await Promise.all([analyserSite(f.site), equipement(f.site)]);
    const apres = eq.repond ? verifierMetier(f.nom, metier, eq.texte) : ({ ok: true } as const);
    if (!apres.ok && apres.action === "ranger") metier = apres.metier;
    siteUrl = analyse.url ?? f.site;
    email = analyse.email;
    emailSource = analyse.emailSource;
    // 26/11 : site hébergé en sous-domaine d'une plateforme (train.strivee.app) et adresse de la plateforme
    // (…@strivee.app) : ce n'est pas son adresse à elle.
    const h = hote(siteUrl) ?? "";
    const domaine = email?.split("@")[1] ?? "";
    if (email && h !== domaine && !h.startsWith("www.") && h.endsWith(`.${domaine}`)) { email = null; emailSource = null; }
    if (!eq.repond) raison = "Son site ne répond pas.";
    else if (!apres.ok && apres.action === "ecarter") raison = apres.pourquoi;
    else if (!email) raison = "Pas d'e-mail trouvé sur son site.";
    else if (eq.resa) raison = "A déjà la réservation en ligne.";
  }
  if (email) {
    bilan.avec_email++;
    const [{ oppose }] = await sql<{ oppose: boolean }[]>`select public.is_opposed(${email}) as oppose`;
    if (oppose) { bilan.opposes++; raison = "Sur la liste d'opposition."; email = null; emailSource = null; }
  }
  const qualifie = raison === null;
  if (qualifie) bilan.qualifies++;
  else { bilan.ecartes++; const k = raisonCourte(raison!); bilan.raisons[k] = (bilan.raisons[k] ?? 0) + 1; }
  const ligne = {
    campaign_id: metier === METIER_BILAN ? campagnes.bilans : campagnes.principale,
    name: f.nom,
    category: metier,
    address: f.adresse || null,
    city: lieu.ville,
    postal_code: lieu.cp,
    email: qualifie ? email : null,
    phone: f.telephone,
    current_website: siteUrl ?? f.site,
    has_website: Boolean(f.site),
    source: "Fiche Google (recherche par lot) + site",
    score: qualifie ? 80 : null,
    status: qualifie ? "qualifie" : "ecarte",
    notes: null,
    google_place_id: f.placeId,
    website_quality: qualifie ? "correct" : null,
    email_source: qualifie ? emailSource : null,
    score_reason: qualifie ? `Site sans réservation en ligne, ${f.nbAvis} avis Google.` : raison,
    last_checked_at: new Date(),
    is_demo: SIMULATION,
  };
  const colonnes = Object.keys(ligne) as (keyof typeof ligne)[];
  await sql`insert into public.prospects ${sql(sansNul(ligne), colonnes)}
            on conflict (google_place_id) where google_place_id is not null do nothing`;
}

await main();
