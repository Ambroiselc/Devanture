// Relance (30/10) : UN seul rappel court, 6 jours après le premier e-mail (7 pour les photographes et coachs, 30/11), si l'artisan n'a ni répondu ni dit STOP.
// Préparée par l'agent d'envoi (agents/envoi.ts) au début de chaque vague, « à valider » sur la page Valérie
// comme tout e-mail ; envoyée en priorité, depuis la même boîte, dans le même fil (« Re: » + en-têtes de réponse).
// Texte fixe, sans IA : court, poli, avec une sortie facile (« non merci »).
import type { Sql } from "./db.ts";
import { assemblerEmail, avecLignePrix, LIEN_DEMO } from "./redaction-email.ts";
import { estIndependant, METIERS_INDEPENDANTS } from "./cible.ts";
import { LIGNE_PRIX_INDEPENDANT } from "./paiement.ts";

export const JOURS_AVANT_RELANCE = 6;
/**
 * Photographes et coachs (2/12, demande de Broise, après 50 premiers e-mails le vendredi 27/11 et 25 relances au plus
 * par jour) : relance possible du 6e au 8e jour après le premier e-mail (jours calendaires, heure de Paris), les plus
 * anciens d'abord (premier arrivé, premier relancé). Passé le 8e jour sans place, plus de relance (statut « annule »).
 */
export const JOURS_AVANT_RELANCE_INDEPENDANTS = 6;
export const JOURS_FIN_RELANCE_INDEPENDANTS = 8;
/** Au-delà, trop tard pour relancer : l'artisan a oublié le premier e-mail. */
export const JOURS_MAX_RELANCE = 30;

export function objetRelance(objet: string): string {
  return /^re\s*:/i.test(objet.trim()) ? objet.trim() : `Re: ${objet.trim()}`;
}

export function texteRelance(entreprise: string, independant = false): string {
  const texte = [
    "Bonjour,",
    "",
    `Je me permets de revenir vers vous au sujet de la maquette de site que j'ai préparée pour ${entreprise}.`,
    "",
    "Elle est toujours en ligne, ici :",
    "",
    LIEN_DEMO,
    "",
    "Si ce n'est pas le moment, aucun souci : répondez simplement « non merci » et je ne vous écrirai plus.",
  ].join("\n");
  // 16/12 (test A/B de Broise) : le prix est redit sous le lien seulement si le premier e-mail l'avait.
  return independant ? avecLignePrix(texte) : texte;
}

/**
 * Relance des artisans dont le premier e-mail est parti par Resend (26-28/10), depuis une autre adresse (2/11) :
 * e-mail NEUF (pas de « Re: », pas dans le fil) qui explique le changement d'adresse.
 */
export function texteRelanceNouvelleAdresse(entreprise: string): string {
  return [
    "Bonjour,",
    "",
    `Je vous avais écrit la semaine dernière depuis une autre adresse, au sujet de la maquette de site que j'ai préparée pour ${entreprise}.`,
    "",
    "Mon message s'est peut-être perdu, donc je vous la renvoie ici :",
    "",
    LIEN_DEMO,
    "",
    "Si ce n'est pas le moment, aucun souci : répondez simplement « non merci » et je ne vous écrirai plus.",
  ].join("\n");
}

/** Objet sans « Re: » (e-mail neuf). */
export function objetSansRe(objet: string): string {
  return objet.trim().replace(/^(re\s*:\s*)+/i, "");
}

interface ARelancer {
  sender: string | null;
  id: string;
  prospect_id: string;
  campaign_id: string | null;
  website_id: string | null;
  subject: string;
  name: string;
  email: string;
  email_source: string | null;
  category: string | null;
  /** 16/12 (test A/B) : le premier e-mail portait la ligne de prix. */
  avec_prix: boolean;
}

/**
 * Prépare les relances dues (statut « a_valider »). Renvoie leur nombre.
 * Conditions : premier e-mail envoyé il y a 6 à 30 jours, toujours « envoyé » (pas de réponse, pas de rebond),
 * prospect toujours « contacté », adresse pas en opposition, aucun message reçu de lui depuis (sauf réponse
 * automatique : un « absent du bureau » ne compte pas), et pas déjà de relance.
 */
