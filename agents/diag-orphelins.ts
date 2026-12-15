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

// 2) Messages « intéressé » / « rendez-vous » des 3 derniers jours : ce qui les empêche d'apparaître dans « À appeler ».
const sql2 = connecter();
try {
  const recents = await sql2<{ id: string; created_at: Date; category: string | null; prospect_id: string | null }[]>`
    select id, created_at, category, prospect_id from public.mailbox_messages
    where direction = 'entrant' and created_at > now() - interval '3 days' and category in ('interesse', 'rendez_vous', 'question')
    order by created_at desc limit 20`;
  console.log(`${recents.length} message(s) intéressé / rendez-vous / question sur 3 jours.`);
  for (const m of recents) {
    const [p] = m.prospect_id ? await sql2<{ status: string; tel: boolean; category: string | null; created_at: Date }[]>`
      select status, phone is not null and length(phone) > 5 as tel, category, created_at from public.prospects where id = ${m.prospect_id}` : [];
    const sites = m.prospect_id ? await sql2<{ status: string; vues: number; kind: string; is_demo: boolean }[]>`
      select status, vues, kind, is_demo from public.websites where prospect_id = ${m.prospect_id}` : [];
    const envois = m.prospect_id ? await sql2<{ status: string; relance: boolean }[]>`
      select status, relance_de is not null as relance from public.emails where prospect_id = ${m.prospect_id} and sent_at is not null` : [];
    const interets = m.prospect_id ? await sql2<{ n: number }[]>`select count(*)::int as n from public.maquette_interets where prospect_id = ${m.prospect_id}` : [{ n: 0 }];
    console.log([m.id, m.created_at.toISOString().slice(0, 16), `cat=${m.category}`, `prospect=${m.prospect_id ?? "aucun"}`,
      p ? `statut=${p.status} · tel=${p.tel} · metier=${p.category} · cree=${p.created_at.toISOString().slice(0, 10)}` : "",
      `sites=${sites.map((s) => `${s.kind}/${s.status}/vues ${s.vues}/demo ${s.is_demo}`).join(",")}`,
      `envois=${envois.map((e) => `${e.relance ? "relance" : "1er"}:${e.status}`).join(",")}`, `clics=${interets[0].n}`].join(" · "));
  }
} finally {
  await sql2.end();
}

// 3) Rang dans « À appeler » (100 maquettes ouvertes au plus, les plus récemment ouvertes d'abord) et appels notés.
const sql3 = connecter();
try {
  const ids = (await sql3<{ prospect_id: string }[]>`select prospect_id from public.mailbox_messages
    where direction = 'entrant' and created_at > now() - interval '3 days' and category in ('interesse', 'rendez_vous') and prospect_id is not null`).map((x) => x.prospect_id);
  for (const id of new Set(ids)) {
    const [w] = await sql3<{ derniere_vue: Date | null }[]>`select derniere_vue from public.websites where prospect_id = ${id} and kind = 'demo' and vues > 0 order by derniere_vue desc limit 1`;
    const [rang] = w?.derniere_vue ? await sql3<{ n: number }[]>`select count(distinct prospect_id)::int as n from public.websites
      where kind = 'demo' and vues > 0 and not is_demo and status <> 'archive' and derniere_vue > ${w.derniere_vue}` : [{ n: -1 }];
    const [tot] = await sql3<{ n: number }[]>`select count(*)::int as n from public.websites where kind = 'demo' and vues > 0 and not is_demo and status <> 'archive'`;
    const [p] = await sql3<{ appels: number }[]>`select coalesce(array_length(regexp_split_to_array(coalesce(notes, ''), '\\[Appel '), 1), 1) - 1 as appels from public.prospects where id = ${id}`;
    console.log(`${id} · derniere_vue=${w?.derniere_vue?.toISOString().slice(0, 16)} · maquettes ouvertes plus récemment=${rang.n} sur ${tot.n} · appels notés=${p?.appels}`);
  }
} finally {
  await sql3.end();
}
