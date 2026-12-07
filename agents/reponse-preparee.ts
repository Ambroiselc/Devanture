// Réponse préparée (2/12, demande de Broise : relancer Rémi pour fixer l'appel) : envoie, dans le fil du SEUL prospect
// « intéressé », la réponse écrite dans tests/reponse-preparee.txt, comme si Broise l'avait tapée dans la boîte mail
// (sent_by = 'broise', statut « valide » → Inès l'envoie juste après, dans le même lancement, avec la citation du fil).
// 1re ligne du fichier : « envoyer » (sinon rien) ; ensuite le texte. {salutation} = 1re ligne du dernier message que
// nous lui avons envoyé (« Bonjour Rémi, ») : aucun nom de prospect dans le dépôt public. La signature est ajoutée ici.
// Sans effet si la même réponse lui a déjà été préparée.
import { readFileSync } from "node:fs";
import { connecter } from "./lib/db.ts";
import { estIndependant } from "./lib/cible.ts";
import { objetReponse } from "./lib/boite.ts";

// 2/12 après-midi : 2e ligne facultative « cible: stop » = répondre à la DERNIÈRE demande d'arrêt reçue (moins de 2 jours),
// seule réponse permise après un STOP (exception de la liste d'opposition : réponse de Broise au message STOP, 7 jours).
const [ordre, ...lignes] = readFileSync("tests/reponse-preparee.txt", "utf8").replace(/\r/g, "").split("\n");
const cibleStop = /^cible:\s*stop$/i.test(lignes[0]?.trim() ?? "");
const reste = cibleStop ? lignes.slice(1) : lignes;
if (ordre.trim() !== "envoyer") {
  console.log("Rien à envoyer (1re ligne différente de « envoyer »).");
  process.exit(0);
}
const sql = connecter();
try {
  type Recu = { id: string; thread_id: string | null; email_id: string | null; from_email: string; subject: string; category: string | null; prospect_id: string };
  let p: { id: string; category: string | null };
  let recu: Recu | undefined;
  if (cibleStop) {
    [recu] = await sql<Recu[]>`
      select id, thread_id, email_id, from_email, subject, category, prospect_id from public.mailbox_messages
      where direction = 'entrant' and category = 'stop' and prospect_id is not null
        and coalesce(received_at, created_at) > now() - interval '2 days'
      order by coalesce(received_at, created_at) desc limit 1`;
    if (!recu) throw new Error("Aucune demande d'arrêt reçue ces 2 derniers jours.");
    [p] = await sql<{ id: string; category: string | null }[]>`select id, category from public.prospects where id = ${recu.prospect_id}`;
  } else {
    const cibles = await sql<{ id: string; category: string | null }[]>`
      select id, category from public.prospects where status = 'interesse' and is_demo = false`;
    if (cibles.length !== 1) throw new Error(`${cibles.length} prospect(s) intéressé(s) : il en faut exactement un.`);
    p = cibles[0];
    [recu] = await sql<Recu[]>`
      select id, thread_id, email_id, from_email, subject, category, prospect_id from public.mailbox_messages
      where prospect_id = ${p.id} and direction = 'entrant' order by coalesce(received_at, created_at) desc limit 1`;
  }
  const [envoye] = await sql<{ body_text: string }[]>`
    select body_text from public.mailbox_messages
    where prospect_id = ${p.id} and direction = 'sortant' and status = 'envoye' order by coalesce(sent_at, created_at) desc limit 1`;
  if (!recu) throw new Error("Fil introuvable (aucun message reçu).");
  // « Bonjour Rémi, » au début d'un de nos messages (le plus récent d'abord), sinon « Bonjour, ».
  const nos = await sql<{ body_text: string }[]>`
    select body_text from public.mailbox_messages where prospect_id = ${p.id} and direction = 'sortant'
    order by coalesce(sent_at, created_at) desc limit 5`;
  let salutation = "Bonjour,";
  for (const m of [...(envoye ? [envoye] : []), ...nos]) {
    const t = m.body_text.trim().match(/^bonjour\s+([a-zà-öø-ÿ'-]{2,20})\s*[,.!\n]/i);
    if (t) { salutation = `Bonjour ${t[1]},`; break; }
  }
  console.log(salutation === "Bonjour," ? "Salutation : « Bonjour, » (pas de prénom trouvé)." : "Salutation : « Bonjour » + prénom.");
  const [r] = await sql<{ signature: string | null }[]>`select signature from public.agent_settings where agent = 'boite'`;
  let signature = r?.signature?.trim() || "Ambroise Le Clerc\nDevanture";
  if (estIndependant(p.category)) signature = signature.replace(/sites web pour les artisans\b/, "sites web pour les indépendants et les artisans");
  // 7/12 (demande de Broise, relance après un appel manqué) : {maquette} = lien de SA maquette, tel qu'il figure dans nos
  // e-mails (même domaine), sinon /m/<slug> de sa démo ; obligatoire si utilisé (rien ne part sans le lien).
  // Une ligne contenant {telephone} n'est gardée que si la signature contient un numéro (sinon elle disparaît).
  let texte = reste.join("\n").trim().replace("{salutation}", salutation);
  if (texte.includes("{maquette}")) {
    let lien: string | undefined;
    for (const m of [...(envoye ? [envoye] : []), ...nos]) {
      const t = m.body_text.match(/https:\/\/[a-z0-9.-]+\/m\/[a-z0-9]+(?:-[a-z0-9]+)*/i);
      if (t) { lien = t[0]; break; }
    }
    if (!lien) {
      const [w] = await sql<{ slug: string }[]>`
        select slug from public.websites where prospect_id = ${p.id} and kind = 'demo' and slug is not null and status <> 'archive'
        order by created_at desc limit 1`;
      if (w) lien = `https://app.devanture-artisans.fr/m/${w.slug}`;
    }
    if (!lien) throw new Error("Lien de la maquette introuvable : rien n'est envoyé.");
    texte = texte.replace("{maquette}", lien);
  }
  const numero = signature.match(/(?:\+33\s?|0)[1-9](?:[\s.]?\d{2}){4}/)?.[0];
  texte = texte.split("\n").flatMap((l) => (l.includes("{telephone}") ? (numero ? [l.replace("{telephone}", numero)] : []) : [l])).join("\n");
  console.log(numero ? "Numéro repris de la signature." : "Pas de numéro dans la signature : ligne du téléphone retirée.");
  const corps = `${texte.replace(/\n{3,}/g, "\n\n")}\n${signature}`;
  const [deja] = await sql`select 1 from public.mailbox_messages where prospect_id = ${p.id} and direction = 'sortant' and body_text = ${corps}`;
  if (deja) {
    console.log("Cette réponse a déjà été préparée : rien de plus.");
  } else {
    await sql`insert into public.mailbox_messages (direction, thread_id, prospect_id, email_id, reply_to_id, to_email, subject, body_text, status, sent_by, category)
              values ('sortant', ${recu.thread_id ?? recu.id}, ${p.id}, ${recu.email_id}, ${recu.id}, ${recu.from_email},
                      ${objetReponse(recu.subject)}, ${corps}, 'valide', 'broise', ${recu.category})`;
    console.log("Réponse préparée : Inès l'envoie à l'étape suivante.");
  }
} catch (err) {
  // Raison visible dans les annotations (journal public) : uniquement nos propres messages, jamais de donnée du prospect.
  console.log(`::error title=Réponse préparée::${(err as Error).message.replace(/[\r\n]+/g, " ").slice(0, 300)}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
