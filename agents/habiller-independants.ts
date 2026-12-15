// 27/11 (demande de Broise ; refait l'après-midi : photographes = palette seule, coachs = couleurs + mise en page) : donne aux maquettes « indépendant » déjà faites une spécialité (photos qui ressemblent à ce que
// fait la personne : coach mental, yoga, course à pied… ; mariage, famille, portrait) et une variante loin de celles des
// voisins (même métier, même département). Sans IA : seulement les textes déjà écrits dans la maquette.
// Simulation par défaut ; « appliquer » en 1re ligne de tests/habiller-independants.txt pour enregistrer.
// 15/12 : « remplacer » (simulation) ou « remplacer appliquer » en 1re ligne = ne touche QUE les maquettes dont la mise en
// page a été retirée (MISES_EN_PAGE_RETIREES, ex. photographe « Plein cadre ») : elles reçoivent une autre mise en page,
// loin de leurs voisins ; palette, spécialité et toutes les autres maquettes restent telles quelles.
import { connecter } from "./lib/db.ts";
import { ajouterResume } from "./lib/sortie-publique.ts";
import { choisirHabillage, codeHabillageIndep, detecterSpecialite, habillageDe, MISES_EN_PAGE_RETIREES, type ContenuIndependant, type HabillageIndep } from "./lib/demo-independant.ts";
import { readFileSync } from "node:fs";

const premiereLigne = (() => { try { return readFileSync("tests/habiller-independants.txt", "utf8").trim().split("\n")[0].trim(); } catch { return ""; } })();
const remplacer = /^remplacer/i.test(premiereLigne);
const appliquer = remplacer ? /appliquer/i.test(premiereLigne) : /^appliquer/i.test(premiereLigne);
const retiree = (c: ContenuIndependant) => MISES_EN_PAGE_RETIREES[c.metier]?.includes(c.habillage?.m ?? 0) ?? false;
const sql = connecter();
try {
  const lignes = await sql<{ id: string; content: ContenuIndependant; category: string; dep: string; name: string }[]>`
    select w.id, w.content, p.category, left(coalesce(p.postal_code, ''), 2) as dep, p.name
    from public.websites w join public.prospects p on p.id = w.prospect_id
    where w.kind = 'demo' and w.template = 'independant' and w.status <> 'archive'
    order by w.created_at`;
  // On repart de zéro pour toutes : chacune choisit loin de celles déjà choisies avant elle (même métier, même département).
  const dejaChoisis = new Map<string, HabillageIndep[]>();
  const parSpe = new Map<string, number>();
  const parVariante = new Map<string, number>();
  let modifiees = 0;
  if (remplacer) {
    // Voisins = toutes les autres maquettes du même métier et du même département, avec leur mise en page actuelle.
    for (const l of lignes) if (!retiree(l.content)) {
      const cle = `${l.category}|${l.dep}`;
      dejaChoisis.set(cle, [...(dejaChoisis.get(cle) ?? []), habillageDe(l.content)]);
    }
  }
  for (const l of lignes) {
    const c = l.content;
    if (remplacer) {
      if (!retiree(c)) continue;
      const cle = `${l.category}|${l.dep}`;
      const voisins = dejaChoisis.get(cle) ?? [];
      // Même palette ; seule la mise en page change (la plus éloignée des voisins parmi celles encore proposées).
      const p = habillageDe(c).p;
      const choix = choisirHabillage(c.metier, voisins.map((v) => ({ p, m: v.m })));
      const habillage: HabillageIndep = { p, m: choix.m };
      voisins.push(habillage);
      dejaChoisis.set(cle, voisins);
      const code = `${c.metier} ${codeHabillageIndep(c.metier, habillage)}`;
      parVariante.set(code, (parVariante.get(code) ?? 0) + 1);
      if (appliquer) await sql`update public.websites set content = ${sql.json({ ...c, habillage } as never)} where id = ${l.id}`;
      modifiees++;
      continue;
    }
    const specialite = detecterSpecialite(c.metier, [l.name, c.accroche, c.intro, ...c.prestations.flatMap((x) => [x.titre, x.description]), c.apropos].join(" "));
    const cle = `${l.category}|${l.dep}`;
    const voisins = dejaChoisis.get(cle) ?? [];
    const habillage = choisirHabillage(c.metier, voisins);
    voisins.push(habillage);
    dejaChoisis.set(cle, voisins);
    parSpe.set(`${c.metier} · ${specialite}`, (parSpe.get(`${c.metier} · ${specialite}`) ?? 0) + 1);
    const code = `${c.metier} ${codeHabillageIndep(c.metier, habillage)}`;
    parVariante.set(code, (parVariante.get(code) ?? 0) + 1);
    const avant = habillageDe(c);
    if (appliquer) {
      const { palette: _ancienne, ...reste } = c;
      await sql`update public.websites set content = ${sql.json({ ...reste, specialite, habillage } as never)} where id = ${l.id}`;
    }
    if (c.specialite !== specialite || JSON.stringify(avant) !== JSON.stringify(habillage)) modifiees++;
  }
  const md = [
    `## ${remplacer ? "Remplacement des mises en page retirées" : "Variantes des maquettes photographes et coachs"} ${appliquer ? "(appliqué)" : "(simulation : rien n'est enregistré)"}`,
    "",
    `${lignes.length} maquette(s), ${modifiees} changée(s).`,
    "",
    "Spécialités : " + [...parSpe.entries()].sort().map(([k, n]) => `${k} ${n}`).join(", "),
    "",
    `Variantes utilisées : ${[...parVariante.entries()].sort().map(([k, n]) => `${k} ×${n}`).join(", ")} (par métier : 4 palettes × 4 mises en page).`,
  ].join("\n");
  console.log(md);
  ajouterResume(md);
} finally {
  await sql.end();
}
