// 15/12 (demande de Broise) : compte rendu des appels, rangé dans les notes du prospect sous chaque ligne « [Appel …] »
// (une ligne « · question : réponse » par case remplie pendant l'appel). Partagé par la fiche, l'action et le composant.
export const FORMULAIRE_APPEL = "resultat-appel";
/** Préfixe des champs du compte rendu : « cr::<question> ». */
export const PREFIXE_CR = "cr::";

export interface AppelNote { ligne: string; reponses: { question: string; reponse: string }[] }

/** Les appels notés, du plus ancien au plus récent, chacun avec les réponses notées pendant l'appel. */
export function appelsAvecCompteRendu(notes: string | null): AppelNote[] {
  const appels: AppelNote[] = [];
  for (const l of (notes ?? "").split("\n")) {
    if (/^\[Appel [^\]]*\]/.test(l)) appels.push({ ligne: l, reponses: [] });
    else {
      const m = l.match(/^\s+· (.+?) : ([\s\S]*)$/);
      if (m && appels.length) appels[appels.length - 1].reponses.push({ question: m[1], reponse: m[2] });
    }
  }
  return appels;
}
