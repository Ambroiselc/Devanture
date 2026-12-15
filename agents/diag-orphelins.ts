// Diagnostic en lecture seule (15/12) : messages reçus des 7 derniers jours SANS prospect rattaché, et pourquoi
// Inès ne les a pas reliés (étiquette, fil In-Reply-To, objet). « orphelins » en 1re ligne de tests/compteur.txt.
// Sortie masquée (dépôt public) : seulement des identifiants, des oui/non et des domaines techniques.
import { connecter } from "./lib/db.ts";
import { prospectDepuisAdresse } from "./lib/boite.ts";

const sql = connecter();
const dom = (x: string | null) => (x ?? "").replace(/[<>\s]/g, "").split("@")[1] ?? "?";
try {
  const lignes = await sql<{ id: string; status: string; category: string | null; created_at: Date; subject: string | null;
    to_email: string | null; in_reply_to: string | null; references_ids: string | null; from_email: string | null }[]>`
    select id, status, category, created_at, subject, to_email, in_reply_to, references_ids, from_email
    from public.mailbox_messages where direction = 'entrant' and prospect_id is null and created_at > now() - interval '7 days'
      and coalesce(category, '') not in ('chauffe', 'automatique', 'spam') order by created_at desc limit 40`;
  console.log(`${lignes.length} message(s) reçu(s) sans prospect sur 7 jours.`);
  for (const m of lignes) {
    const tag = prospectDepuisAdresse(m.to_email);
    const [tagExiste] = tag ? await sql<{ status: string }[]>`select status from public.prospects where id = ${tag}` : [];
    const refs = [m.in_reply_to, ...(m.references_ids ?? "").split(/\s+/)].map((x) => (x ?? "").replace(/[<>\s]/g, "")).filter(Boolean);
    const [parFil] = refs.length ? await sql<{ status: string }[]>`
      select p.status from public.emails e join public.prospects p on p.id = e.prospect_id
      where e.provider_id is not null and replace(replace(e.provider_id, '<', ''), '>', '') = any(${refs}) limit 1` : [];
    const sujet = (m.subject ?? "").replace(/^\s*((re|tr|fwd?|réf)\s*:\s*)+/i, "").trim();
    const parSujet = await sql<{ prospect_id: string; status: string; sender: string | null; provider_id: string | null; sent_at: Date | null; pstatus: string }[]>`
      select e.prospect_id, e.status, e.sender, e.provider_id, e.sent_at, p.status as pstatus
      from public.emails e join public.prospects p on p.id = e.prospect_id
      where e.sent_at is not null and lower(trim(e.subject)) = lower(${sujet}) order by e.sent_at desc limit 5`;
    const [parAdresse] = m.from_email ? await sql<{ n: number }[]>`select count(*)::int as n from public.prospects where lower(email) = lower(${m.from_email})` : [{ n: 0 }];
    console.log([m.id, m.created_at.toISOString().slice(0, 16), `statut=${m.status}`, `cat=${m.category}`,
      `a=${m.to_email?.includes("+p-") ? "etiquette" : dom(m.to_email)}`, `etiquette=${tag ? (tagExiste ? `prospect ${tagExiste.status}` : "prospect introuvable") : "non"}`,
      `inReplyTo=${m.in_reply_to ? dom(m.in_reply_to) : "aucun"}`, `refs=${refs.length}`, `parFil=${parFil ? parFil.status : "non"}`,
      `deDomaine=${dom(m.from_email)}`, `memeAdresseFiche=${parAdresse.n}`,
      `memeObjet=${parSujet.length}`, ...parSujet.map((e) => `[prospect ${e.prospect_id} ${e.pstatus} · e-mail ${e.status} · ${e.sent_at?.toISOString().slice(0, 16)} · depuis ${dom(e.sender)} · id ${e.provider_id ? dom(e.provider_id) : "aucun"} · memeId=${refs.includes((e.provider_id ?? "").replace(/[<>\s]/g, ""))}]`)].join(" · "));
  }
} finally {
  await sql.end();
}