export async function preparerRelances(sql: Sql, signature: string, simulation: boolean): Promise<number> {
  // 2/11 : un premier e-mail parti par Resend (26-28/10) est relancé depuis une boîte par un e-mail NEUF (sans « Re: »,
  // texte qui explique le changement d'adresse). On retire les anciennes relances « Re: » préparées pour eux et pas parties.
  await sql`delete from public.emails r using public.emails o
            where r.relance_de = o.id and coalesce(o.sender, 'resend') = 'resend'
              and r.status in ('brouillon', 'a_valider', 'valide') and r.sent_at is null
              and r.subject ~* '^re\\s*:'`;
  // 2/12 : une relance de photographe / coach préparée mais pas partie avant la fin de son 8e jour n'est plus envoyée.
  await sql`update public.emails r set status = 'annule', updated_at = now()
            from public.emails o, public.prospects p
            where r.relance_de = o.id and p.id = r.prospect_id and p.category = any(${[...METIERS_INDEPENDANTS]})
              and r.sent_at is null and r.status in ('brouillon', 'a_valider', 'valide')
              and o.sent_at < ((date_trunc('day', now() at time zone 'Europe/Paris') - make_interval(days => ${JOURS_FIN_RELANCE_INDEPENDANTS})) at time zone 'Europe/Paris')`;
  const dues = await sql<ARelancer[]>`
    select e.id, e.prospect_id, e.campaign_id, e.website_id, e.subject, e.sender, p.name, p.email, p.email_source, p.category,
           position(${LIGNE_PRIX_INDEPENDANT} in e.body) > 0 as avec_prix
    from public.emails e
    join public.prospects p on p.id = e.prospect_id
    where e.relance_de is null and e.status = 'envoye' and e.sent_at is not null
      -- 10/11 : par JOUR (heure de Paris) et non à l'heure près : un 1er e-mail du mardi 14 h est relancé dès la 1re vague
      -- du lundi suivant (avant, la vague de 9 h 30 ne trouvait rien : il manquait quelques heures pour faire 6 × 24 h).
      and e.sent_at < ((date_trunc('day', now() at time zone 'Europe/Paris') - make_interval(days => case when p.category = any(${[...METIERS_INDEPENDANTS]}) then ${JOURS_AVANT_RELANCE_INDEPENDANTS - 1}::int else ${JOURS_AVANT_RELANCE - 1}::int end)) at time zone 'Europe/Paris')
      and e.sent_at > now() - make_interval(days => ${JOURS_MAX_RELANCE})
      -- 2/12 : photographes et coachs, seulement jusqu'au 8e jour (premier e-mail envoyé il y a 6, 7 ou 8 jours).
      and (not (coalesce(p.category, '') = any(${[...METIERS_INDEPENDANTS]}))
           or e.sent_at >= ((date_trunc('day', now() at time zone 'Europe/Paris') - make_interval(days => ${JOURS_FIN_RELANCE_INDEPENDANTS})) at time zone 'Europe/Paris'))
      and coalesce(e.delivery_status, 'sent') not in ('bounced', 'complained', 'adresse_invalide')
      and p.status = 'contacte' and p.email is not null and e.is_demo = ${simulation}
      -- 2/12 : pas de relance dans une campagne en pause.
      and not exists (select 1 from public.campaigns ca where ca.id = p.campaign_id and ca.status = 'en_pause')
      and not public.is_opposed(p.email)
      and not exists (select 1 from public.emails r where r.relance_de = e.id)
      and not exists (select 1 from public.mailbox_messages m
                      where m.prospect_id = p.id and m.direction = 'entrant' and m.created_at > e.sent_at
                        and coalesce(m.category, '') not in ('automatique', 'spam', 'chauffe'))
      -- 13/11 : pas de relance automatique à un artisan qui a cliqué « Ce site m'intéresse » (Broise le recontacte).
      and not exists (select 1 from public.maquette_interets i where i.prospect_id = p.id)
    order by e.sent_at limit 200`;
  let n = 0;
  for (const e of dues) {
    const parResend = !e.sender || e.sender === "resend";
    const corps = assemblerEmail(parResend ? texteRelanceNouvelleAdresse(e.name) : texteRelance(e.name, estIndependant(e.category) && e.avec_prix), signature, e.email, e.email_source);
    const r = await sql`
      insert into public.emails (prospect_id, campaign_id, website_id, subject, body, status, relance_de, with_image, is_demo)
      values (${e.prospect_id}, ${e.campaign_id}, ${e.website_id}, ${parResend ? objetSansRe(e.subject) : objetRelance(e.subject)}, ${corps}, 'a_valider',
              ${e.id}, false, ${simulation})
      on conflict do nothing`;
    n += r.count;
  }
  return n;
}
