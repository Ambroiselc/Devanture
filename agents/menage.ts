// Ménage de la base (30/11, demande de Broise : « le tableau de bord rame, supprime ce qui est gardé VRAIMENT inutilement »).
// SIMULATION par défaut : compte ce qui serait supprimé, sans rien toucher. « appliquer » en 1re ligne de tests/menage.txt
// (workflow menage.yml) : supprime pour de bon, dans une seule transaction.
//
// Ce qui part :
//  1. Les ARTISANS jamais contactés (nouveau, qualifié, démo prête ou écarté ; aucun e-mail parti, aucun message reçu,
//     pas client, jamais cliqué « Ce site m'intéresse »), avec leurs maquettes et leurs e-mails jamais envoyés.
//     Les photographes et coachs restent tous (Loïc s'en sert pour ne jamais relire la même fiche Google).
//  2. Les captures d'écran des maquettes (website_captures) : elles servaient aux e-mails avec image, arrêtés le 13/11.
//  3. Les maquettes archivées qui n'ont jamais été envoyées à personne (remplacées par une nouvelle version).
// Ce qui reste : tout prospect contacté (relances, liens déjà envoyés), les clients, la liste d'opposition, les
// réponses reçues, les statistiques d'ouverture, les journaux des agents (déjà nettoyés après 90 jours).
import { readFileSync } from "node:fs";
import { connecter } from "./lib/db.ts";
import { METIERS_INDEPENDANTS } from "./lib/cible.ts";
import { ajouterResume } from "./lib/sortie-publique.ts";

const premiereLigne = (() => {
  try { return readFileSync("tests/menage.txt", "utf8").split("\n")[0].trim().toLowerCase(); }
  catch { return ""; }
})();
const appliquer = premiereLigne === "appliquer";
// 30/11 : « compacter » rend tout de suite la place libérée (VACUUM FULL des tables vidées) et met à jour la description
// de la campagne des indépendants (toute la France).
const compacter = premiereLigne === "compacter";

const sql = connecter();
const indeps = [...METIERS_INDEPENDANTS];

async function tailles() {
  return sql<{ table: string; taille: string; octets: number }[]>`
    select c.relname as table, pg_size_pretty(pg_total_relation_size(c.oid)) as taille, pg_total_relation_size(c.oid)::bigint as octets
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by pg_total_relation_size(c.oid) desc limit 12`;
}

async function compacterBase() {
  const avant = await tailles();
  await sql`update public.campaigns set description = 'Nouvelle cible depuis le 26/11 : photographes et coachs sportifs de toute la France, par proximité (Hauts-de-France d''abord), recherche Google par lot.'
            where name = 'Photographes et coachs'`;
  for (const t of ["website_captures", "websites", "emails", "prospects", "task_events", "tasks"]) {
    await sql.unsafe(`vacuum (full, analyze) public.${t}`);
  }
  const apres = await tailles();
  const lignes = ["## Base compactée", "", "| Table | Avant | Après |", "| --- | --- | --- |",
    ...avant.map((t) => `| ${t.table} | ${t.taille} | ${apres.find((x) => x.table === t.table)?.taille ?? "—"} |`)];
  const md = lignes.join("\n");
  console.log(md);
  ajouterResume(md);
}

async function main() {
  if (compacter) return compacterBase();
  const avant = await tailles();
  const lignes: string[] = [`## Ménage de la base — ${appliquer ? "APPLIQUÉ" : "simulation (rien n'est supprimé)"}`, ""];

  await sql.begin(async (tx) => {
    // 1. Artisans jamais contactés.
    const artisans = await tx<{ id: string }[]>`
      select p.id from public.prospects p
      where not (coalesce(p.category, '') = any(${indeps}))
        and p.status in ('nouveau', 'qualifie', 'demo_prete', 'ecarte')
        and p.is_demo = false
        and not exists (select 1 from public.emails e where e.prospect_id = p.id and e.sent_at is not null)
        and not exists (select 1 from public.mailbox_messages m where m.prospect_id = p.id)
        and not exists (select 1 from public.clients c where c.prospect_id = p.id)
        and not exists (select 1 from public.maquette_interets i where i.prospect_id = p.id)`;
    const ids = artisans.map((a) => a.id);
    const [{ maquettes }] = ids.length
      ? await tx<{ maquettes: number }[]>`select count(*)::int as maquettes from public.websites where prospect_id = any(${ids})`
      : [{ maquettes: 0 }];
    const [{ emails }] = ids.length
      ? await tx<{ emails: number }[]>`select count(*)::int as emails from public.emails where prospect_id = any(${ids})`
      : [{ emails: 0 }];
    lignes.push(`1. Artisans jamais contactés : **${ids.length}** fiches, ${maquettes} maquettes, ${emails} e-mails jamais envoyés.`);

    // 2. Captures d'écran.
    const [{ captures }] = await tx<{ captures: number }[]>`select count(*)::int as captures from public.website_captures`;
    const [{ avecImage }] = await tx<{ avecImage: number }[]>`
      select count(*)::int as "avecImage" from public.emails where sent_at is null and coalesce(with_image, false)`;
    lignes.push(`2. Captures d'écran des maquettes : **${captures}** (e-mails pas encore partis prévus avec image : ${avecImage}, envoyés sans).`);

    // 3. Maquettes archivées jamais envoyées (hors fiches déjà comptées au 1).
    const archivees = await tx<{ id: string }[]>`
      select w.id from public.websites w
      where w.kind = 'demo' and w.status = 'archive' and not (w.prospect_id = any(${ids}))
        and w.vues = 0 -- 4/12 : une maquette ouverte reste (compteur « maquettes ouvertes »)
        and not exists (select 1 from public.emails e where e.website_id = w.id and e.sent_at is not null)`;
    lignes.push(`3. Maquettes archivées jamais envoyées : **${archivees.length}**.`);

    if (appliquer) {
      if (ids.length) {
        // Les e-mails partent avec leur prospect (on delete cascade), les maquettes aussi ; les tâches gardent leur
        // ligne sans le prospect (on delete set null).
        for (let i = 0; i < ids.length; i += 500) {
          await tx`delete from public.prospects where id = any(${ids.slice(i, i + 500)})`;
        }
      }
      await tx`update public.emails set with_image = false where sent_at is null and coalesce(with_image, false)`;
      await tx`delete from public.website_captures`;
      if (archivees.length) await tx`delete from public.websites where id = any(${archivees.map((a) => a.id)})`;
    } else {
      throw new Simulation();
    }
  }).catch((e) => { if (!(e instanceof Simulation)) throw e; });

  const apres = appliquer ? await tailles() : null;
  lignes.push("", "| Table | Avant | Après |", "| --- | --- | --- |");
  for (const t of avant) lignes.push(`| ${t.table} | ${t.taille} | ${apres?.find((x) => x.table === t.table)?.taille ?? "—"} |`);
  if (appliquer) lignes.push("", "La place libérée est récupérée par la base au fil des jours (nettoyage automatique de PostgreSQL).");
  const md = lignes.join("\n");
  console.log(md);
  ajouterResume(md);
}

class Simulation extends Error {}

main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; }).finally(() => sql.end());
