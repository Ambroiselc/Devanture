// 7/12 (demande de Broise : un photographe qui avait répondu « Non merci ! » le 3/12 était proposé à l'appel comme
// « chaud » / « a déjà écrit ») : retrouve TOUS les prospects qui ont refusé par e-mail (catégorie « pas intéressé » ou
// STOP, ou refus clair reconnu par le code, `refusClair`) mais dont la fiche n'est pas « refusé » ou dont l'adresse
// n'est pas en opposition. Lecture seule par défaut ; « refus appliquer » en 1re ligne de tests/compteur.txt corrige :
// fiche « refusé », e-mails pas encore partis annulés, adresse de la fiche en opposition (motif « refus »).
// Sortie masquée (dépôt public) : seul le début de l'identifiant du prospect apparaît.
import { readFileSync } from "node:fs";
import { connecter } from "./lib/db.ts";
import { refusClair } from "./lib/boite.ts";

const appliquer = /appliquer/i.test(readFileSync("tests/compteur.txt", "utf8").split("\n")[0] ?? "");
const sql = connecter();
try {
  const messages = await sql<{ prospect_id: string; category: string | null; body_text: string | null; created_at: Date }[]>`
    select m.prospect_id, m.category, m.body_text, m.created_at
    from public.mailbox_messages m
    where m.direction = 'entrant' and m.prospect_id is not null and not m.auto_submitted
      and coalesce(m.category, '') not in ('automatique', 'spam', 'chauffe')
    order by m.created_at`;
  // Dernier message écrit de chaque prospect : refus ou non (il a pu changer d'avis après).
  const dernier = new Map<string, { refus: boolean; parCode: boolean; categorie: string | null; quand: Date }>();
  for (const m of messages) {
    const parCode = refusClair(m.body_text ?? "");
    const refus = ["pas_interesse", "stop"].includes(m.category ?? "") || (parCode && !["interesse", "rendez_vous"].includes(m.category ?? "x"));
    // Un refus reconnu par le code alors que l'IA a dit « intéressé » : signalé, jamais corrigé sans Broise.
    dernier.set(m.prospect_id, { refus, parCode, categorie: m.category, quand: m.created_at });
  }
  const ids = [...dernier.keys()];
  const fiches = ids.length ? await sql<{ id: string; status: string; email: string | null; oppose: boolean; a_envoyer: number; vues: number }[]>`
    select p.id, p.status, p.email,
           (p.email is not null and public.is_opposed(lower(p.email))) as oppose,
           (select count(*)::int from public.emails e where e.prospect_id = p.id and e.status in ('a_valider', 'valide')) as a_envoyer,
           coalesce((select max(w.vues) from public.websites w where w.prospect_id = p.id and w.kind = 'demo'), 0)::int as vues
    from public.prospects p where p.id = any(${ids}::uuid[])` : [];

  let aCorriger = 0, corriges = 0, douteux = 0;
  for (const f of fiches) {
    const d = dernier.get(f.id)!;
    const court = f.id.slice(0, 8);
    if (d.parCode && ["interesse", "rendez_vous"].includes(d.categorie ?? "")) {
      douteux++;
      console.log(`À VÉRIFIER ${court} · statut=${f.status} · dernier message rangé « ${d.categorie} » mais ressemble à un refus · ${d.quand.toISOString().slice(0, 10)}`);
      continue;
    }
    if (!d.refus || f.status === "client") continue;
    const ok = f.status === "refuse" && (f.oppose || !f.email) && f.a_envoyer === 0;
    if (ok) continue;
    aCorriger++;
    console.log(`REFUS ${court} · statut=${f.status} · opposition=${f.oppose ? "oui" : "non"} · e-mails en attente=${f.a_envoyer} · maquette ouverte ${f.vues}× · catégorie=${d.categorie} · reconnu par le code=${d.parCode ? "oui" : "non"} · ${d.quand.toISOString().slice(0, 10)}`);
    if (!appliquer) continue;
    await sql`update public.prospects set status = 'refuse' where id = ${f.id} and status <> 'client'`;
    await sql`update public.emails set status = 'annule' where prospect_id = ${f.id} and status in ('a_valider', 'valide')`;
    await sql`insert into public.opposition_list (email, business_name, reason, notes, is_demo)
              select lower(email), name, 'refus', 'A répondu ne pas être intéressé (rattrapage du 7/12).', false
              from public.prospects where id = ${f.id} and email is not null
              on conflict do nothing`;
    corriges++;
  }
  console.log(`\n${messages.length} messages écrits lus, ${ids.length} prospects. Refus mal rangés : ${aCorriger}` +
    (appliquer ? `, corrigés : ${corriges}.` : " (lecture seule ; « refus appliquer » pour corriger).") +
    (douteux ? ` À vérifier à la main : ${douteux}.` : ""));
} finally {
  await sql.end();
}
