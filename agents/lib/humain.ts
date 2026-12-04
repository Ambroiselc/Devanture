// 1/12 (demande de Broise : « qu'un humain qui lit les mails et les maquettes ne puisse pas penser que c'est fait par IA ») :
// les marqueurs d'écriture que les lecteurs associent aujourd'hui à l'IA, et leur nettoyage.
//   - CONSIGNES_HUMAINES : ajoutées aux consignes de rédaction (Valérie, Inès via STYLE_SIMPLE ; Sid ; Pedro).
//   - ticsIA : repère ce qui reste après la rédaction (Valérie réécrit une fois, Coco et Inès le signalent).
//   - humaniser : corrige par le code ce qui peut l'être sans changer le sens (tirets longs, guillemets et
//     apostrophes typographiques, points de suspension, émojis, gras), juste avant l'envoi ou l'affichage.
// Sources : articles sur le « tiret ChatGPT », listes de tics d'IA (Pangram, guides de prospection), voir CLAUDE.md.

export const CONSIGNES_HUMAINES = `Écris comme une vraie personne pressée, pas comme un texte de marketing. Interdits (ce sont des tics d'IA que les gens repèrent tout de suite) :
- le tiret long « — » ou « – » : utilise une virgule, deux points ou un point ;
- les listes de trois mots ou de trois idées qui sonnent bien (« le lieu, la lumière, le moment », « simple, rapide et efficace ») ;
- la tournure « ce n'est pas X, c'est Y » et les fausses questions suivies de leur réponse (« Le résultat ? … ») ;
- les mots gonflés : sublimer, capturer l'essence, immortaliser, moments précieux, inoubliable, unique, authentique, passion, bienveillant, sur-mesure, accompagner pas à pas, révéler, transformer, booster, optimiser, incontournable, véritable, au cœur de, n'hésitez pas, je me permets, je reste à votre disposition, en tant que ;
- les compliments vagues (« j'ai été impressionné par votre travail ») et les phrases d'ouverture creuses (« J'espère que vous allez bien ») ;
- les formules floues qui renvoient à quelque chose que le lecteur ne connaît pas (« je voulais vous la montrer avant tout le reste », « avant toute chose », « en avant-première », « comme convenu », « suite à mes recherches ») : dis simplement ce que tu as fait et ce que ça lui apporte (« J'ai préparé une maquette de site pour Studio Lumière. ») ;
- les émojis, le gras, les points d'exclamation, les points de suspension.
Préfère des mots simples et précis, quitte à ce que ce soit un peu moins « joli ».`;

/** Tics repérés (avec le mot fautif), pour une réécriture ou une alerte. */
const TICS: [RegExp, string][] = [
  [/[—–]/, "tiret long"],
  [/\bce n['’]est pas (?:seulement |juste |qu['’]un |que )?[^.,;!?]{1,40}, c['’]est\b/i, "« ce n'est pas X, c'est Y »"],
  [/\b(?:sublim\w*|immortalis\w*|inoubliables?|précieux|précieuses|authentiques?|bienveillan\w*|incontournables?|booster|optimis\w*)\b/i, "mot gonflé"],
  [/\bcaptur\w* (?:l['’]essence|vos (?:plus beaux )?moments|l['’]instant)/i, "« capturer l'essence / vos moments »"],
  [/\bau c(?:œ|oe)ur de\b/i, "« au cœur de »"],
  [/\bn['’]hésitez pas\b/i, "« n'hésitez pas »"],
  [/\bje me permets\b/i, "« je me permets »"],
  [/\bje reste à votre (?:entière )?disposition\b/i, "« je reste à votre disposition »"],
  [/\bj['’]espère que (?:vous allez bien|ce (?:message|mail|courriel) vous trouve)/i, "ouverture creuse"],
  [/\ben tant que (?:photographe|coach|professionnel|indépendant|artisan)/i, "« en tant que »"],
  [/\b(?:le résultat|la clé|le secret|la différence)\s*\?/i, "fausse question"],
  // 4/12 (demande de Broise, « je voulais vous la montrer avant tout le reste ») : référence à un « reste » inconnu du lecteur.
  [/\bavant (?:tout le reste|toute (?:autre )?chose|(?:tout|toute) autre chose|de vous parler d['’]autre chose)\b|\ben avant-première\b|\bje (?:voulais|tenais à) vous (?:la |le |les )?(?:montrer|présenter|faire découvrir) (?:en premier|d['’]abord|avant)/i, "formule floue (« avant tout le reste »)"],
  [/\p{Extended_Pictographic}/u, "émoji"],
  [/\*\*[^*]+\*\*/, "gras"],
];

export function ticsIA(texte: string): string[] {
  const vus = new Set<string>();
  for (const [re, nom] of TICS) if (re.test(texte)) vus.add(nom);
  return [...vus];
}

/**
 * Corrections sûres, par le code. `email` : en plus, guillemets « » → "", espaces insécables → espaces normales et
 * émojis retirés (personne ne tape ça dans un e-mail). Les lignes de mentions et de signature restent lisibles.
 */
export function humaniser(texte: string, mode: "email" | "site" = "email"): string {
  if (!texte) return texte;
  let t = texte
    // Ligne de séparation « — » (avant les mentions) → séparateur de signature habituel.
    .replace(/^[ \t]*[—–][ \t]*$/gm, "--")
    // Incise entre deux tirets longs : « mot — incise — mot » → « mot, incise, mot ».
    .replace(/\s+[—–]\s+([^—–\n]{1,80}?)\s+[—–]\s+/g, ", $1, ")
    // Tiret long isolé au milieu d'une phrase → virgule (ou deux points devant une explication courte).
    .replace(/(\S)\s+[—–]\s+(?=\S)/g, "$1, ")
    .replace(/(\S)[—–](?=\S)/g, "$1-")
    .replace(/…/g, "...")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1");
  if (mode === "email") {
    t = t
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/«\s*/g, '"').replace(/\s*»/g, '"')
      .replace(/[  ]/g, " ")
      .replace(/[ \t]*\p{Extended_Pictographic}️?/gu, "")
      .replace(/[ \t]+$/gm, "");
  }
  return t;
}

/** Applique `humaniser` (mode site) à toutes les chaînes d'un contenu de maquette, sans toucher aux liens. */
export function humaniserContenu<T>(c: T): T {
  const passe = (v: unknown): unknown => {
    if (typeof v === "string") return /^(?:https?:|mailto:|tel:|\{\{)/.test(v) ? v : humaniser(v, "site");
    if (Array.isArray(v)) return v.map(passe);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, passe(x)]));
    return v;
  };
  return passe(c) as T;
}
