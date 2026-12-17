// 17/12 (Broise : « revient à partir de », formulation bizarre) : remplace l'ancienne phrase de prix par la nouvelle
// (LIGNE_PRIX_INDEPENDANT) dans les e-mails pas encore partis (premiers e-mails et relances). Sans « --ecrire » : compte
// seulement. Chiffres uniquement (dépôt public).
import { connecter } from "./lib/db.ts";
import { LIGNE_PRIX_INDEPENDANT } from "./lib/paiement.ts";
const ANCIENNE = "Si elle vous plaît, le site complet revient à partir de 19 € par mois, sans frais de création et sans engagement.";
const ecrire = process.argv.includes("--ecrire");
const sql = connecter();
try {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int n from public.emails
    where sent_at is null and status in ('valide', 'a_valider') and position(${ANCIENNE} in body) > 0`;
  let faits = 0;
  if (ecrire) faits = (await sql`update public.emails set body = replace(body, ${ANCIENNE}, ${LIGNE_PRIX_INDEPENDANT})
    where sent_at is null and status in ('valide', 'a_valider') and position(${ANCIENNE} in body) > 0`).count;
  console.log(`${n} e-mails pas partis avec l'ancienne phrase, ${faits} remplacés.`);
} finally { await sql.end(); }
