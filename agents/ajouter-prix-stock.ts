// 17/12 (Broise) : les premiers e-mails écrits avant le test A/B (16/12) n'ont pas la ligne de prix, même dans le groupe
// « avec prix ». On l'ajoute aux e-mails validés pas encore partis de ce groupe (même phrase, même place que redigerEmail).
// Sans « --ecrire » : compte seulement. Chiffres uniquement (dépôt public).
import { connecter } from "./lib/db.ts";
import { groupeAvecPrix, PREFIXE_LIGNE_PRIX } from "./lib/paiement.ts";
import { METIERS_INDEPENDANTS } from "./lib/cible.ts";
import { avecLignePrix } from "./lib/redaction-email.ts";
const ecrire = process.argv.includes("--ecrire");
const sql = connecter();
try {
  const stock = await sql<{ id: string; prospect_id: string; body: string }[]>`
    select e.id, e.prospect_id, e.body from public.emails e join public.prospects p on p.id = e.prospect_id
    where e.status = 'valide' and e.sent_at is null and e.relance_de is null and e.is_demo = false
      and p.category = any(${[...METIERS_INDEPENDANTS]}) and position(${PREFIXE_LIGNE_PRIX} in e.body) = 0`;
  const cibles = stock.filter((e) => groupeAvecPrix(e.prospect_id));
  let faits = 0;
  for (const e of cibles) {
    const corps = avecLignePrix(e.body);
    if (corps === e.body) continue;
    if (ecrire) await sql`update public.emails set body = ${corps} where id = ${e.id} and status = 'valide' and sent_at is null`;
    faits++;
  }
  // La base ne remplit emails.avec_prix que pour les e-mails créés depuis le 16/12 : on le pose ici pour tout le stock
  // (avec et sans prix), sinon ces e-mails manqueraient dans la comparaison du test.
  const marques = ecrire ? (await sql`update public.emails e set avec_prix = position(${PREFIXE_LIGNE_PRIX} in e.body) > 0
    from public.prospects p where p.id = e.prospect_id and e.status = 'valide' and e.sent_at is null and e.relance_de is null
      and e.is_demo = false and p.category = any(${[...METIERS_INDEPENDANTS]}) and e.avec_prix is null and coalesce(e.body, '') <> ''`).count : 0;
  console.log(`${marques} e-mails marqués avec_prix.`);
  console.log(`${stock.length} e-mails sans prix en stock, ${cibles.length} du groupe « avec prix », ${faits} ${ecrire ? "modifiés" : "à modifier (essai)"}.`);
} finally { await sql.end(); }
