// Test A/B prix (23/12, Broise : « stat sur les ouvertures de maquette avec ou sans prix »). Lecture seule, chiffres seuls.
// Premiers e-mails des photographes/coachs partis depuis le 17/12 9 h (début réel du test). Pour comparer à durée égale :
// ouverture dans les N jours suivant l'envoi, sur les seuls e-mails partis depuis au moins N jours.
import { connecter } from "./lib/db.ts";
const sql = connecter();
const z = (a: number, n: number, b: number, m: number) => {
  const p = (a + b) / (n + m); const se = Math.sqrt(p * (1 - p) * (1 / n + 1 / m));
  return se ? ((a / n) - (b / m)) / se : 0;
};
const pval = (zz: number) => { // bilatérale, approximation normale
  const t = 1 / (1 + 0.2316419 * Math.abs(zz)); const d = 0.3989423 * Math.exp(-zz * zz / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return 2 * q;
};
try {
  const rows = await sql<{ avec: boolean; envoi: Date; vue: Date | null; vues: number; longue: boolean; reponse: boolean }[]>`
    select e.avec_prix as avec, e.sent_at as envoi, w.premiere_vue as vue, coalesce(w.vues, 0)::int as vues,
           exists (select 1 from public.maquette_visites v where v.website_id = w.id and v.duree_s >= 30) as longue,
           exists (select 1 from public.mailbox_messages m where m.prospect_id = e.prospect_id and m.direction = 'entrant'
                   and coalesce(m.category,'') not in ('chauffe','automatique','spam')) as reponse
    from public.emails e join public.prospects p on p.id = e.prospect_id left join public.websites w on w.id = e.website_id
    where e.relance_de is null and e.sent_at >= timestamptz '2026-12-17 08:00:00+00' and e.is_demo = false
      and p.category in ('Photographe', 'Coach sportif') and e.avec_prix is not null`;
  const now = Date.now();
  console.log(`## ${rows.length} premiers e-mails depuis le 17/12 9 h`);
  for (const [titre, jours] of [["Tout, sans fenêtre", 0], ["Ouverte dans les 1 j, e-mails de plus de 1 j", 1], ["Ouverte dans les 2 j, e-mails de plus de 2 j", 2], ["Ouverte dans les 3 j, e-mails de plus de 3 j", 3], ["Ouverte dans les 5 j, e-mails de plus de 5 j", 5]] as const) {
    const ok = rows.filter((r) => !jours || now - r.envoi.getTime() >= jours * 864e5);
    const ouv = (r: typeof rows[number]) => r.vue !== null && r.vues > 0 && (!jours || r.vue.getTime() - r.envoi.getTime() <= jours * 864e5);
    const g = (a: boolean) => { const s = ok.filter((r) => r.avec === a); return { n: s.length, o: s.filter(ouv).length, l: s.filter((r) => ouv(r) && r.longue).length, rep: s.filter((r) => r.reponse).length }; };
    const A = g(true), S = g(false);
    const zz = z(A.o, A.n, S.o, S.n);
    console.log(`${titre} : AVEC prix ${A.o}/${A.n} (${A.n ? Math.round(100 * A.o / A.n) : 0} %, visite ≥30 s ${A.l}, réponses ${A.rep}) | SANS ${S.o}/${S.n} (${S.n ? Math.round(100 * S.o / S.n) : 0} %, visite ≥30 s ${S.l}, réponses ${S.rep}) | z=${zz.toFixed(2)} p=${pval(zz).toFixed(3)}`);
  }
  const parJour: Record<string, number[]> = {};
  for (const r of rows) { const k = r.envoi.toISOString().slice(5, 10); parJour[k] ??= [0, 0]; parJour[k][r.avec ? 0 : 1]++; }
  console.log("## Envois par jour (avec / sans) : " + Object.entries(parJour).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(", "));
} finally { await sql.end(); }
