// Diagnostic en lecture seule (14/12, demande de Broise : « d'où viennent les rebonds de a.leclerc ? »).
// 1. Santé des 7 derniers jours, boîte par boîte, comptée comme l'agent d'envoi ET comme le tableau de bord.
// 2. Chaque e-mail marqué « bounced » depuis 21 jours : boîte, 1er e-mail ou relance, type de prospect, type d'adresse.
// 3. Les avis de non-remise (mailer-daemon) des boîtes depuis 21 jours : code d'état, définitif ou simple retard.
// Dépôt public : aucune adresse, aucun nom, aucun domaine d'artisan n'est affiché (seulement des catégories).
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import dns from "node:dns/promises";
import { connecter } from "./lib/db.ts";
import { lireBoites } from "./lib/boites-envoi.ts";

const sql = connecter();
const WEBMAILS = /^(gmail\.com|googlemail\.com|orange\.fr|wanadoo\.fr|free\.fr|sfr\.fr|neuf\.fr|hotmail\.(fr|com)|outlook\.(fr|com)|live\.(fr|com)|yahoo\.(fr|com)|laposte\.net|icloud\.com|me\.com|aol\.(fr|com)|bbox\.fr|numericable\.fr|gmx\.(fr|com)|protonmail\.com|proton\.me)$/;
const typeDomaine = (d: string) => (WEBMAILS.test(d) ? d : "domaine propre");
const hote = (u: string | null) => { try { return u ? new URL(u.startsWith("http") ? u : `https://${u}`).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
const anonyme = (t: string) => t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[adresse]").replace(/\b[\w-]+(\.[\w-]+)+\.[a-z]{2,}\b/gi, "[hôte]")
  .replace(/\b[\w-]+\.(fr|com|net|org|eu|io|be|ch)\b/gi, "[hôte]").replace(/\s+/g, " ").slice(0, 160);
async function aMx(d: string) { try { return (await dns.resolveMx(d)).length > 0; } catch { return false; } }

try {
  console.log("## 1. Santé 7 jours par canal");
  const agent = await sql<{ canal: string; envoyes: number; rebonds: number }[]>`
    select coalesce(sender, 'resend') canal, count(*)::int envoyes, count(*) filter (where delivery_status = 'bounced')::int rebonds
    from public.emails where sent_at > now() - interval '7 days'
      and (status in ('envoye', 'repondu') or (status = 'erreur' and sent_at is not null)) group by 1 order by 1`;
  const tableau = await sql<{ canal: string; envoyes: number; rebonds: number }[]>`
    select coalesce(sender, 'resend') canal, count(*)::int envoyes, count(*) filter (where delivery_status = 'bounced')::int rebonds
    from public.emails where sent_at > now() - interval '7 days' group by 1 order by 1`;
  for (const a of agent) {
    const t = tableau.find((x) => x.canal === a.canal);
    console.log(`${a.canal} | agent : ${a.envoyes} envoyés, ${a.rebonds} rebonds (${a.envoyes ? (100 * a.rebonds / a.envoyes).toFixed(1) : 0} %) | tableau : ${t?.envoyes} / ${t?.rebonds}`);
  }
  const parStatut = await sql<{ canal: string; status: string; delivery: string; n: number }[]>`
    select coalesce(sender, 'resend') canal, status, coalesce(delivery_status, '-') delivery, count(*)::int n
    from public.emails where sent_at > now() - interval '7 days' group by 1, 2, 3 order by 1, 2, 3`;
  for (const s of parStatut) console.log(`   ${s.canal} · statut=${s.status} · remise=${s.delivery} · ${s.n}`);

  console.log("\n## 2. E-mails marqués « bounced » depuis 21 jours");
  const rebonds = await sql<{ id: string; sent_at: Date; checked: Date | null; canal: string; relance: boolean; email: string | null; current_website: string | null;
    source: string | null; category: string | null; pstatus: string; autres: number; premier_bounced: boolean | null; email_source: string | null; created_at: Date }[]>`
    select e.id, e.sent_at, e.delivery_checked_at checked, coalesce(e.sender, 'resend') canal, e.relance_de is not null relance,
           lower(coalesce(p.email, (select o.email from public.opposition_list o where o.business_name = p.name and o.reason = 'adresse_invalide' order by o.created_at desc limit 1))) email, p.current_website, p.source, p.category, p.status pstatus, p.email_source, p.created_at,
           (select count(*) from public.emails x where x.prospect_id = e.prospect_id and x.sent_at is not null and x.id <> e.id)::int autres,
           (select o.delivery_status = 'bounced' from public.emails o where o.id = e.relance_de) premier_bounced
    from public.emails e join public.prospects p on p.id = e.prospect_id
    where e.delivery_status = 'bounced' and e.sent_at > now() - interval '21 days' order by e.sent_at`;
  const placeholders = /^(exemple|example|test|votre|your|nom|name|email|e-mail|mail|user|xxx|prenom|contact\.?exemple)\b/;
  for (const r of rebonds) {
    const [local, domaine] = (r.email ?? "?@?").split("@");
    const site = hote(r.current_website);
    if (!r.email) { console.log(`${r.id.slice(0, 8)} | ${r.sent_at.toISOString().slice(0, 16)} | adresse effacée, introuvable`); continue; }
    const flags = [
      typeDomaine(domaine),
      domaine === site || site.endsWith(`.${domaine}`) ? "même domaine que le site" : WEBMAILS.test(domaine) ? "" : "domaine ≠ site",
      (await aMx(domaine)) ? "MX ok" : "SANS MX",
      placeholders.test(local) ? "adresse-modèle ?" : "",
      /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(r.email) ? "" : "syntaxe douteuse",
      /^[\d.]+$/.test(local) || /^(www|http)/.test(local) || /\.(png|jpg|webp|svg)$/.test(domaine) ? "adresse cassée" : "",
    ].filter(Boolean);
    const delai = r.checked ? Math.round((r.checked.getTime() - r.sent_at.getTime()) / 3_600_000) : null;
    console.log(`${r.id.slice(0, 8)} | ${r.sent_at.toISOString().slice(0, 16)} | ${r.canal} | ${r.relance ? `relance (1er e-mail bounced=${r.premier_bounced})` : "1er e-mail"} | ` +
      `source=${(r.source ?? "?").replace(/https?:\S+/g, "[lien]")} | métier=${r.category ?? "?"} | statut=${r.pstatus} | ` +
      `prospect créé ${r.created_at.toISOString().slice(0, 10)} | autres envois=${r.autres} | origine adresse=${r.email_source ? (/^https?:/.test(r.email_source) ? "page du site" : r.email_source.slice(0, 30)) : "?"} | ` +
      `rebond vu ${delai ?? "?"} h après | ${flags.join(", ")}`);
  }
  // Même boîte, mêmes 7 jours : profil des envois réussis, pour comparer.
  const profil = await sql<{ canal: string; webmail: number; propre: number }[]>`
    select coalesce(e.sender, 'resend') canal,
      count(*) filter (where split_part(lower(p.email), '@', 2) ~ ${WEBMAILS.source})::int webmail,
      count(*) filter (where split_part(lower(p.email), '@', 2) !~ ${WEBMAILS.source})::int propre
    from public.emails e join public.prospects p on p.id = e.prospect_id
    where e.sent_at > now() - interval '7 days' group by 1 order by 1`;
  for (const p of profil) console.log(`   envois 7 j ${p.canal} : ${p.webmail} vers webmails, ${p.propre} vers domaines propres`);

  console.log("\n## 3. Avis de non-remise dans les boîtes (21 jours)");
  const depuis = new Date(Date.now() - 21 * 86_400_000);
  for (const b of lireBoites(process.env.BOITES_ENVOI)) {
    const client = new ImapFlow({ host: b.imap, port: 993, secure: true, auth: { user: b.adresse, pass: b.motDePasse }, logger: false });
    try {
      await client.connect();
      const verrou = await client.getMailboxLock("INBOX");
      try {
        const uids = [...new Set([
          ...((await client.search({ since: depuis, from: "mailer-daemon" }, { uid: true })) || []),
          ...((await client.search({ since: depuis, from: "postmaster" }, { uid: true })) || []),
        ])];
        console.log(`### ${b.adresse} : ${uids.length} avis`);
        for (const uid of uids) {
          // Lecture sans marquer « lu » (fetch ne change pas \Seen avec BODY.PEEK, ce que fait imapflow pour source).
          const msg = await client.fetchOne(String(uid), { source: true, internalDate: true }, { uid: true });
          if (!msg || !msg.source) continue;
          const mail = await simpleParser(msg.source);
          const brut = msg.source.toString("utf8");
          const action = brut.match(/^Action:\s*(\S+)/im)?.[1] ?? "?";
          const statut = brut.match(/^Status:\s*([245]\.\d+\.\d+)/im)?.[1] ?? "?";
          const diag = brut.match(/^Diagnostic-Code:\s*(?:smtp;\s*)?(.+(?:\r?\n[ \t].+)*)/im)?.[1] ?? (mail.text ?? "").split("\n").find((l) => /\b[45]\d\d\b|introuvable|not found|n'existe|does not exist|full|pleine/i.test(l)) ?? "";
          const echec = String(mail.headers.get("x-failed-recipients") ?? "").toLowerCase()
            || ((mail.text ?? "").match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []).map((x) => x.toLowerCase()).find((x) => x !== b.adresse && !/mailer-daemon|postmaster|google/.test(x)) || "";
          const [e] = echec ? await sql<{ id: string; delivery_status: string | null; sender: string | null }[]>`
            select e.id, e.delivery_status, e.sender from public.emails e join public.prospects p on p.id = e.prospect_id
            where lower(p.email) = ${echec} and e.sent_at is not null order by e.sent_at desc limit 1` : [];
          const date = (msg.internalDate instanceof Date ? msg.internalDate : new Date(String(msg.internalDate))).toISOString().slice(0, 16);
          console.log(`${date} | « ${anonyme(mail.subject ?? "")} » | action=${action} | statut=${statut} | ${echec ? typeDomaine(echec.split("@")[1]) : "adresse non trouvée"} | ` +
            `e-mail en base=${e ? `${e.id.slice(0, 8)} (${e.delivery_status ?? "-"}, ${e.sender ?? "resend"})` : "aucun"} | ${anonyme(diag)}`);
        }
      } finally {
        verrou.release();
      }
    } catch (err) {
      console.log(`${b.adresse} : erreur ${(err as Error).message}`);
    } finally {
      await client.logout().catch(() => {});
    }
  }
} finally {
  await sql.end();
}
