// Mises en page des maquettes de coachs.
// 9/12 (demande de Broise, après le mail d'une prospecte : « elles puent l'IA ») : les 4 mises en page sont refaites pour
// qu'on les croie dessinées par un graphiste. Ce qu'on a retiré parce que c'est la signature des pages générées :
// petites étiquettes en capitales espacées au-dessus de chaque titre, boutons et pastilles arrondis partout, rangée de
// chiffres (« 4 formules · 6 communes · 24 h/24 »), ronds décoratifs, titre en deux couleurs, cartes à ombre portée,
// cartes numérotées 01 02 03, widget de réservation flottant, « Prêt à commencer ? » centré, communes en pastilles,
// même ordre de sections partout, crème + terracotta. À la place : une vraie direction par mise en page (typo, grille,
// ordre des parties), des angles droits, un planning de la semaine, les communes écrites en phrase.
//   0 « Terrain »  : affiche de sport. Photo plein cadre, titre condensé en capitales, lignes de séances, planning sur fond sombre.
//   1 « Carnet »   : éditorial calme (yoga, mental). Titre de journal centré, serif, prestations façon carte avec points de conduite.
//   2 « Club »     : aplat de couleur, photo qui déborde, grille à traits épais, bande de photos bord à bord.
//   3 « Méthode »  : grille suisse. Grand titre, photo panoramique, tableau des séances à filets fins.
// Même règle d'honnêteté que le reste : aucun chiffre, avis ou diplôme inventé ; planning et photos marqués « exemple ».
// Contrat avec site-independant.ts (site définitif de Pedro), à garder : sections id prestations / galerie / reserver /
// apropos / contact non imbriquées, repères <!--principal--> et <!--contact-->, <nav> sans attribut avec #prestations en
// premier, <span class="todo">Votre tarif</span>, <figure class="portrait"> dans class="band apropos", balises <img> telles
// que les écrit img() ci-dessous, titres des prestations en <h3>, un <h2> dans #contact, classes .btn / .btn ghost.
// Pas de classes .hero / .lead / .ctas dans le haut de page : la couche « moderne » (moderne.ts) y ajouterait l'arrivée en cascade.
// Importé seulement par demo-independant.ts (types uniquement dans ce sens-là) : pas d'import circulaire à l'exécution.
import type { ContenuIndependant, Specialite } from "./demo-independant.ts";
import { estEnHauteur, repartir } from "./cadrage.ts";

export const MISES_EN_PAGE_COACH = ["Terrain", "Carnet", "Club", "Méthode"] as const;

/** Couleurs seulement (les polices dépendent de la mise en page). 9/12 : plus de crème + terracotta. */
export const COULEURS_COACH = [
  { nom: "Craie", fond: "#ECECE7", encre: "#141414", doux: "#5C5C57", accent: "#D9381E", accentTexte: "#FFFFFF", carte: "#F6F6F2", ligne: "#CFCFC8" },
  { nom: "Bassin", fond: "#EEF2F3", encre: "#0F1D2B", doux: "#4F5D69", accent: "#123F8C", accentTexte: "#FFFFFF", carte: "#F8FAFA", ligne: "#CBD5DA" },
  { nom: "Kaki", fond: "#E8E5DA", encre: "#1A1C16", doux: "#5A5B50", accent: "#3D4A26", accentTexte: "#F1EFE6", carte: "#F2F0E8", ligne: "#CAC6B6" },
  { nom: "Volt", fond: "#F3F3F0", encre: "#0D0D0D", doux: "#5E5E5A", accent: "#D4EE2C", accentTexte: "#0D0D0D", carte: "#FFFFFF", ligne: "#D6D6D0" },
] as const;

const POLICES = [
  { titre: "Archivo", texte: "Archivo", url: "Archivo:wdth,wght@62..125,400..800" },
  { titre: "Newsreader", texte: "Public Sans", url: "Newsreader:ital,opsz,wght@0,6..72,300..600;1,6..72,300..500&family=Public+Sans:wght@400;500;600" },
  { titre: "Familjen Grotesk", texte: "Public Sans", url: "Familjen+Grotesk:wght@500;600;700&family=Public+Sans:wght@400;500;600" },
  { titre: "Schibsted Grotesk", texte: "Onest", url: "Schibsted+Grotesk:wght@400;500;600;700&family=Onest:wght@400;500;600" },
] as const;

