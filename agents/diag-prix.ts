// Diagnostic du test A/B prix (17/12, Broise : « pourquoi aucun e-mail avec le prix ce matin ? »).
// Lecture seule, chiffres agrégés uniquement (dépôt public : aucun nom ni texte de prospect).
import { connecter } from "./lib/db.ts";
import { groupeAvecPrix } from "./lib/paiement.ts";
import { METIERS_INDEPENDANTS } from "./lib/cible.ts";
const sql = connecter();
const indep = (c: string | null) => (METIERS_INDEPENDANTS as readonly string[]).includes(c ?? "");
try {
  const envoyes = await sql<{ prospect_id: string; category: string | null; relance: boolean; avec_prix: boolean | null; cree: Date; envoye: Date; updated: Date }[]>`
    select e.prospect_id, p.category, e.relance_de is not null as relance, e.avec_prix, e.created_at as cree, e.sent_at as envoye, e.updated_at as updated
    from public.emails e join public.prospects p on p.id = e.prospect_id
    where e.sent_at >= timestamptz '2026-12-18 16:00:00+00' and e.is_demo = false order by e.sent_at`;
  console.log("## Envoyés depuis le 18/12 17 h (heure UTC) : n° | envoi | relance | indep | groupe prix (code) | prix dans le texte | créé le");
  envoyes.forEach((e, i) => console.log([i + 1, e.envoye.toISOString().slice(5, 16), e.relance ? "relance" : "1er", indep(e.category) ? "indep" : "artisan",
    groupeAvecPrix(e.prospect_id) ? "AVEC" : "sans", e.avec_prix ? "PRIX" : "-", e.cree.toISOString().slice(5, 16)].join(" | ")));
  const file = await sql<{ prospect_id: string; category: string | null; status: string; avec_prix: boolean | null; cree: Date }[]>`
    select e.prospect_id, p.category, e.status, e.avec_prix, e.created_at as cree
    from public.emails e join public.prospects p on p.id = e.prospect_id
    where e.sent_at is null and e.relance_de is null and e.status in ('valide','a_valider') and e.is_demo = false`;
  const t: Record<string, number> = {};
  for (const e of file) {
    const k = `${e.status} | ${indep(e.category) ? "indep" : "artisan"} | créé ${e.cree < new Date("2026-12-16T12:00:00Z") ? "avant 16/12 13h" : "après 16/12 13h"} | groupe ${groupeAvecPrix(e.prospect_id) ? "AVEC" : "sans"} | texte ${e.avec_prix ? "PRIX" : "-"}`;
    t[k] = (t[k] ?? 0) + 1;
  }
  console.log("## File des 1ers e-mails pas encore partis");
  for (const [k, n] of Object.entries(t).sort()) console.log(`${n} × ${k}`);
} finally { await sql.end(); }
