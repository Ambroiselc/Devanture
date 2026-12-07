// Page « À appeler » (24/11) : les artisans qui ont ouvert leur maquette, du plus chaud au plus froid, avec leur
// téléphone et un lien vers leur fiche d'appel personnalisée. Données : lib/a-appeler.ts.
import { estIndependant } from "@/agents/lib/cible";
import type { Metadata } from "next";
import Lien from "@/components/lien";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui";
import { aAppeler, telAffiche, telLien, type AAppeler } from "@/lib/a-appeler";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatDate, formatSecondes } from "@/lib/format";

export const metadata: Metadata = { title: "À appeler" };

function Ligne({ a }: { a: AAppeler }) {
  const tel = telLien(a.telephone);
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <Lien href={`/appeler/${a.prospectId}`} className="font-semibold hover:underline">{a.nom}</Lien>
          {a.chaud && !a.dernierAppel && !a.refus && <Badge tone="warning">chaud</Badge>}
          {a.rouvertApresAppel && <Badge tone="success">a rouvert après ton appel</Badge>}
          {a.statut === "interesse" && <Badge tone="success">intéressé</Badge>}
          {a.refus && <Badge tone="muted">a refusé</Badge>}
          {a.aEcrit && <Badge tone="info">a déjà écrit</Badge>}
        </p>
        <p className="text-sm text-muted">{[a.metier, a.ville].filter(Boolean).join(" · ")}</p>
        <p className="tabular text-xs text-muted">
          {a.vues}× ouverte{a.totalS > 0 && <> · {formatSecondes(a.totalS)} au total</>} · dernière fois {formatDate(a.derniere)}
        </p>
        {a.dernierAppel && <p className="mt-0.5 text-xs text-ink">{a.dernierAppel}</p>}
      </div>
      {!a.refus && <div className="flex shrink-0 flex-wrap items-center gap-2">
        {tel
          ? <a href={tel} className="tabular rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:bg-shop-soft">📞 {telAffiche(a.telephone)}</a>
          : <span className="text-sm text-muted">pas de numéro</span>}
        <Lien href={`/appeler/${a.prospectId}`}
          className="rounded-lg bg-shop px-3 py-2 text-sm font-semibold text-white hover:opacity-90 dark:text-[var(--paper)]">Script d&apos;appel</Lien>
      </div>}
    </li>
  );
}

export default async function AppelerPage() {
  let liste: AAppeler[] = [];
  let erreur: string | null = null;
  if (isSupabaseConfigured) {
    try {
      liste = await aAppeler(await createClient());
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    }
  }
  // 24/11 (demande de Broise) : seulement ceux qu'on peut appeler (avec un numéro), et seulement les « chauds ».
  // 30/11 (demande de Broise : « je ne vais pas les appeler en vrai ») : plus aucun artisan, seulement les photographes
  // et les coachs. La fiche d'un artisan reste ouvrable par son lien.
  const avecNumero = liste.filter((a) => telLien(a.telephone) && estIndependant(a.metier));
  // 7/12 (demande de Broise : un « Non merci ! » était proposé à l'appel) : ceux qui ont refusé ne sont plus jamais
  // à appeler ni à rappeler ; ils restent visibles en bas, dans « Ont refusé ».
  const refuses = avecNumero.filter((a) => a.refus);
  const appelables = avecNumero.filter((a) => !a.refus);
  // 24/11 (demande de Broise) : pas ceux qui n'ont pas encore reçu leur relance (ils réapparaissent une fois relancés).
  // 30/11 : sauf ceux qui ont écrit ou sont « intéressés » (ex. Rémi) : ils n'ont jamais de relance mais attendent l'appel.
  const relance = (a: AAppeler) => a.envois.some((e) => e.type === "relance") || a.aEcrit || a.statut === "interesse";
  const chaudsTous = appelables.filter((a) => (a.chaud || a.aEcrit || a.statut === "interesse") && !a.dernierAppel);
  const chauds = chaudsTous.filter(relance);
  const attendentRelance = chaudsTous.length - chauds.length;
  // 25/11 (demande de Broise) : « Messagerie » et « À rappeler » restent à appeler ; ceux qui ont rouvert leur maquette
  // après l'appel passent en tête. Seuls Intéressé, Pas intéressé et Mauvais numéro vont dans « Déjà appelés ».
  const rappels = appelables.filter((a) => a.aRappeler || (a.rouvertApresAppel && a.dernierAppel && !/\] Mauvais numéro/.test(a.dernierAppel)))
    .sort((a, b) => Number(b.rouvertApresAppel) - Number(a.rouvertApresAppel) || b.score - a.score);
  const rouverts = rappels.filter((a) => a.rouvertApresAppel);
  const aRappelerSeuls = rappels.filter((a) => !a.rouvertApresAppel);
  const faits = appelables.filter((a) => a.dernierAppel && !rappels.includes(a));

  return (
    <div className="space-y-6">
      <PageHeader title="À appeler"
        description="Les photographes et les coachs qui ont ouvert leur maquette 2 fois ou plus, ou 45 s au total, et dont on a le numéro, une fois leur relance par e-mail partie (tout de suite pour ceux qui t'ont écrit). Du plus intéressé au moins intéressé : appelle-les dans l'ordre. Chaque fiche a un script d'appel préparé pour la personne ; ceux qui t'ont déjà écrit ont un script « chaud »." />
      {erreur && <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm">Lecture impossible : {erreur}</p>}
      {rouverts.length > 0 && (
        <Panel title={`Ont rouvert leur maquette après ton appel (${rouverts.length})`}>
          <ul className="divide-y divide-line">{rouverts.map((a) => <Ligne key={a.prospectId} a={a} />)}</ul>
        </Panel>
      )}
      <Panel title={`À appeler, dans l'ordre (${chauds.length})`}>
        {chauds.length ? <ul className="divide-y divide-line">{chauds.map((a) => <Ligne key={a.prospectId} a={a} />)}</ul>
          : <EmptyState>Personne pour l&apos;instant.</EmptyState>}
        {attendentRelance > 0 && (
          <p className="border-t border-line px-4 py-3 text-sm text-muted sm:px-5">
            {attendentRelance} autre{attendentRelance > 1 ? "s" : ""} attend{attendentRelance > 1 ? "ent" : ""} encore {attendentRelance > 1 ? "leur" : "sa"} relance par e-mail : {attendentRelance > 1 ? "ils apparaîtront" : "il apparaîtra"} ici une fois relancé{attendentRelance > 1 ? "s" : ""}.
          </p>
        )}
      </Panel>
      {aRappelerSeuls.length > 0 && (
        <Panel title={`À rappeler : pas de réponse la dernière fois (${aRappelerSeuls.length})`}>
          <ul className="divide-y divide-line">{aRappelerSeuls.map((a) => <Ligne key={a.prospectId} a={a} />)}</ul>
        </Panel>
      )}
      {faits.length > 0 && (
        <Panel title={`Déjà appelés (${faits.length})`}>
          <ul className="divide-y divide-line">{faits.map((a) => <Ligne key={a.prospectId} a={a} />)}</ul>
        </Panel>
      )}
      {refuses.length > 0 && (
        <Panel title={`Ont refusé : ne pas appeler (${refuses.length})`}>
          <ul className="divide-y divide-line">{refuses.map((a) => <Ligne key={a.prospectId} a={a} />)}</ul>
        </Panel>
      )}
    </div>
  );
}
