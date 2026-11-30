// Ouvertures de maquettes avec leur durée (5/11, migration 20261105010000_visites_maquettes.sql) :
// lues pour les quelques maquettes affichées (vue d'ensemble, page Valérie), jamais toute la table.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface VisiteMaquette {
  debut: string; duree_s: number; appareil: string | null;
  /** 19/11 : indices sur le visiteur (comme le site vitrine), absents pour les visites d'avant. */
  systeme?: string | null; navigateur?: string | null; reseau?: string | null; pays?: string | null; ville?: string | null;
}

/** Visites par maquette (les plus récentes d'abord), ou une table vide si la migration n'est pas encore appliquée. */
export async function visitesDe(supabase: SupabaseClient, ids: string[], max = 200): Promise<Map<string, VisiteMaquette[]>> {
  const parSite = new Map<string, VisiteMaquette[]>();
  if (!ids.length) return parSite;
  const lire = (colonnes: string) => supabase.from("maquette_visites").select(colonnes)
    .in("website_id", ids).order("debut", { ascending: false }).limit(max);
  let { data, error } = await lire("website_id, debut, duree_s, appareil, systeme, navigateur, reseau, pays, ville");
  if (error) ({ data, error } = await lire("website_id, debut, duree_s, appareil")); // migration du 19/11 pas encore appliquée
  if (error) return parSite;
  for (const v of (data ?? []) as unknown as (VisiteMaquette & { website_id: string })[]) {
    const { website_id, ...visite } = v;
    parSite.set(website_id, [...(parSite.get(website_id) ?? []), visite]);
  }
  return parSite;
}

// 30/11 (demande de Broise) : le fournisseur de la boîte du prospect (Gmail, Orange…) n'est plus cherché ni affiché
// (il coûtait une requête DNS par prospect à chaque page).

/** Un e-mail parti vers l'artisan (18/11) : sert à dire quel e-mail a amené chaque ouverture de maquette. */
export interface Envoi { sent_at: string; type: string }

/** Type lisible d'un e-mail envoyé : « relance », sinon la version (A, B, C ; « + photo » si l'image était dedans). */
function typeEnvoi(e: { variant: string | null; relance_de: string | null; with_image: boolean | null }): string {
  if (e.relance_de) return "relance";
  return `${e.variant ?? "?"}${e.with_image ? " + photo" : ""}`;
}

export interface DetailOuverture { emailId: string | null; envois: Envoi[] }

/** Premier e-mail envoyé et tous les envois, par prospect (quelques prospects seulement). */
export async function detailsOuvertures(supabase: SupabaseClient, prospects: { id: string; email: string | null }[]):
  Promise<Map<string, DetailOuverture>> {
  const res = new Map<string, DetailOuverture>();
  if (!prospects.length) return res;
  const { data } = await supabase.from("emails").select("id, prospect_id, sent_at, variant, relance_de, with_image").in("prospect_id", prospects.map((p) => p.id))
    .not("sent_at", "is", null).order("sent_at", { ascending: true }).limit(500);
  prospects.forEach((p) => {
    const siens = (data ?? []).filter((x) => x.prospect_id === p.id);
    const e = siens.find((x) => !x.relance_de);
    res.set(p.id, {
      emailId: (e?.id as string | undefined) ?? null,
      envois: siens.map((x) => ({ sent_at: x.sent_at as string, type: typeEnvoi(x as never) })),
    });
  });
  return res;
}

/** Une maquette ouverte telle que l'affichent la vue d'ensemble et la page Valérie. */
export interface Ouverte {
  name: string; city: string | null; vues: number; premiere: string | null; derniere: string; visites: VisiteMaquette[];
  slug?: string | null; emailId?: string | null;
  /** E-mails partis vers l'artisan, du plus ancien au plus récent (18/11). */
  envois?: Envoi[];
}
