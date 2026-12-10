// Fiche d'un prospect (10/12, demande de Broise) : ouverte par le lien « fiche prospect » de la boîte mail et par le nom
// dans la liste des prospects. En haut, les liens utiles tout de suite : son site actuel (pour voir à quoi il ressemble),
// sa maquette Devanture, le script d'appel s'il l'a ouverte ; puis ses coordonnées et les e-mails qu'on lui a envoyés.
import type { Metadata } from "next";
import Lien from "@/components/lien";
import { Badge, DemoTag, PageHeader, Panel } from "@/components/ui";
import { getData } from "@/lib/data";
import { emailStatus, formatDate, prospectStatus, websiteQuality } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Email, Prospect } from "@/lib/types";

export const metadata: Metadata = { title: "Fiche prospect" };

type Maquette = { id: string; slug: string | null; vues: number | null; derniere_vue: string | null };
type Envoi = Pick<Email, "id" | "subject" | "status" | "sent_at" | "created_at" | "relance_de">;

/** Adresse du site affichée sans « https:// » ni « www. ». */
function siteCourt(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
}

function Ligne({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:px-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

export default async function FicheProspect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let p: Prospect | undefined;
  let maquette: Maquette | undefined;
  let envois: Envoi[] = [];
  let campagne: string | null = null;
  let probleme: string | null = null;

  if (isSupabaseConfigured) {
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      try {
        const supabase = await createClient();
        const [pr, ws, em] = await Promise.all([
          supabase.from("prospects").select("*").eq("id", id).maybeSingle(),
          supabase.from("websites").select("id, slug, vues, derniere_vue").eq("prospect_id", id)
            .order("created_at", { ascending: false }).limit(1),
          supabase.from("emails").select("id, subject, status, sent_at, created_at, relance_de").eq("prospect_id", id)
            .order("created_at", { ascending: true }).limit(20),
        ]);
        if (pr.error) throw pr.error;
        p = (pr.data as Prospect | null) ?? undefined;
        maquette = ((ws.data ?? []) as Maquette[])[0];
        envois = (em.data ?? []) as Envoi[];
        if (p?.campaign_id) {
          const { data } = await supabase.from("campaigns").select("name").eq("id", p.campaign_id).maybeSingle();
          campagne = (data?.name as string | undefined) ?? null;
        }
      } catch (e) {
        probleme = e instanceof Error ? e.message : String(e);
      }
    }
  } else {
    // Mode démo : données fictives.
    const demo = await getData("prospects", "websites", "emails", "campaigns");
    p = demo.prospects.find((x) => x.id === id);
    const w = demo.websites.find((x) => x.prospect_id === id);
    maquette = w ? { id: w.id, slug: w.slug ?? null, vues: null, derniere_vue: null } : undefined;
    envois = demo.emails.filter((e) => e.prospect_id === id);
    campagne = demo.campaigns.find((c) => c.id === p?.campaign_id)?.name ?? null;
  }

  if (!p) {
    return (
      <div className="space-y-4">
        <PageHeader title="Fiche prospect" />
        <p>{probleme ? `Lecture impossible : ${probleme}` : "Prospect introuvable."}</p>
        <Lien href="/prospects" className="text-shop hover:underline">← Tous les prospects</Lien>
      </div>
    );
  }

  const qualite = p.website_quality ? websiteQuality[p.website_quality] : p.has_website ? "Site existant" : "Aucun site";
  const ouverte = (maquette?.vues ?? 0) > 0;
  const bouton = "rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:bg-shop-soft";

  return (
    <div className="space-y-6">
      <Lien href="/prospects" className="text-sm text-shop hover:underline">← Tous les prospects</Lien>
      <PageHeader title={p.name} description={[p.category, p.city].filter(Boolean).join(" · ") || undefined} />

      <Panel>
        <div className="space-y-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={prospectStatus[p.status].tone}>{prospectStatus[p.status].label}</Badge>
            <DemoTag show={p.is_demo} />
            {ouverte && <Badge tone="warning">a ouvert sa maquette</Badge>}
          </div>
          <div className="flex flex-wrap gap-2">
            {p.current_website ? (
              <a href={p.current_website} target="_blank" rel="noopener noreferrer"
                className="rounded-lg bg-shop px-4 py-2 text-sm font-semibold text-white hover:opacity-90 dark:text-[var(--paper)]">
                Voir son site actuel ↗
              </a>
            ) : (
              <span className="rounded-lg border border-line px-3 py-2 text-sm text-muted">Pas de site actuel connu</span>
            )}
            {maquette?.slug && (
              <a href={`/m/${maquette.slug}?apercu=1`} target="_blank" rel="noopener" className={bouton}>Sa maquette Devanture ↗</a>
            )}
            {ouverte && <Lien href={`/appeler/${p.id}`} className={bouton}>Script d&apos;appel</Lien>}
          </div>
          {p.current_website && (
            <p className="text-sm text-muted">
              {siteCourt(p.current_website)} · {qualite}
            </p>
          )}
        </div>
      </Panel>

      <Panel title="Fiche">
        <dl className="divide-y divide-line">
          <Ligne label="Site actuel">
            {p.current_website
              ? <a href={p.current_website} target="_blank" rel="noopener noreferrer" className="text-shop hover:underline">{siteCourt(p.current_website)}</a>
              : <span className="text-muted">aucun</span>}
            {" "}<span className="text-muted">({qualite})</span>
          </Ligne>
          <Ligne label="E-mail">
            {p.email ? <>{p.email}{p.email_source && <span className="text-muted"> · trouvé sur {p.email_source}</span>}</> : <span className="text-muted">pas d&apos;e-mail</span>}
          </Ligne>
          <Ligne label="Téléphone">{p.phone ?? <span className="text-muted">—</span>}</Ligne>
          <Ligne label="Adresse">
            {[p.address, [p.postal_code, p.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || <span className="text-muted">—</span>}
          </Ligne>
          {p.score_reason && <Ligne label="Pourquoi Loïc l'a gardé">{p.score_reason}</Ligne>}
          {campagne && <Ligne label="Campagne">{campagne}</Ligne>}
          {maquette && (
            <Ligne label="Maquette">
              {ouverte ? <>ouverte {maquette.vues} fois, la dernière le {formatDate(maquette.derniere_vue)}</> : "pas encore ouverte"}
            </Ligne>
          )}
          {p.notes && <Ligne label="Notes"><span className="whitespace-pre-line">{p.notes}</span></Ligne>}
          <Ligne label="Repéré le">{formatDate(p.created_at)}{p.source && <span className="text-muted"> · {p.source}</span>}</Ligne>
        </dl>
      </Panel>

      {envois.length > 0 && (
        <Panel title="E-mails envoyés">
          <ul className="divide-y divide-line">
            {envois.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                <Lien href={`/boite?dossier=envoyes&m=e-${e.id}`} className="min-w-0 text-sm font-medium hover:underline">
                  {e.relance_de ? "Relance : " : ""}{e.subject}
                </Lien>
                <span className="flex items-center gap-2 text-xs text-muted">
                  {formatDate(e.sent_at ?? e.created_at)}
                  <Badge tone={emailStatus[e.status].tone}>{emailStatus[e.status].label}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
