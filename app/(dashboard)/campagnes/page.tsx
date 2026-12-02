// Page « Campagnes » : chaque campagne de prospection, ses chiffres et son budget.
// 30/11 (demande de Broise : plus léger) : comptes faits par la base, plus de liste des e-mails préparés.
import type { Metadata } from "next";
import { Badge, DemoTag, EmptyState, PageHeader } from "@/components/ui";
import Link from "@/components/lien";
import { getData } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { campaignStatus, formatDay, formatEur, sum } from "@/lib/format";
import { basculerCampagne } from "@/app/campagnes-actions";

export const metadata: Metadata = { title: "Campagnes" };

export default async function CampaignsPage() {
  const { campaigns, costs } = await getData("campaigns", "costs");
  // Comptes par campagne, faits par la base (justes même avec des milliers de lignes).
  const comptes = new Map<string, { prospects: number; contactes: number; attente: number; relances: number; clients: number }>();
  if (isSupabaseConfigured) {
    const sb = await createClient();
    const n = (r: { count: number | null }) => r.count ?? 0;
    await Promise.all(campaigns.map(async (c) => {
      const [pr, co, at, re, cl] = await Promise.all([
        sb.from("prospects").select("id", { count: "exact", head: true }).eq("campaign_id", c.id),
        sb.from("emails").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).not("sent_at", "is", null).is("relance_de", null),
        sb.from("emails").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "valide").is("relance_de", null),
        sb.from("emails").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "valide").not("relance_de", "is", null),
        sb.from("prospects").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "client"),
      ]);
      comptes.set(c.id, { prospects: n(pr), contactes: n(co), attente: n(at), relances: n(re), clients: n(cl) });
    }));
  }

  return (
    <>
      <PageHeader title="Campagnes" description="Chaque campagne a sa page d'accueil : clique sur son nom ou sur « Ouvrir »." />

      {campaigns.length === 0 && (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState>Aucune campagne. Tu pourras en créer une quand l&apos;orchestrateur sera prêt.</EmptyState>
        </div>
      )}

      <div className="space-y-5">
        {campaigns.map((c) => {
          const k = comptes.get(c.id) ?? { prospects: 0, contactes: 0, attente: 0, relances: 0, clients: 0 };
          const spent = sum(costs.filter((k) => k.campaign_id === c.id).map((k) => k.amount_eur));
          const ratio = c.budget_eur ? Math.min(1, spent / c.budget_eur) : 0;

          const stats = [
            { label: "prospects", value: k.prospects },
            { label: "contactés", value: k.contactes },
            { label: "premiers e-mails prêts", value: k.attente },
            { label: "relances prêtes", value: k.relances },
            { label: "clients", value: k.clients },
          ];

          return (
            <article key={c.id} className="rounded-xl border border-line bg-surface">
              <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-semibold">
                    <Link href={`/campagnes/${c.id}`} className="hover:text-shop hover:underline">{c.name}</Link><DemoTag show={c.is_demo} />
                  </h2>
                  {c.description && <p className="mt-0.5 text-muted">{c.description}</p>}
                  <p className="mt-1 text-sm text-muted">
                    {[c.target_category, c.target_city].filter(Boolean).join(" à ")}
                    {c.started_at && <> · depuis le {formatDay(c.started_at)}</>}
                    {c.ended_at && <> · jusqu&apos;au {formatDay(c.ended_at)}</>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={campaignStatus[c.status].tone}>{campaignStatus[c.status].label}</Badge>
                  {/* 2/12 : reprendre / mettre en pause (Bilans de compétences créée en pause) */}
                  {(c.status === "en_pause" || c.status === "en_cours") && !c.is_demo && (
                    <form action={basculerCampagne}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="vers" value={c.status === "en_pause" ? "en_cours" : "en_pause"} />
                      <button className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:bg-paper">
                        {c.status === "en_pause" ? "Reprendre" : "Mettre en pause"}
                      </button>
                    </form>
                  )}
                  {/* 26/11 (demande de Broise) : la page d'accueil de la campagne */}
                  <Link href={`/campagnes/${c.id}`} className="rounded-lg bg-shop px-3 py-1.5 text-sm font-medium text-white hover:opacity-90">Ouvrir</Link>
                </div>
              </div>

              <div className="grid gap-5 px-4 py-4 sm:px-5 md:grid-cols-[1fr_16rem]">
                <dl className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {stats.map((s) => (
                    <div key={s.label}>
                      <dd className="tabular font-display text-2xl font-semibold">{s.value}</dd>
                      <dt className="text-xs text-muted sm:text-sm">{s.label}</dt>
                    </div>
                  ))}
                </dl>
                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">Budget utilisé</span>
                    <span className="tabular">{formatEur(spent)}{c.budget_eur !== null && <> / {formatEur(c.budget_eur)}</>}</span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-paper" role="img"
                    aria-label={`${Math.round(ratio * 100)} % du budget utilisé`}>
                    <div className={`h-full rounded-full ${ratio > 0.9 ? "bg-[var(--t-danger-fg)]" : "bg-shop"}`}
                      style={{ width: `${ratio * 100}%` }} />
                  </div>
                </div>
              </div>

            </article>
          );
        })}
      </div>
    </>
  );
}