export interface DonneesCoach {
  c: ContenuIndependant;
  spe: Specialite;
  /** Photos de la spécialité : [0] haut de page, dernière = portrait. */
  ph: string[];
  m: number;
  p: number;
  metierAffiche: string;
  jours: string[];
  creneaux: string[];
}

function e(texte: string | null | undefined): string {
  return String(texte ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const photo = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const img = (id: string | undefined, w: number, alt: string) =>
  id ? `<img src="${photo(id, w)}" alt="${e(alt)}" loading="lazy" onerror="this.remove()">` : "";
const telHref = (t: string) => `tel:${t.replace(/[^\d+]/g, "")}`;

/** « Roubaix, Tourcoing et Croix » : les communes en phrase, pas en pastilles. */
export function enPhrase(liste: string[]): string {
  const l = liste.map((x) => x.trim()).filter(Boolean);
  if (l.length <= 1) return l[0] ?? "";
  return `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`;
}

/** Planning d'exemple de la semaine : jours en colonnes, heures en lignes, quelques créneaux déjà pris. */
export function planning(titre: string, jours: string[], creneaux: string[]): string {
  const pris = (r: number, c: number) => (r * 3 + c * 2) % 5 === 0;
  return `<div class="planning" aria-label="Exemple de planning de réservation">
    <div class="pl-tete"><b>${e(titre)}</b><span class="pl-ex">Exemple</span></div>
    <table><thead><tr><th></th>${jours.map((j) => `<th scope="col">${j}</th>`).join("")}</tr></thead>
    <tbody>${creneaux.map((h, r) => `<tr><th scope="row">${h}</th>${jours.map((_, c) => pris(r, c)
      ? `<td><span class="pris">Complet</span></td>`
      : `<td><button type="button"${r === 1 && c === 1 ? ` class="on"` : ""}>${h}</button></td>`).join("")}</tr>`).join("")}</tbody></table>
    <p class="pl-note">Créneaux d'exemple : vos vraies disponibilités s'afficheront ici.</p>
  </div>`;
}

export function renderCoach(d: DonneesCoach): string {
  const { c, spe, ph } = d;
  const m = ((d.m % 4) + 4) % 4;
  const col = COULEURS_COACH[((d.p % 4) + 4) % 4];
  const pol = POLICES[m];
  const mental = spe === "mental";
  const calme = mental || spe === "yoga";
  const prestations = c.prestations.slice(0, 4);
  const verbe = "Réserver un créneau";
  const posHero = spe === "fitness" ? "50% 60%" : "50% 35%";
  const annee = new Date().getFullYear();
  const zone = enPhrase(c.zone.length ? c.zone : [c.commune]);
  const portrait = ph[ph.length - 1];
  const horizontale = (id: string) => (estEnHauteur(id) ? (ph.slice(0, -1).find((x) => !estEnHauteur(x)) ?? id) : id);
  const tarif = `<span class="todo">Votre tarif</span>`;
  const legende = `<p class="legende">Photos d'illustration : vos propres photos prendront leur place.</p>`;
  const seance = prestations[0]?.titre ?? "Séance";
  const nav = `<nav><a href="#prestations">${mental ? "Accompagnements" : "Séances"}</a><a href="#galerie">En images</a><a href="#reserver">Réserver</a><a href="#apropos">À propos</a><a href="#contact">Contact</a></nav>`;
  const moyens = [
    c.telephone ? `<a class="btn ghost" href="${telHref(c.telephone)}">${e(c.telephone)}</a>` : "",
    c.email ? `<a class="btn ghost" href="mailto:${e(c.email)}">${e(c.email)}</a>` : "",
  ].filter(Boolean).join("");
  const texteResa = mental
    ? "Choisissez un créneau libre pour un premier échange. La confirmation arrive par e-mail, avec un rappel la veille."
    : "Choisissez un créneau libre dans la semaine. La confirmation arrive par e-mail, avec un rappel la veille.";
  const pied = `<footer><span>${e(c.nom)}, ${e(d.metierAffiche.toLowerCase())} à ${e(c.commune)}</span><span>© ${annee} · Mentions légales</span></footer>`;
  const apropos = (titre: string, avant = "") => `<section id="apropos" class="band apropos">
  <figure class="portrait"><div>${img(portrait, 800, "Photo d'illustration")}</div><figcaption>Photo d'illustration : votre portrait prendra sa place.</figcaption></figure>
  <div class="ap-txt">${avant}<h2>${titre}</h2><p>${e(c.apropos)}</p><p class="ou">${mental ? "Séances" : "J'interviens"} à ${e(zone)}.</p></div>
</section>`;

  let header = "";
  let corps = "";
  let css = "";

  if (m === 0) {
    // « Terrain » : affiche de sport.
    const g = repartir(ph.slice(1, 4), ["haute", "large", "large"]);
    header = `<header><a class="logo" href="#">${e(c.nom)}</a>${nav}<a class="btn" href="#reserver">${verbe}</a></header>`;
    corps = `<section class="t-une">
  <div class="t-photo">${img(horizontale(ph[0]), 2000, `Photo d'illustration : ${c.metier}`)}</div>
  <p class="t-sur">${e(d.metierAffiche)}<br>${e(c.commune)}</p>
</section>
<section class="t-intro"><h1>${e(c.accroche)}</h1><div class="t-suite"><p>${e(c.intro)}</p><a class="btn" href="#reserver">${verbe}</a></div></section>
<section id="prestations" class="band">
  <h2>${mental ? "Accompagnements" : "Séances"}</h2>
  <div class="t-lignes">${prestations.map((x) => `<article class="t-ligne"><h3>${e(x.titre)}</h3><p>${e(x.description)}</p><div class="t-droite">${tarif}<a href="#reserver" class="lien">Réserver</a></div></article>`).join("")}</div>
</section>
<section id="galerie" class="band t-galerie">
  <div class="t-mosaique">${g.map((id, i) => `<figure class="t-g${i}">${img(id, i ? 1000 : 900, `Photo d'illustration ${i + 1}`)}</figure>`).join("")}</div>
  ${legende}
</section>
<section id="reserver" class="band resa">
  <div class="resa-txt"><h2>Planning</h2><p>${texteResa}</p></div>
  ${planning(seance, d.jours, d.creneaux)}
</section>
${apropos("À propos")}
<!--contact-->
<section id="contact" class="band contact">
  <h2>Contact</h2>
  <div class="ct-bas"><p>${mental ? "Un premier échange pour voir si l'on peut travailler ensemble." : "Une question avant de réserver ? Écrivez-moi ou appelez-moi."}</p><div class="ct-liens"><a class="btn" href="#reserver">${verbe}</a>${moyens}</div></div>
</section>`;
    css = `
body{font-variation-settings:"wdth" 100}
h1,h2,h3,.logo{font-family:"Archivo",sans-serif;font-stretch:72%;font-variation-settings:"wdth" 72;text-transform:uppercase;font-weight:800;letter-spacing:-.005em;line-height:.92}
header{background:var(--encre);color:var(--fond)}
.logo{font-size:22px;letter-spacing:.01em}
header nav a{color:color-mix(in srgb,var(--fond) 72%,transparent)}header nav a:hover{color:var(--fond)}
.t-une{position:relative;height:min(74vh,720px);background:#111}
.t-photo{position:absolute;inset:0}.t-photo img{object-position:var(--pos)}
.t-sur{position:absolute;right:max(4vw,16px);bottom:18px;margin:0;color:#fff;font-weight:600;font-size:14px;line-height:1.3;text-align:right;text-shadow:0 1px 8px rgba(0,0,0,.45)}
.t-intro{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:24px 5vw;align-items:end;padding:clamp(32px,4vw,56px) max(4vw,16px) clamp(40px,5vw,64px);background:var(--acc);color:var(--acct)}
.t-intro h1{font-size:clamp(50px,7.6vw,128px)}
.t-suite p{margin:0 0 24px;font-size:clamp(18px,1.6vw,22px);line-height:1.4;max-width:26em;font-weight:500}
.t-intro .btn{background:var(--acct);color:var(--acc);border-color:var(--acct)}
h2{font-size:clamp(52px,7vw,108px);margin-bottom:clamp(24px,3vw,40px)}
.t-lignes{border-top:3px solid var(--encre)}
.t-ligne{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.4fr) auto;gap:10px 5vw;align-items:baseline;padding:24px 0 26px;border-bottom:1px solid var(--ligne)}
.t-ligne h3{font-size:clamp(28px,3vw,42px)}.t-ligne p{margin:0;color:var(--doux);max-width:34em}
.t-droite{display:flex;gap:22px;align-items:baseline;white-space:nowrap}
.t-mosaique{display:grid;grid-template-columns:1.15fr 1fr;grid-template-rows:repeat(2,clamp(200px,24vw,360px));gap:6px}
.t-mosaique figure{margin:0;overflow:hidden;background:var(--ligne)}.t-g0{grid-row:span 2}
.t-galerie{padding-top:0}
.resa{background:var(--encre);color:var(--fond)}.resa p{color:color-mix(in srgb,var(--fond) 72%,transparent)}
.resa .planning{background:transparent;border-color:color-mix(in srgb,var(--fond) 24%,transparent);color:var(--fond)}
.resa .planning th{color:color-mix(in srgb,var(--fond) 70%,transparent)}
.resa .planning button{background:transparent;color:var(--fond);border-color:color-mix(in srgb,var(--fond) 30%,transparent)}
.resa .planning button.on{background:var(--acc);color:var(--acct);border-color:var(--acc)}
.resa .pl-note,.resa .pris{color:color-mix(in srgb,var(--fond) 55%,transparent)}
.resa .pl-ex{border-color:currentColor}
.contact{background:var(--acc);color:var(--acct)}.contact p{color:inherit}
.contact .btn{background:var(--acct);color:var(--acc);border-color:var(--acct)}.contact .btn.ghost{background:transparent;color:var(--acct)}
.ct-bas{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px 5vw;align-items:end}.ct-bas p{margin:0;font-size:20px;max-width:28em}
@media(max-width:820px){.t-intro,.ct-bas{grid-template-columns:1fr}.t-une{height:56vh}
  .t-ligne{grid-template-columns:1fr}.t-mosaique{grid-template-columns:1fr 1fr;grid-template-rows:repeat(2,40vw)}.t-g0{grid-row:auto;grid-column:1/-1}}`;
  } else if (m === 1) {
    // « Carnet » : éditorial calme.
    const g = repartir(ph.slice(1, 4), ["haute", "haute", "haute"]);
    header = `<header><a class="logo" href="#">${e(c.nom)}</a>${nav}</header>`;
    corps = `<section class="k-une band">
  <div class="k-txt">
    <p class="k-sur">${e(d.metierAffiche)} à ${e(c.commune)}</p>
    <h1>${e(c.accroche)}</h1>
    <p class="k-intro">${e(c.intro)}</p>
    <a class="btn" href="#reserver">${verbe}</a>
  </div>
  <div class="k-photo">${img(ph[0], 1200, `Photo d'illustration : ${c.metier}`)}</div>
</section>
${apropos(mental ? "Ma façon de travailler" : "Qui suis-je")}
<section id="prestations" class="band">
  <h2>${mental ? "Accompagnements" : "Les cours"}</h2>
  <div class="k-carte">${prestations.map((x) => `<article class="k-item"><div class="k-l1"><h3>${e(x.titre)}</h3><i></i>${tarif}</div><p>${e(x.description)}</p></article>`).join("")}</div>
</section>
<section id="galerie" class="band">
  <div class="k-trois">${g.map((id, i) => `<figure>${img(id, 800, `Photo d'illustration ${i + 1}`)}</figure>`).join("")}</div>
  ${legende}
</section>
<section id="reserver" class="band resa">
  <div class="resa-txt"><h2>Réserver</h2><p>${texteResa}</p></div>
  ${planning(seance, d.jours, d.creneaux)}
</section>
<!--contact-->
<section id="contact" class="band contact">
  <h2>${calme ? "Me contacter" : "Contact"}</h2>
  <p>${mental ? "Vous hésitez, ou vous voulez d'abord en parler : écrivez-moi, je vous réponds dans la journée." : "Pour une question sur les cours ou un horaire qui ne figure pas au planning, écrivez-moi."}</p>
  <div class="ct-liens">${moyens || `<a class="btn" href="#reserver">${verbe}</a>`}</div>
</section>`;
    css = `
h1,h2,h3,.logo{font-family:"Newsreader",Georgia,serif;font-weight:400;letter-spacing:-.01em;line-height:1.05}
header{flex-direction:column;gap:6px;padding-block:18px 0;background:var(--fond)}
.logo{font-size:clamp(24px,2.6vw,34px)}
header nav{width:100%;justify-content:center;gap:clamp(14px,3vw,40px);border-block:1px solid var(--encre);padding:8px 0;margin-top:8px}
header nav a{color:var(--encre);font-size:14px}
.k-une{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(28px,6vw,100px);align-items:center}
.k-sur{font-family:"Newsreader",serif;font-style:italic;font-size:20px;margin:0 0 18px;color:var(--doux)}
.k-une h1{font-size:clamp(44px,5.4vw,82px);font-weight:300}
.k-intro{font-size:19px;color:var(--doux);margin:24px 0 30px;max-width:30em}
.k-photo{aspect-ratio:4/5;overflow:hidden;background:var(--ligne)}.k-photo img{object-position:var(--pos)}
.btn{background:var(--encre);border-color:var(--encre);color:var(--fond)}
h2{font-size:clamp(38px,4.4vw,62px);margin-bottom:28px}
.apropos{border-top:1px solid var(--ligne)}.apropos .portrait{max-width:340px;justify-self:end;order:2}
.ap-txt p:first-of-type::first-letter{font-family:"Newsreader",serif;float:left;font-size:3.6em;line-height:.82;padding:5px 8px 0 0;margin-bottom:-4px}
.ap-txt{max-width:36em}.ap-txt p{font-size:18px}
.k-carte{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 6vw}
.k-item{padding:18px 0}.k-l1{display:flex;align-items:baseline;gap:12px}
.k-l1 h3{font-size:28px}.k-l1 i{flex:1;border-bottom:1.5px dotted var(--doux);transform:translateY(-6px)}
.k-item p{margin:8px 0 0;color:var(--doux);max-width:30em}
.k-trois{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(12px,2vw,28px);align-items:start}
.k-trois figure{margin:0;aspect-ratio:3/4;overflow:hidden;background:var(--ligne)}.k-trois figure:nth-child(2){margin-top:clamp(30px,6vw,90px)}
.resa{border-top:1px solid var(--ligne)}
.contact{border-top:1px solid var(--encre);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px 6vw;align-items:end}
.contact h2{margin:0}.contact p{grid-column:1;margin:0;font-size:18px;color:var(--doux);max-width:30em}.contact .ct-liens{grid-column:2;grid-row:1/3;justify-self:end}
@media(max-width:820px){header nav{display:flex;flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;gap:18px;padding-inline:2px}header nav a{white-space:nowrap}
  .k-une,.k-carte,.contact{grid-template-columns:1fr}.apropos .portrait{order:0;justify-self:start}
  .contact .ct-liens{grid-column:1;grid-row:auto;justify-self:start}.k-trois{grid-template-columns:1fr 1fr}.k-trois figure:nth-child(2){margin-top:40px}.k-trois figure:nth-child(3){display:none}}`;
  } else if (m === 2) {
    // « Club » : aplat de couleur, grille à traits épais.
    const g = repartir(ph.slice(1, 5), ["haute", "haute", "haute", "haute"]);
    header = `<header><a class="logo" href="#">${e(c.nom)}</a>${nav}<a class="btn" href="#reserver">${verbe}</a></header>`;
    corps = `<section class="c-une">
  <div class="c-txt">
    <p class="c-sur">${e(d.metierAffiche)}<br>${e(c.commune)}</p>
    <h1>${e(c.accroche)}</h1>
    <p class="c-intro">${e(c.intro)}</p>
  </div>
  <div class="c-photo">${img(ph[0], 1200, `Photo d'illustration : ${c.metier}`)}</div>
</section>
<section id="prestations" class="band c-prest">
  <h2>${mental ? "Accompagnements" : "Formules"}</h2>
  <div class="c-grille">${prestations.map((x) => `<article><h3>${e(x.titre)}</h3><p>${e(x.description)}</p><div class="c-bas">${tarif}<a href="#reserver" class="lien">Réserver</a></div></article>`).join("")}</div>
</section>
<section id="reserver" class="band resa">
  <div class="resa-txt"><h2>Réserver en ligne</h2><p>${texteResa}</p></div>
  ${planning(seance, d.jours, d.creneaux)}
</section>
<section id="galerie" class="c-bande">
  <div class="c-photos">${g.map((id, i) => `<figure>${img(id, 700, `Photo d'illustration ${i + 1}`)}</figure>`).join("")}</div>
  ${legende}
</section>
${apropos("À propos")}
<!--contact-->
<section id="contact" class="band contact">
  <h2>${mental ? "Un premier échange ?" : "Une question ?"}</h2>
  <div class="ct-liens"><a class="btn" href="#reserver">${verbe}</a>${moyens}</div>
</section>`;
    css = `
h1,h2,h3,.logo{font-family:"Familjen Grotesk",sans-serif;font-weight:700;letter-spacing:-.03em;line-height:.98}
.logo{font-size:20px}
.btn{background:var(--encre);border-color:var(--encre);color:var(--fond)}
.c-une{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);background:var(--acc);color:var(--acct);padding:clamp(36px,5vw,72px) max(4vw,16px) 0;gap:0 4vw}
.c-sur{margin:0 0 28px;font-weight:600;font-size:15px;line-height:1.3}
.c-une h1{font-size:clamp(50px,7vw,112px)}
.c-intro{font-size:19px;max-width:30em;margin:28px 0 clamp(40px,6vw,96px)}
.c-photo{align-self:end;aspect-ratio:4/5;overflow:hidden;background:#111;margin-bottom:-90px;position:relative;z-index:1}.c-photo img{object-position:var(--pos)}
.c-prest{padding-top:clamp(120px,12vw,180px)}
h2{font-size:clamp(40px,5vw,74px);margin-bottom:30px}
.c-grille{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-top:2px solid var(--encre);border-left:2px solid var(--encre)}
.c-grille article{border-right:2px solid var(--encre);border-bottom:2px solid var(--encre);padding:clamp(20px,2.6vw,34px);display:grid;gap:12px;align-content:start;transition:background-color .2s}
.c-grille article:hover{background:var(--carte)}
.c-grille h3{font-size:clamp(26px,2.4vw,34px)}.c-grille p{margin:0;color:var(--doux)}
.c-bas{display:flex;justify-content:space-between;gap:12px;margin-top:10px}
.resa{border-top:2px solid var(--encre)}
.c-photos{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.c-photos figure{margin:0;aspect-ratio:4/5;overflow:hidden;background:var(--ligne)}
.c-bande .legende{padding:0 max(4vw,16px)}
.ap-txt p:first-of-type{font-size:clamp(20px,1.8vw,24px);line-height:1.45}
.contact{background:var(--encre);color:var(--fond);display:flex;justify-content:space-between;align-items:end;gap:24px;flex-wrap:wrap}
.contact h2{margin:0;font-size:clamp(44px,6vw,96px)}
.contact .btn{background:var(--acc);color:var(--acct);border-color:var(--acc)}.contact .btn.ghost{background:transparent;color:var(--fond);border-color:var(--fond)}
@media(max-width:820px){.c-une{grid-template-columns:1fr}.c-photo{margin-bottom:-60px;width:78%;justify-self:end}.c-intro{margin-bottom:28px}
  .c-grille{grid-template-columns:1fr}.c-photos{grid-template-columns:1fr 1fr}}`;
  } else {
    // « Méthode » : grille suisse.
    const g = repartir(ph.slice(1, 4), ["haute", "haute", "haute"]);
    header = `<header><a class="logo" href="#">${e(c.nom)}</a>${nav}<a class="btn" href="#reserver">${verbe}</a></header>`;
    corps = `<section class="s-une">
  <div class="s-haut"><h1>${e(c.accroche)}</h1><p class="s-sur">${e(d.metierAffiche)}<br>${e(c.commune)}</p></div>
  <div class="s-photo">${img(horizontale(ph[0]), 2000, `Photo d'illustration : ${c.metier}`)}</div>
  <div class="s-bas"><p>${e(c.intro)}</p><p class="s-ou">${e(zone)}</p><div><a class="btn" href="#reserver">${verbe}</a></div></div>
</section>
<section id="prestations" class="band">
  <div class="s-tete"><h2>${mental ? "Accompagnements" : "Séances"}</h2><p>${mental ? "Un suivi adapté à votre situation." : "Adaptées à votre niveau et à votre objectif."}</p></div>
  <div class="s-table">${prestations.map((x, i) => `<article class="s-ligne"><span class="n">${i + 1}</span><h3>${e(x.titre)}</h3><p>${e(x.description)}</p>${tarif}<a href="#reserver" class="lien">Réserver</a></article>`).join("")}</div>
</section>
${apropos("À propos")}
<section id="galerie" class="band">
  <div class="s-trois">${g.map((id, i) => `<figure>${img(id, 800, `Photo d'illustration ${i + 1}`)}</figure>`).join("")}</div>
  ${legende}
</section>
<section id="reserver" class="band resa">
  <div class="resa-txt"><h2>Réservation</h2><p>${texteResa}</p></div>
  ${planning(seance, d.jours, d.creneaux)}
</section>
<!--contact-->
<section id="contact" class="band contact">
  <div class="s-tete"><h2>Contact</h2><p>${mental ? "Pour un premier échange ou une question." : "Pour une question, un horaire particulier ou une séance à plusieurs."}</p></div>
  <div class="ct-liens"><a class="btn" href="#reserver">${verbe}</a>${moyens}</div>
</section>`;
    css = `
h1,h2,h3,.logo{font-family:"Schibsted Grotesk",sans-serif;font-weight:600;letter-spacing:-.035em;line-height:1}
.logo{font-size:19px;letter-spacing:-.02em}
.btn{min-height:42px;font-size:15px;background:var(--encre);border-color:var(--encre);color:var(--fond)}
.s-une{padding:clamp(24px,3vw,40px) max(3vw,14px) 0}
.s-haut{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;align-items:end;padding-bottom:clamp(20px,2.4vw,32px)}
.s-une h1{font-size:clamp(46px,7.2vw,118px);max-width:12em}
.s-sur{margin:0;text-align:right;font-size:15px;line-height:1.35;color:var(--doux)}
.s-photo{aspect-ratio:21/9;overflow:hidden;background:var(--ligne)}.s-photo img{object-position:var(--pos)}
.s-bas{display:grid;grid-template-columns:2fr 1fr 1fr;gap:24px;padding:20px 0 clamp(40px,5vw,72px);border-bottom:1px solid var(--encre)}
.s-bas p{margin:0;font-size:17px;max-width:32em}.s-ou{color:var(--doux)}.s-bas div{justify-self:end}
.s-tete{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:end;margin-bottom:28px}
.s-tete p{margin:0;color:var(--doux)}
h2{font-size:clamp(34px,3.6vw,54px)}
.s-table{border-top:1px solid var(--encre)}
.s-ligne{display:grid;grid-template-columns:40px minmax(0,1fr) minmax(0,1.3fr) 140px auto;gap:10px 24px;align-items:baseline;padding:20px 0;border-bottom:1px solid var(--ligne)}
.s-ligne .n{font-size:14px;color:var(--doux);font-variant-numeric:tabular-nums}.s-ligne h3{font-size:22px;letter-spacing:-.02em}.s-ligne p{margin:0;color:var(--doux)}
.s-trois{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.s-trois figure{margin:0;aspect-ratio:4/5;overflow:hidden;background:var(--ligne)}
.apropos{border-top:1px solid var(--ligne)}
.contact{border-top:1px solid var(--encre)}
@media(max-width:820px){.s-haut,.s-bas,.s-tete{grid-template-columns:1fr}.s-sur{text-align:left}.s-bas div{justify-self:start}.s-photo{aspect-ratio:4/3}
  .s-ligne{grid-template-columns:28px 1fr}.s-ligne p,.s-ligne .todo,.s-ligne .lien{grid-column:2}.s-trois{grid-template-columns:1fr 1fr}.s-trois figure:last-child{display:none}}`;
  }

  // Socle commun : angles droits, pas d'ombre, pas de pastille.
  const base = `
:root{--fond:${col.fond};--encre:${col.encre};--doux:${col.doux};--acc:${col.accent};--acct:${col.accentTexte};--carte:${col.carte};--ligne:${col.ligne};--pos:${posHero}}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:72px}
body{margin:0;background:var(--fond);color:var(--encre);font:17px/1.6 "${pol.texte}",system-ui,sans-serif;overflow-x:clip;-webkit-font-smoothing:antialiased}
img{display:block;width:100%;height:100%;object-fit:cover}
h1,h2,h3{margin:0;text-wrap:balance}
a{color:inherit}
header{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px max(4vw,16px);background:var(--fond)}
.logo{text-decoration:none}
nav{display:flex;gap:24px;flex-wrap:wrap}nav a{text-decoration:none;font-size:15px;color:var(--doux)}nav a:hover{color:var(--encre);text-decoration:underline;text-underline-offset:5px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border-radius:0;background:var(--acc);color:var(--acct);text-decoration:none;border:1.5px solid var(--acc);font:600 15px/1 "${pol.texte}",sans-serif;cursor:pointer;white-space:nowrap}
.btn:hover{transform:none!important;box-shadow:none!important;filter:brightness(.94)}
.btn.ghost{background:transparent;color:inherit;border-color:currentColor}
.band{padding:clamp(56px,7vw,112px) max(4vw,16px)}
.todo{font-size:14px;color:var(--doux);border-bottom:1px dashed currentColor;white-space:nowrap}
.lien{font-weight:600;color:inherit;text-underline-offset:4px}
.legende{color:var(--doux);font-size:13px;margin:12px 0 0}
.ct-liens{display:flex;gap:10px;flex-wrap:wrap}
.resa{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:clamp(28px,5vw,80px);align-items:start}
.resa-txt p{color:var(--doux);max-width:28em}
.planning{border:1px solid var(--ligne);background:var(--carte);padding:clamp(14px,2vw,22px)}
.pl-tete{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:14px}
.pl-ex{font-size:12px;border:1px solid var(--ligne);padding:1px 8px;color:var(--doux)}
.planning table{width:100%;border-collapse:collapse;table-layout:fixed}
.planning th{font-size:13px;font-weight:500;color:var(--doux);text-align:left;padding:6px 4px}
.planning thead th:first-child{width:3.2em}
.planning td{padding:3px}
.planning button{width:100%;min-height:40px;border:1px solid var(--ligne);background:transparent;color:var(--encre);font:500 14px/1 "${pol.texte}",sans-serif;font-variant-numeric:tabular-nums;cursor:pointer;border-radius:0}
.planning button:hover{border-color:var(--encre)}
.planning button.on{background:var(--encre);border-color:var(--encre);color:var(--fond)}
.pris{display:block;text-align:center;font-size:12px;color:var(--doux);text-decoration:line-through;opacity:.7}
.pl-note{font-size:13px;color:var(--doux);margin:12px 0 0}
.apropos{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:clamp(28px,5vw,80px);align-items:center}
.apropos .portrait{margin:0;max-width:420px}.apropos .portrait div{aspect-ratio:4/5;overflow:hidden;background:var(--ligne)}
.apropos .portrait figcaption{font-size:13px;color:var(--doux);margin-top:8px}
.ap-txt h2{margin-bottom:22px}.ou{color:var(--doux)}
footer{padding:22px max(4vw,16px);color:var(--doux);font-size:14px;border-top:1px solid var(--ligne);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(max-width:820px){nav{display:none}.resa,.apropos{grid-template-columns:1fr}.planning th,.planning button{font-size:12px}.planning thead th:first-child{width:2.8em}}
`;

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(c.nom)} · ${e(d.metierAffiche)} à ${e(c.commune)}</title>
<meta name="description" content="${e(c.intro)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=${pol.url}&display=swap" rel="stylesheet">
<style>${base}${css}</style></head>
<body>
${header}
<!--principal-->
${corps}
${pied}
</body></html>`;
}
