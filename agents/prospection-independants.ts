// Loïc, nouvelle cible (26/11, décision de Broise) : photographes et coachs sportifs du Nord, du Pas-de-Calais,
// puis des départements voisins. Voir agents/lib/cible.ts.
//
// Méthode (testée le 26/11 sur 150 fiches : 11 retenus) :
//   1. Recherche Google « par lot » : une requête = jusqu'à 20 fiches avec site, note, nombre d'avis et téléphone
//      (Text Search Enterprise, 1 000 requêtes gratuites par mois : plafond suivi ci-dessous). Aucune fiche détaillée.
//   2. Visite du site : e-mail (même méthode que pour les artisans), réservation en ligne, tarifs affichés.
//   3. Règle : e-mail trouvé, moins de 30 avis, ni réservation en ligne ni tarifs → « qualifié » (Sid prend le relais).
//      Les autres sont enregistrés « écarté » avec la raison (pour ne jamais les relire).
// Tout va dans UNE campagne « Photographes et coachs » (demande de Broise, 26/11). Un couple métier + commune n'est
// cherché qu'une fois : il est noté dans public.recherches_independants (migration 20261126000000).
//
// Usage : node agents/prospection-independants.ts [--recherches 15]
import { parseArgs } from "node:util";
import { connecter, sansNul, type Sql } from "./lib/db.ts";
import { http, httpTenace, SIMULATION, USER_AGENT } from "./lib/http.ts";
import { analyserSite, estReseauSocial, hote } from "./lib/site.ts";
import { ajouterResume, masquer } from "./lib/sortie-publique.ts";
import { AVIS_MAX, METIERS_INDEPENDANTS, nEstPasIndependant, PRIX, RECHERCHE_METIER, RESA, type MetierIndep } from "./lib/cible.ts";

const { values: args } = parseArgs({ options: { recherches: { type: "string", default: "15" } } });

/**
 * Départements parcourus, dans l'ordre. 30/11 (demande de Broise : la zone du Nord s'épuisait en une semaine) : toute la
 * France métropolitaine, par proximité : Hauts-de-France, Île-de-France, Grand Est, Normandie, Centre, Bourgogne-Franche-Comté,
 * Pays de la Loire, Bretagne, Nouvelle-Aquitaine, Auvergne-Rhône-Alpes, Occitanie, Provence-Alpes-Côte d'Azur, Corse.
 */
