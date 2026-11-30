// Page d'accueil d'UNE campagne (26/11, demande de Broise) : comme la vue d'ensemble, mais seulement pour les prospects
// de cette campagne. On y arrive depuis la page « Campagnes ».
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/lien";
import { Badge, PageHeader } from "@/components/ui";
import { VueCampagne } from "@/components/vue-campagne";
import { getVueCampagne } from "@/lib/data";
import { campaignStatus, formatDay } from "@/lib/format";
import type { CampaignStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Campagne" };

export default async function CampagnePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getVueCampagne(id);
  if (!v) notFound();
  const c = v.campagne;
  const statut = campaignStatus[c.status as CampaignStatus] ?? { label: c.status, tone: "neutral" as const };
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/campagnes" className="text-shop hover:underline">← Toutes les campagnes</Link></p>
      <PageHeader title={c.name} description={c.description ?? "Où en est cette campagne, de la recherche des prospects aux réponses."} />
      <p className="-mt-3 mb-6 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Badge tone={statut.tone}>{statut.label}</Badge>
        {[c.target_category, c.target_city].filter(Boolean).join(" à ")}
        {c.started_at && <> · depuis le {formatDay(c.started_at)}</>}
        {c.ended_at && <> · jusqu&apos;au {formatDay(c.ended_at)}</>}
      </p>
      <VueCampagne v={v} />
    </>
  );
}
