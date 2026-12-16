// Catalogue Stripe de Devanture (28/10) : crée (ou retrouve) les produits, les prix
// et un lien de paiement par formule. Peut être relancé sans risque : rien n'est créé deux fois (clé « cle » en métadonnée,
// « lookup_key » pour les prix). Lancé à la main par le workflow « Stripe — catalogue », en mode test puis en production.
//
// Prix (16/12, décision de Broise ; site vitrine et CGV) : Essentiel 19 €/mois, Pro 29 €/mois, 0 € de création, sans
// engagement, premier mois payé à la commande (lien d'abonnement). Les liens des anciennes formules (création payante,
// 0 € de départ sur 12 mois, offre de lancement, Indépendant 22 €) sont désactivés à chaque passage.
// Carte ou prélèvement SEPA. Chaque paiement donne une facture Stripe (mentions : réglages Stripe > Facturation > Factures).
import { ajouterResume } from "./lib/sortie-publique.ts";

/** Erreur affichée en clair dans les « Annotations » du lancement GitHub, puis arrêt. */
function echec(message: string): never {
  console.log(`::error title=Stripe — catalogue::${message.replace(/\r?\n/g, " ")}`);
  ajouterResume(`## Échec\n\n${message}\n`);
  process.exit(1);
}

const mode = process.argv[2];
if (mode !== "test" && mode !== "production") {
  echec("Mode attendu : test ou production.");
}
const cle = (mode === "test" ? process.env.STRIPE_SECRET_KEY_TEST : process.env.STRIPE_SECRET_KEY)?.trim();
if (!cle) {
  echec(`Secret GitHub manquant : ${mode === "test" ? "STRIPE_SECRET_KEY_TEST" : "STRIPE_SECRET_KEY"} (GitHub > Settings > Secrets and variables > Actions).`);
}
// Garde-fou : une clé de production ne sert jamais en mode test, et inversement.
if (!/^(sk|rk)_(test|live)_/.test(cle) || cle.includes("_test_") !== (mode === "test")) {
  echec(`Cette clé ne correspond pas au mode ${mode} : elle doit commencer par ${mode === "test" ? "sk_test_ ou rk_test_" : "sk_live_ ou rk_live_"}.`);
}

type Params = Record<string, string | number | boolean>;
async function stripe<T>(methode: "GET" | "POST", chemin: string, params: Params = {}): Promise<T> {
  const corps = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const url = `https://api.stripe.com/v1/${chemin}${methode === "GET" && corps.size ? `?${corps}` : ""}`;
  const res = await fetch(url, {
    method: methode,
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" },
    ...(methode === "POST" ? { body: corps } : {}),
  });
  const json = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok) throw new Error(`Stripe (${chemin}) : ${json.error?.message ?? res.status}`);
  return json;
}

interface Objet { id: string; metadata?: Record<string, string>; url?: string; active?: boolean }
async function tous(chemin: string, params: Params = {}): Promise<Objet[]> {
  const out: Objet[] = [];
  let apres: string | undefined;
  for (;;) {
    const page = await stripe<{ data: Objet[]; has_more: boolean }>("GET", chemin, { limit: 100, ...params, ...(apres ? { starting_after: apres } : {}) });
    out.push(...page.data);
    if (!page.has_more || page.data.length === 0) return out;
    apres = page.data.at(-1)!.id;
  }
}

// 16/12 (décision de Broise) : deux formules seulement, 0 € de création, sans engagement, premier mois à la commande.
// Les anciens produits restent chez Stripe (historique) mais leurs liens de paiement sont désactivés plus bas.
const PRODUITS = [
  { cle: "essentiel_v2", nom: "Site Essentiel", description: "Site d'une page avec réservation en ligne, nom de domaine, hébergement et 1 modification par mois. 0 € de création, sans engagement, préavis d'un mois." },
  { cle: "pro_v2", nom: "Site Pro", description: "Tout l'Essentiel, pages par prestation, fiche Google suivie, acompte en ligne, modifications sans limite et bilan mensuel. 0 € de création, sans engagement, préavis d'un mois." },
] as const;

// Prix en centimes, par mois. À garder alignés avec agents/lib/paiement.ts (PRIX_ESSENTIEL, PRIX_PRO).
const PRIX = [
  { cle: "essentiel_19", produit: "essentiel_v2", montant: 1900, nom: "Essentiel, 19 € par mois", mensuel: true },
  { cle: "pro_29", produit: "pro_v2", montant: 2900, nom: "Pro, 29 € par mois", mensuel: true },
] as const;

const LIENS = [
  { cle: "lien_essentiel_19", prix: "essentiel_19", titre: "Essentiel 19 €/mois (à la commande)" },
  { cle: "lien_pro_29", prix: "pro_29", titre: "Pro 29 €/mois (à la commande)" },
] as const;

