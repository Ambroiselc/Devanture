// Page « Prospects » : les commerces repérés et leur avancement.
// 30/11 (demande de Broise : tableau de bord plus léger) : une campagne à la fois (la campagne en cours par défaut),
// 100 prospects au plus (les plus récemment modifiés), comptes par statut faits par la base.
import type { Metadata } from "next";
import Lien from "@/components/lien";
import { Badge, DemoTag, EmptyState, FilterTabs, PageHeader, Panel } from "@/components/ui";
import { getCampagneEnCours, getData, getProspectsCampagne } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { formatDate, prospectStatus, websiteQuality } from "@/lib/format";
import type { Prospect, ProspectStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Prospects" };

/** Site actuel : qualité estimée par l'agent, sinon simple oui/non. */
function SiteActuel({ p }: { p: Prospect }) {
  const label = p.website_quality ? websiteQuality[p.website_quality] : p.has_website ? "Oui" : "Aucun";
  const muted = !p.has_website && p.website_quality !== "reseau_social";
  return p.current_website ? (
    <a href={p.current_website} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2 hover:decoration-shop">
      {label}
    </a>
  ) : (
    <span className={muted ? "text-muted" : undefined}>{label}</span>
  );
}

function Contact({ p }: { p: Prospect }) {
  if (!p.email) return <span className="text-muted">Pas d&apos;e-mail</span>;
  return (
    <span className="break-all" title={p.email_source ? `Trouvé sur ${p.email_source}` : undefined}>{p.email}</span>
  );
}

export default async function ProspectsPage({ searchParams }: {
  searchParams: Promise<{ statut?: string; campagne?: string }>;
}) {
  const { statut, campagne: campagneParam } = await searchParams;
  const current = statut && statut in prospectStatus ? (statut as ProspectStatus) : undefined;

  // Campagnes (onglets du haut) et campagne choisie : celle de l'adresse, sinon la campagne en cours.
  let campagnes: { id: string; name: string }[] = [];
  if (isSupabaseConfigured) {
    const { data } = await (await createClient()).from("campaigns").select("id, name").order("started_at", { ascending: false, nullsFirst: false });
    campagnes = (data ?? []) as { id: string; name: string }[];
  }
  const enCours = await getCampagneEnCours();
  const campagne = campagneParam === "toutes" ? null
    : campagnes.find((c) => c.id === campagneParam)?.id ?? enCours?.id ?? null;
  const vue = await getProspectsCampagne(campagne, current);

  // Mode démo : données fictives.
  const demo = vue ? null : await getData("prospects", "campaigns", "websites");
  const list = vue?.liste ?? (demo?.prospects ?? []).filter((p) => !current || p.status === current);
  const parStatut = vue?.parStatut ?? Object.fromEntries((Object.keys(prospectStatus) as ProspectStatus[]).map((st) => [st, (demo?.prospects ?? []).filter((p) => p.status === st).length]));
  const total = vue?.total ?? demo?.prospects.length ?? 0;
  const campaignName = new Map([...campagnes, ...(demo?.campaigns ?? [])].map((c) => [c.id, c.name]));
  const aMaquette = (id: string) => vue ? vue.maquettes.has(id) : (demo?.websites ?? []).some((w) => w.prospect_id === id);

  const base = `/prospects?campagne=${campagne ?? "toutes"}`;
  const tabs = [
    { value: undefined, label: "Tous", count: total },
    ...(Object.keys(prospectStatus) as ProspectStatus[]).map((s) => ({
      value: s, label: prospectStatus[s].label, count: parStatut[s] ?? 0,
    })).filter((t) => t.count > 0 || t.value === current),
  ];

  return (
    <>
      <PageHeader title="Prospects" description="Les commerces repérés par Loïc, une campagne à la fois : les 100 derniers modifiés pour le filtre choisi." />
      {campagnes.length > 0 && (
        <nav aria-label="Campagnes" className="mb-3 flex flex-wrap gap-2 text-sm">
          {[...campagnes, { id: "toutes", name: "Toutes les campagnes" }].map((c) => {
            const actif = (c.id === "toutes" && campagne === null) || c.id === campagne;
            return (
              <a key={c.id} href={`/prospects?campagne=${c.id}`}
                className={`rounded-lg border px-3 py-1.5 ${actif ? "border-shop bg-shop-soft font-medium" : "border-line bg-surface hover:border-shop"}`}>
                {c.name}{c.id === enCours?.id ? " · en cours" : ""}
              </a>
            );
          })}
        </nav>
      )}
      <FilterTabs basePath={base} param="statut" current={current} options={tabs} />

      <Panel>
        {list.length === 0 ? (
          <EmptyState>Aucun prospect avec ce statut.</EmptyState>
        ) : (
          <>
            {/* Tableau : écrans moyens et grands */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Commerce</th>
                    <th className="px-3 py-3 font-medium">Ville</th>
                    <th className="px-3 py-3 font-medium">Site actuel</th>
                    <th className="px-3 py-3 font-medium">E-mail</th>
                    <th className="px-3 py-3 font-medium">Statut</th>
                    <th className="px-5 py-3 font-medium">Modifié le</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.map((p) => (
                    <tr key={p.id} className="align-top">
                      <td className="px-5 py-3">
                        <p className="font-medium"><Lien href={`/prospects/${p.id}`} className="hover:underline">{p.name}</Lien><DemoTag show={p.is_demo} /></p>
                        <p className="text-muted">
                          {p.category ?? "Catégorie inconnue"}
                          {!campagne && p.campaign_id && <> · {campaignName.get(p.campaign_id)}</>}
                        </p>
                        {p.score_reason && <p className="mt-1 text-muted">{p.score_reason}</p>}
                      </td>
                      <td className="px-3 py-3">{p.city ?? "—"}</td>
                      <td className="px-3 py-3">
                        <SiteActuel p={p} />
                        {aMaquette(p.id) && <p className="text-xs text-muted">maquette Devanture</p>}
                      </td>
                      <td className="max-w-56 px-3 py-3"><Contact p={p} /></td>
                      <td className="px-3 py-3">
                        <Badge tone={prospectStatus[p.status].tone}>{prospectStatus[p.status].label}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate((p as Prospect & { updated_at?: string }).updated_at ?? p.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Fiches : téléphone */}
            <ul className="divide-y divide-line md:hidden">
              {list.map((p) => (
                <li key={p.id} className="space-y-2 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium"><Lien href={`/prospects/${p.id}`} className="hover:underline">{p.name}</Lien><DemoTag show={p.is_demo} /></p>
                      <p className="text-sm text-muted">{p.category} · {p.city}</p>
                    </div>
                    <Badge tone={prospectStatus[p.status].tone}>{prospectStatus[p.status].label}</Badge>
                  </div>
                  <p className="text-sm"><Contact p={p} /></p>
                  {p.score_reason && <p className="text-sm text-muted">{p.score_reason}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}