const DEPARTEMENTS = [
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

/**
 * Recherches en plus dans les villes d'au moins 40 000 habitants (30/11, demande de Broise) : « photographe » ne renvoie
 * que les 20 à 60 premiers ; ces variantes trouvent d'autres indépendants dans la même ville. Une page chacune.
 * Notées dans recherches_independants avec le métier « Photographe · <texte> » (la recherche de base garde « Photographe »).
 */
const VARIANTES: Record<MetierIndep, string[]> = {
  "Photographe": ["photographe mariage", "photographe famille naissance", "photographe portrait", "photographe événementiel"],
  "Coach sportif": ["coach sportif à domicile", "professeur de yoga", "coach pilates", "coach running"],
};
const POPULATION_VARIANTES = 40_000;
/** Communes d'au moins ce nombre d'habitants (les plus peuplées d'abord). */
const POPULATION_MIN = 8000;
/** Plafond mensuel de recherches (1 000 gratuites chez Google, on garde une marge). */
const PLAFOND_MOIS = 950;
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

async function rechercherLot(texte: string, c: Commune, pageToken?: string): Promise<{ fiches: Fiche[]; suivante: string | null }> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("GOOGLE_PLACES_API_KEY manquante.");
  const res = await http("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify({
      textQuery: `${texte} ${c.nom}`, languageCode: "fr", regionCode: "FR", pageSize: 20,
      locationRestriction: { rectangle: { low: { latitude: c.zone.sud, longitude: c.zone.ouest }, high: { latitude: c.zone.nord, longitude: c.zone.est } } },
      ...(pageToken ? { pageToken } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Google Places : erreur ${res.status} ${(await res.text()).slice(0, 200)}`);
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

async function lire(url: string): Promise<{ html: string; url: string } | null> {
  try {
    const res = await http(url, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, redirect: "follow" }, 10_000);
    if (!res.ok || !(res.headers.get("content-type") ?? "text/html").includes("html")) return null;
    return { html: (await res.text()).slice(0, 600_000), url: res.url || url };
  } catch { return null; }
}

const sansScripts = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ");

/** Le site a-t-il déjà une réservation en ligne ou des tarifs ? (accueil + 2 pages tarifs / rendez-vous) */
async function equipement(site: string): Promise<{ repond: boolean; resa: boolean; prix: boolean }> {
  const accueil = await lire(site);
  if (!accueil) return { repond: false, resa: false, prix: false };
  let resa = RESA.test(accueil.html);
  let prix = PRIX.test(sansScripts(accueil.html));
  const liens = new Set<string>();
  for (const m of accueil.html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (!/tarif|prix|rendez|rdv|r[ée]serv|booking|prestation|s[ée]ance|formule/i.test(`${m[1]} ${m[2]}`)) continue;
    try { const u = new URL(m[1], accueil.url); if (u.hostname === new URL(accueil.url).hostname) liens.add(u.toString()); } catch { /* ignoré */ }
  }
  for (const page of [...liens].slice(0, 2)) {
    if (resa && prix) break;
    const p = await lire(page);
    if (!p) continue;
    resa ||= RESA.test(p.html);
    prix ||= PRIX.test(sansScripts(p.html));
  }
  return { repond: true, resa, prix };
}

async function recherchesDuMois(sql: Sql): Promise<number> {
  const [r] = await sql<{ n: number }[]>`
    select coalesce(sum((output->>'recherches')::int), 0)::int as n from public.tasks
    where agent = 'prospection' and output ? 'recherches' and output ? 'cible'
      and started_at >= date_trunc('month', now())`;
  return r?.n ?? 0;
}

async function main() {
  const sql = connecter();
  const bilan = { cible: "independants", recherches: 0, fiches: 0, deja_connues: 0, avec_email: 0, qualifies: 0, ecartes: 0, opposes: 0, erreurs: 0, couples: [] as string[], arret: undefined as string | undefined };
  let taskId: string | null = null;
  try {
    const [loic] = await sql<{ enabled: boolean }[]>`select enabled from public.agent_settings where agent = 'prospection'`;
    if (loic && !loic.enabled) { console.log("Loïc est en pause : rien à faire."); return; }
    const deja = await recherchesDuMois(sql);
    const budget = Math.min(Number.parseInt(args.recherches!, 10) || 15, PLAFOND_MOIS - deja);
    if (budget <= 0) { console.log(`Plafond du mois atteint (${deja} recherches Google) : rien à faire.`); return; }

    const [tache] = await sql<{ id: string }[]>`
      insert into public.tasks (agent, title, status, input, attempts, started_at, is_demo)
      values ('prospection', 'Loïc : photographes et coachs', 'en_cours', ${sql.json({ cible: "independants", recherches: budget })}, 1, now(), ${SIMULATION})
      returning id`;
    taskId = tache.id;

    const campagneId = await campagneUnique(sql);
    // 30/11 : rattrapage des fiches déjà retenues qui ne sont pas des indépendants (pas encore contactées) :
    // fiche « écarté » avec la raison, e-mails pas encore partis « annule ». Leur maquette n'a jamais été envoyée.
    const enAttente = await sql<{ id: string; name: string }[]>`
      select id, name from public.prospects
      where campaign_id = ${campagneId} and status in ('qualifie', 'demo_prete')`;
    const aRetirer = enAttente.filter((p) => nEstPasIndependant(p.name)).map((p) => p.id);
    if (aRetirer.length) {
      await sql`update public.emails set status = 'annule'
                where prospect_id = any(${aRetirer}) and sent_at is null and status in ('brouillon', 'a_valider', 'valide')`;
      await sql`update public.prospects set status = 'ecarte',
                score_reason = 'Pas un indépendant (club, association, collectivité, agence, école…).', updated_at = now()
                where id = any(${aRetirer})`;
      console.log(`${aRetirer.length} fiche(s) déjà retenue(s) écartée(s) : pas des indépendants.`);
    }
    // Couples déjà cherchés.
    const cle = (m: string, d: string, c: string) => `${m}|${d}|${c}`;
    const faits = new Set((await sql<{ metier: string; departement: string; commune: string }[]>`
      select metier, departement, commune from public.recherches_independants`).map((r) => cle(r.metier, r.departement, r.commune)));

    dehors: for (const dep of DEPARTEMENTS) {
      const communes = await communesDuDepartement(dep);
      for (const c of communes) {
        for (const [metier, texte, base] of (METIERS_INDEPENDANTS as readonly MetierIndep[]).flatMap((m) => [
          [m, RECHERCHE_METIER[m], true] as const,
          ...(c.population >= POPULATION_VARIANTES ? VARIANTES[m].map((v) => [m, v, false] as const) : []),
        ])) {
          const nomRecherche = base ? metier : `${metier} · ${texte}`;
          if (faits.has(cle(nomRecherche, dep, c.nom))) continue;
          if (bilan.recherches >= budget) { bilan.arret = `Budget de ${budget} recherche(s) atteint.`; break dehors; }
          faits.add(cle(nomRecherche, dep, c.nom));
          bilan.couples.push(`${nomRecherche} · ${c.nom}`);
          const avant = { recherches: bilan.recherches, fiches: bilan.fiches, qualifies: bilan.qualifies };
          let token: string | undefined;
          for (let page = 0; page < (base ? pagesPour(c.population) : 1) && bilan.recherches < budget; page++) {
            let lot: { fiches: Fiche[]; suivante: string | null };
            try { lot = await rechercherLot(texte, c, token); }
            catch (e) { bilan.erreurs++; console.log(`${metier} · ${c.nom} : ${(e as Error).message}`); break; }
            bilan.recherches++;
            for (const f of lot.fiches) {
              if (f.statut && f.statut !== "OPERATIONAL") continue;
              if (!dansLaCommune(f, c)) continue;
              const [connu] = await sql`select 1 from public.prospects where google_place_id = ${f.placeId}`;
              if (connu) { bilan.deja_connues++; continue; }
              bilan.fiches++;
              await traiter(sql, campagneId, metier, c, f, bilan);
            }
            if (!lot.suivante) break;
            token = lot.suivante;
            await new Promise((r) => setTimeout(r, 2000)); // Google demande un court délai avant la page suivante
          }
          await sql`insert into public.recherches_independants (metier, departement, commune, recherches, fiches, qualifies)
                    values (${nomRecherche}, ${dep}, ${c.nom}, ${bilan.recherches - avant.recherches}, ${bilan.fiches - avant.fiches}, ${bilan.qualifies - avant.qualifies})
                    on conflict do nothing`;
        }
      }
    }
    if (!bilan.arret && bilan.recherches < budget) bilan.arret = "Toutes les communes de France prévues ont été cherchées.";
    await sql`update public.tasks set status = 'terminee', finished_at = now(), output = ${sql.json(bilan as never)} where id = ${taskId}`;
    const md = `## Loïc · photographes et coachs\n\n${bilan.recherches} recherche(s) Google (${deja + bilan.recherches} ce mois-ci sur ${PLAFOND_MOIS}), ${bilan.fiches} nouvelle(s) fiche(s), ${bilan.avec_email} avec e-mail, **${bilan.qualifies} qualifié(s)**, ${bilan.ecartes} écarté(s).\n\n${bilan.arret ?? ""}\n`;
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

/** La campagne unique « Photographes et coachs » (créée par la migration 20261126000000, sinon ici). */
async function campagneUnique(sql: Sql): Promise<string> {
  const [c] = await sql<{ id: string }[]>`select id from public.campaigns where name = 'Photographes et coachs' limit 1`;
  if (c) return c.id;
  const [n] = await sql<{ id: string }[]>`
    insert into public.campaigns (name, description, status, target_category, started_at, is_demo)
    values ('Photographes et coachs', 'Nouvelle cible depuis le 26/11 : photographes et coachs sportifs, recherche Google par lot.',
            'en_cours', 'Photographe, Coach sportif', now(), ${SIMULATION})
    returning id`;
  return n.id;
}

async function traiter(sql: Sql, campagneId: string, metier: MetierIndep, c: Commune, f: Fiche, bilan: { avec_email: number; qualifies: number; ecartes: number; opposes: number }) {
  let raison: string | null = null;
  let email: string | null = null;
  let emailSource: string | null = null;
  let siteUrl: string | null = null;
  // 30/11 (demande de Broise) : club, association, collectivité, agence… écartés sur le nom, avant toute maquette.
  if (nEstPasIndependant(f.nom)) raison = "Pas un indépendant (club, association, collectivité, agence, école…).";
  else if (f.nbAvis >= AVIS_MAX) raison = `${f.nbAvis} avis Google : déjà une clientèle installée.`;
  else if (!f.site || estReseauSocial(f.site) || !hote(f.site)) raison = "Pas de vrai site : pas d'e-mail trouvable.";
  else {
    const [analyse, eq] = await Promise.all([analyserSite(f.site), equipement(f.site)]);
    siteUrl = analyse.url ?? f.site;
    email = analyse.email;
    emailSource = analyse.emailSource;
    // 26/11 : site hébergé en sous-domaine d'une plateforme (train.strivee.app) et adresse de la plateforme
    // (…@strivee.app) : ce n'est pas son adresse à elle.
    const h = hote(siteUrl) ?? "";
    const domaine = email?.split("@")[1] ?? "";
    if (email && h !== domaine && !h.startsWith("www.") && h.endsWith(`.${domaine}`)) { email = null; emailSource = null; }
    if (!eq.repond) raison = "Son site ne répond pas.";
    else if (!email) raison = "Pas d'e-mail trouvé sur son site.";
    else if (eq.resa) raison = "A déjà la réservation en ligne.";
    else if (eq.prix) raison = "Affiche déjà ses tarifs.";
  }
  if (email) {
    bilan.avec_email++;
    const [{ oppose }] = await sql<{ oppose: boolean }[]>`select public.is_opposed(${email}) as oppose`;
    if (oppose) { bilan.opposes++; raison = "Sur la liste d'opposition."; email = null; emailSource = null; }
  }
  const qualifie = raison === null;
  if (qualifie) bilan.qualifies++; else bilan.ecartes++;
  const ligne = {
    campaign_id: campagneId,
    name: f.nom,
    category: metier,
    address: f.adresse || null,
    city: c.nom,
    postal_code: f.adresse.match(/\b(\d{5})\b/)?.[1] ?? c.codesPostaux[0] ?? null,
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
    score_reason: qualifie ? `Site sans réservation en ligne ni tarifs, ${f.nbAvis} avis Google.` : raison,
    last_checked_at: new Date(),
    is_demo: SIMULATION,
  };
  const colonnes = Object.keys(ligne) as (keyof typeof ligne)[];
  await sql`insert into public.prospects ${sql(sansNul(ligne), colonnes)}
            on conflict (google_place_id) where google_place_id is not null do nothing`;
}

await main();