async function principal() {
// 1. Produits.
const produitsExistants = await tous("products", { active: true });
const produits: Record<string, string> = {};
for (const p of PRODUITS) {
  const trouve = produitsExistants.find((x) => x.metadata?.cle === p.cle);
  produits[p.cle] = trouve?.id ?? (await stripe<Objet>("POST", "products", {
    name: p.nom, description: p.description, "metadata[cle]": p.cle,
  })).id;
}

// 2. Prix (retrouvés par lookup_key).
const prix: Record<string, string> = {};
for (const x of PRIX) {
  const [trouve] = (await stripe<{ data: Objet[] }>("GET", "prices", { "lookup_keys[]": x.cle, active: true })).data;
  prix[x.cle] = trouve?.id ?? (await stripe<Objet>("POST", "prices", {
    product: produits[x.produit], currency: "eur", unit_amount: x.montant, lookup_key: x.cle, nickname: x.nom,
    ...("mensuel" in x && x.mensuel ? { "recurring[interval]": "month" } : {}),
  })).id;
}

// 4. Liens de paiement (un par cas). Adresse de facturation demandée (facture B2B), facture créée pour les paiements uniques.
const liensExistants = await tous("payment_links", { active: true });
const lignes: string[] = [];
// Mentions obligatoires écrites dans chaque facture de paiement unique (en plus des réglages du compte,
// qui sont propres à chaque environnement Stripe : test et production ont chacun les leurs).
const PIED = "Ambroise Le Clerc EI (Devanture), SIRET 132 043 779 00017. TVA non applicable, art. 293 B du CGI. "
  + "Pénalités de retard : taux BCE + 10 points. Indemnité forfaitaire pour frais de recouvrement : 40 €.";
const facture: Params = {
  "invoice_creation[enabled]": true,
  "invoice_creation[invoice_data][footer]": PIED,
  "invoice_creation[invoice_data][custom_fields][0][name]": "SIRET",
  "invoice_creation[invoice_data][custom_fields][0][value]": "132 043 779 00017",
};
// Case obligatoire « J'accepte les conditions » (lien vers devanture-artisans.fr/cgv), avec trace de l'acceptation.
// Stripe la refuse tant que l'URL des CGV n'est pas renseignée dans Paramètres > Informations publiques.
const CGV: Params = { "consent_collection[terms_of_service]": "required" };
for (const l of LIENS) {
  let lien = liensExistants.find((x) => x.metadata?.cle === l.cle);
  const unique = false; // 16/12 : plus que des abonnements
  if (!lien) {
    lien = await stripe<Objet>("POST", "payment_links", {
      "line_items[0][price]": prix[l.prix], "line_items[0][quantity]": 1,
      ...CGV,
      billing_address_collection: "required",
      "tax_id_collection[enabled]": false,
      "custom_fields[0][key]": "entreprise", "custom_fields[0][label][type]": "custom",
      "custom_fields[0][label][custom]": "Nom de l'entreprise", "custom_fields[0][type]": "text",
      allow_promotion_codes: false,
      "metadata[cle]": l.cle,
      ...(unique ? facture : {}),
      "after_completion[type]": "hosted_confirmation",
      "after_completion[hosted_confirmation][custom_message]":
        "Merci ! Votre paiement est bien reçu. Je reviens vers vous très vite pour la suite. Ambroise, Devanture",
    });
  } else {
    // Lien déjà créé : on lui ajoute la case CGV (29/10) et, pour les paiements uniques, les mentions de facture (28/10).
    // Ces liens ont été créés par l'API : le tableau de bord Stripe ne peut pas les modifier, d'où cette mise à jour ici.
    await stripe<Objet>("POST", `payment_links/${lien.id}`, { ...CGV, ...(unique ? facture : {}) });
  }
  lignes.push(`| ${l.titre} | ${lien.url} |`);
}

// 5. 16/12 (Broise : « supprime les autres offres ») : tout autre lien actif créé par ce workflow est désactivé
// (réversible dans Stripe). Les liens sans métadonnée « cle » (faits à la main) ne sont pas touchés.
const gardes = new Set<string>(LIENS.map((l) => l.cle));
let desactives = 0;
for (const x of liensExistants) {
  const c = x.metadata?.cle;
  if (c && !gardes.has(c)) {
    await stripe<Objet>("POST", `payment_links/${x.id}`, { active: false });
    desactives++;
  }
}
lignes.push(`| (anciens liens désactivés) | ${desactives} |`);

const bilan = [
  `## Catalogue Stripe (${mode})`,
  "",
  "Produits, prix et liens en place (rien n'a été créé en double).",
  "",
  "| Lien | Adresse |",
  "| --- | --- |",
  ...lignes,
].join("\n");
console.log(bilan);
ajouterResume(`${bilan}\n`);
}

try {
  await principal();
} catch (err) {
  const message = (err as Error).message;
  if (/terms.of.service|terms_of_service|public business details/i.test(message)) {
    echec(`${message}\n\nÀ faire : dans Stripe (mode réel), Paramètres > Informations publiques, renseigner « Conditions d'utilisation » = https://devanture-artisans.fr/cgv, enregistrer, puis relancer ce workflow.`);
  }
  echec(message);
}
