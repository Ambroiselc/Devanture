// Diagnostic de l'entonnoir (16/12, demande de Broise : « aucun client, qu'est-ce qu'on pourrait modifier ? »).
// Lecture seule, chiffres agrégés uniquement (dépôt public : aucun nom, aucun texte de prospect affiché).
import { connecter } from "./lib/db.ts";
const sql = connecter();
const dire = (l: string) => console.log(l);
try {
  const camp = await sql<{ id: string; nom: string }[]>`select id, name as nom from public.campaigns order by created_at`;
  dire("## Campagnes : " + camp.map((c, i) => `#${i} ${c.id.slice(0, 8)}`).join(", "));
  const cible = (await sql<{ id: string }[]>`select id from public.campaigns where name = 'Photographes et coachs' limit 1`)[0]?.id;
  for (const [titre, filtre] of [["TOUT", sql`true`], ["PHOTOGRAPHES ET COACHS", sql`p.campaign_id = ${cible ?? null}::uuid`], ["AUTRES (artisans)", sql`p.campaign_id is distinct from ${cible ?? null}::uuid`]] as const) {
    const [r] = await sql<Record<string, number>[]>`
      with p as (select * from public.prospects p where p.is_demo = false and ${filtre}),
      e1 as (select distinct e.prospect_id from public.emails e join p on p.id = e.prospect_id where e.is_demo = false and e.relance_de is null and e.sent_at is not null),
      rel as (select distinct e.prospect_id from public.emails e join p on p.id = e.prospect_id where e.is_demo = false and e.relance_de is not null and e.sent_at is not null),
      vues as (select distinct w.prospect_id from public.websites w join p on p.id = w.prospect_id join e1 on e1.prospect_id = p.id where w.kind = 'demo' and w.vues > 0),
      vues2 as (select distinct w.prospect_id from public.websites w join p on p.id = w.prospect_id join e1 on e1.prospect_id = p.id where w.kind = 'demo' and w.vues > 1),
      longues as (select distinct w.prospect_id from public.websites w join public.maquette_visites v on v.website_id = w.id join p on p.id = w.prospect_id where w.kind='demo' and v.duree_s >= 30),
      inter as (select distinct i.prospect_id from public.maquette_interets i join p on p.id = i.prospect_id),
      rep as (select m.prospect_id, m.category from public.mailbox_messages m join p on p.id = m.prospect_id where m.direction = 'entrant' and coalesce(m.category,'') not in ('chauffe','automatique','spam'))
      select (select count(*) from p)::int fiches,
        (select count(*) from e1)::int contactes,
        (select count(*) from rel)::int relances,
        (select count(*) from vues)::int maquette_ouverte,
        (select count(*) from vues2)::int ouverte_2_fois_plus,
        (select count(*) from longues)::int visite_30s_plus,
        (select count(*) from inter)::int bouton_interesse,
        (select count(distinct prospect_id) from rep)::int ont_repondu,
        (select count(distinct prospect_id) from rep where category in ('interesse','rendez_vous'))::int rep_interesse,
        (select count(distinct prospect_id) from rep where category = 'question')::int rep_question,
        (select count(distinct prospect_id) from rep where category = 'pas_interesse')::int rep_pas_interesse,
        (select count(distinct prospect_id) from rep where category = 'stop')::int rep_stop,
        (select count(*) from p where status = 'interesse')::int statut_interesse,
        (select count(*) from p where status = 'refuse')::int statut_refuse,
        (select count(*) from p where status = 'client')::int statut_client,
        (select count(*) from p where has_website)::int ont_un_site,
        (select count(*) from p join e1 on e1.prospect_id = p.id where p.has_website)::int contactes_avec_site`;
    dire(`## ${titre}`);
    dire(Object.entries(r).map(([k, v]) => `${k}=${v}`).join(" | "));
  }
  dire("## Par catégorie de métier (contactés | ouverts | réponses | intéressés | pas intéressés+stop)");
  const cats = await sql<{ metier: string; c: number; o: number; r: number; i: number; n: number }[]>`
    with e1 as (select distinct e.prospect_id from public.emails e where e.is_demo = false and e.relance_de is null and e.sent_at is not null)
    select lower(coalesce(p.category,'?')) metier, count(*)::int c,
      count(*) filter (where exists (select 1 from public.websites w where w.prospect_id = p.id and w.kind='demo' and w.vues>0))::int o,
      count(*) filter (where exists (select 1 from public.mailbox_messages m where m.prospect_id = p.id and m.direction='entrant' and coalesce(m.category,'') not in ('chauffe','automatique','spam')))::int r,
      count(*) filter (where exists (select 1 from public.mailbox_messages m where m.prospect_id = p.id and m.direction='entrant' and m.category in ('interesse','rendez_vous')) or exists (select 1 from public.maquette_interets i where i.prospect_id = p.id))::int i,
      count(*) filter (where exists (select 1 from public.mailbox_messages m where m.prospect_id = p.id and m.direction='entrant' and m.category in ('pas_interesse','stop')))::int n
    from public.prospects p join e1 on e1.prospect_id = p.id where p.is_demo = false
    group by 1 having count(*) >= 5 order by 2 desc limit 25`;
  for (const c of cats) dire(`${c.metier} | ${c.c} | ${c.o} | ${c.r} | ${c.i} | ${c.n}`);
  dire("## Par semaine d'envoi (1ers e-mails | ouverts | réponses)");
  const sem = await sql<{ s: string; c: number; o: number; r: number }[]>`
    select to_char(date_trunc('week', e.sent_at at time zone 'Europe/Paris'), 'DD/MM') s, count(*)::int c,
      count(*) filter (where exists (select 1 from public.websites w where w.prospect_id = e.prospect_id and w.kind='demo' and w.vues>0))::int o,
      count(*) filter (where exists (select 1 from public.mailbox_messages m where m.prospect_id = e.prospect_id and m.direction='entrant' and coalesce(m.category,'') not in ('chauffe','automatique','spam')))::int r
    from public.emails e where e.is_demo = false and e.relance_de is null and e.sent_at is not null group by 1, date_trunc('week', e.sent_at at time zone 'Europe/Paris') order by date_trunc('week', e.sent_at at time zone 'Europe/Paris')`;
  for (const s of sem) dire(`${s.s} | ${s.c} | ${s.o} | ${s.r}`);
  dire("## Par version d'e-mail (variant | envoyés | ouverts | réponses)");
  const v = await sql<{ v: string; c: number; o: number; r: number }[]>`
    select coalesce(e.variant,'?') v, count(*)::int c,
      count(*) filter (where exists (select 1 from public.websites w where w.prospect_id = e.prospect_id and w.kind='demo' and w.vues>0))::int o,
      count(*) filter (where exists (select 1 from public.mailbox_messages m where m.prospect_id = e.prospect_id and m.direction='entrant' and coalesce(m.category,'') not in ('chauffe','automatique','spam')))::int r
    from public.emails e where e.is_demo = false and e.relance_de is null and e.sent_at is not null group by 1 order by 2 desc`;
  for (const x of v) dire(`${x.v} | ${x.c} | ${x.o} | ${x.r}`);
  dire("## Délivrabilité (delivery_status des 1ers e-mails, 30 derniers jours)");
  const d = await sql<{ s: string; n: number }[]>`select coalesce(delivery_status,'?') s, count(*)::int n from public.emails where is_demo=false and relance_de is null and sent_at > now() - interval '30 days' group by 1 order by 2 desc`;
  dire(d.map((x) => `${x.s}=${x.n}`).join(" | "));
  dire("## Durée des visites de maquettes (vraies visites)");
  const [dv] = await sql<Record<string, number>[]>`select count(*)::int visites, count(*) filter (where duree_s < 10)::int moins_10s, count(*) filter (where duree_s between 10 and 59)::int de_10_a_59s, count(*) filter (where duree_s >= 60)::int plus_1min, count(*) filter (where appareil='telephone')::int telephone, round(avg(duree_s))::int moyenne_s from public.maquette_visites`;
  dire(Object.entries(dv).map(([k, x]) => `${k}=${x}`).join(" | "));
  dire("## Motifs dans les réponses entrantes (mots-clés, nombre de prospects distincts)");
  const motifs: [string, string][] = [["prix/cher/budget", "(cher|prix|tarif|budget|co[uû]t|moyens)"], ["déjà un site", "(d[ée]j[aà] un site|j.ai (d[ée]j[aà] )?un site|mon site actuel|site existant)"], ["wix/squarespace/etc", "(wix|squarespace|wordpress|jimdo|ionos|shopify|pixieset|format\\.com|zenfolio|smugmug)"], ["instagram/réseaux suffisent", "(instagram|facebook|r[ée]seaux)"], ["pas besoin/pas intéressé", "(pas besoin|pas int[ée]ress|non merci|aucun int[ée]r)"], ["je fais moi-même", "(moi-m[eê]me|je le fais|je m.en occupe)"], ["arnaque/spam/IA", "(arnaque|spam|ia\\b|intelligence artificielle|robot|automatis)"], ["retraite/arrêt activité", "(retraite|arr[eê]t|cess)"], ["7 €/mois ou similaire", "([0-9]+ ?(€|euros?) ?(par|/) ?mois)"]];
  for (const [nom, re] of motifs) {
    const [n] = await sql<{ n: number }[]>`select count(distinct prospect_id)::int n from public.mailbox_messages where direction='entrant' and prospect_id is not null and coalesce(category,'') not in ('chauffe','automatique','spam') and body_text ~* ${re}`;
    dire(`${nom} : ${n.n}`);
  }
  dire("## Catégories de toutes les réponses entrantes rattachées à un prospect");
  const rc = await sql<{ c: string; n: number }[]>`select coalesce(category,'?') c, count(distinct prospect_id)::int n from public.mailbox_messages where direction='entrant' and prospect_id is not null group by 1 order by 2 desc`;
  dire(rc.map((x) => `${x.c}=${x.n}`).join(" | "));
  dire("## Sites existants des prospects contactés (hébergeur deviné par l'adresse)");
  const h = await sql<{ h: string; n: number }[]>`
    with e1 as (select distinct prospect_id from public.emails where is_demo=false and relance_de is null and sent_at is not null)
    select case when current_website is null then 'aucun' when current_website ~* 'wix' then 'wix' when current_website ~* 'pixieset' then 'pixieset' when current_website ~* 'squarespace' then 'squarespace'
      when current_website ~* 'wordpress|wp\\.' then 'wordpress.com' when current_website ~* 'jimdo' then 'jimdo' when current_website ~* 'facebook|instagram' then 'réseau social' when current_website ~* 'site-solocal|pagesjaunes|solocal' then 'solocal' when current_website ~* 'business\\.site|g\\.page' then 'google' else 'domaine propre' end h, count(*)::int n
    from public.prospects p join e1 on e1.prospect_id = p.id where p.is_demo=false group by 1 order by 2 desc`;
  dire(h.map((x) => `${x.h}=${x.n}`).join(" | "));
  dire("## Visites du site vitrine (30 jours)");
  const [sv] = await sql<{ n: number }[]>`select coalesce(sum(visites),0)::int n from public.site_visites where jour > now() - interval '30 days'`;
  dire(`visites=${sv.n}`);
  const [cl] = await sql<{ n: number }[]>`select count(*)::int n from public.clients`;
  dire(`clients=${cl.n}`);
} finally { await sql.end(); }
