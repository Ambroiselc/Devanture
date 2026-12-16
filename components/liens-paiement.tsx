// Carte « Liens de paiement » : les liens Stripe de production, avec un bouton pour copier chacun.
// Affichée sur la page d'Inès et dans la boîte mail (à côté d'une réponse).
// 16/12 (décision de Broise) : deux formules, Essentiel et Pro, 0 € de création, premier mois payé à la commande.
import { CONDITIONS, LIENS_PAIEMENT, type LienPaiement } from "@/agents/lib/paiement";
import { Copier } from "@/components/copier";
import { Panel } from "@/components/ui";

function Ligne({ l }: { l: LienPaiement }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-2 sm:px-5">
      <span className="min-w-0">
        <span className="font-medium">{l.formule}</span> · {l.titre}
        <span className="tabular block text-xs text-muted">{l.prix}</span>
      </span>
      <span className="flex items-center gap-2">
        <a href={l.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-shop hover:underline">Ouvrir</a>
        <Copier texte={l.url} />
      </span>
    </li>
  );
}

export function LiensPaiement({ className = "" }: { className?: string }) {
  return (
    <Panel title="Liens de paiement" className={className}>
      <p className="px-4 pt-3 text-xs text-muted sm:px-5">
        À la commande : le client paie le premier mois, puis chaque mois ({CONDITIONS}).
      </p>
      <ul className="divide-y divide-line text-sm">{LIENS_PAIEMENT.map((l) => <Ligne key={l.cle} l={l} />)}</ul>
      <p className="border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
        Carte ou prélèvement SEPA. Chaque paiement crée une facture dans Stripe (avec ton SIRET et les mentions obligatoires).
      </p>
    </Panel>
  );
}
