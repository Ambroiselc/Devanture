// Retire un prospect du bloc « Prospects intéressés » de la vue d'ensemble (15/12, demande de Broise) : supprime ses
// lignes de maquette_interets. « retirer-interet <id du prospect> » en 1re ligne de tests/compteur.txt ;
// sans identifiant, liste seulement les lignes (identifiants, dates, traité ou non). Sortie masquée (dépôt public).
import { connecter } from "./lib/db.ts";

const id = (process.argv[2] ?? "").trim().toLowerCase();
const sql = connecter();
try {
  const lignes = await sql<{ id: string; prospect_id: string | null; cree_le: Date; traite_le: Date | null; message: string | null }[]>`
    select id, prospect_id, cree_le, traite_le, message from public.maquette_interets order by cree_le desc limit 20`;
  for (const l of lignes) console.log(`${l.id} · prospect ${l.prospect_id} · ${l.cree_le.toISOString().slice(0, 16)} · ${l.traite_le ? "traité" : "à traiter"} · ${l.message?.startsWith("Par e-mail") ? "par e-mail" : "clic"}`);
  if (/^[0-9a-f-]{36}$/.test(id)) {
    const n = await sql`delete from public.maquette_interets where prospect_id = ${id} returning id`;
    console.log(`${n.length} ligne(s) retirée(s) pour le prospect ${id}.`);
  }
} finally {
  await sql.end();
}
