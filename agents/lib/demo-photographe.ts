// Mises en page des maquettes de photographes.
// 9/12 (demande de Broise, après le refus de Caroline, photographe : « un gabarit standard que n'importe quel outil
// génère », « pas très réussi esthétiquement », « la réservation en ligne ne correspond pas à ma façon de travailler :
// chaque séance se prépare en direct ») : les 4 mises en page sont refaites, y compris l'ancienne « Classique ».
// Retirés : haut de page photo + titre centré + deux boutons, cartes de prestations, étiquettes en capitales espacées,
// widget de créneaux, « Parlons de votre projet », pastilles des communes. Chaque mise en page a sa structure et sa typo :
//   0 « Journal »      : colonne fixe à gauche (nom, menu, contact), photos en colonnes à leur format d'origine.
//   1 « Plein cadre »  : une photo plein écran, puis un texte en deux colonnes et des photos qui respirent.
//   2 « Planche »      : fond sombre, esprit planche contact (photos numérotées, prestations en index).
//   3 « Éditorial »    : mise en page de magazine, une photo par prestation, légendes en italique.
// Réservation (9/12, précision de Broise : « pour des photos de mariage tu réserves pas, mais pour une séance portrait
// c'est intéressant ») : mariage = « demande de date » (type de séance, date souhaitée, lieu, projet) ; portrait et
// famille = planning de créneaux en ligne (le même que les coachs). Sur le site définitif, Pedro remplace cette partie (#reserver) par
// l'agenda Cal.com du client s'il en a un, sinon la retire (site-independant.ts).
// Contrat avec site-independant.ts et visionneuse.ts : voir l'en-tête de demo-coach.ts (mêmes règles) ; les photos
// cliquables de la visionneuse sont celles de #galerie et de .p-photos.
import { enPhrase, planning } from "./demo-coach.ts";
import type { ContenuIndependant, Specialite } from "./demo-independant.ts";
import { estEnHauteur, repartir } from "./cadrage.ts";

export const MISES_EN_PAGE_PHOTOGRAPHE = ["Journal", "Plein cadre", "Planche", "Éditorial"] as const;

export interface CouleursPhoto { fond: string; encre: string; doux: string; accent: string; accentTexte: string; carte: string; ligne: string }

export interface DonneesPhotographe {
  c: ContenuIndependant;
  spe: Specialite;
  /** Photos de la spécialité : [0] haut de page, [1..6] galerie, dernière = portrait. */
  ph: string[];
  m: number;
  /** Photos en hauteur de secours (jamais celle d'« À propos ») : gardé pour compatibilité. */
  reserveDuo?: string[];
  couleurs: CouleursPhoto;
  /** Pour le planning de réservation (portrait, famille). */
  jours: string[];
  creneaux: string[];
}

const POLICES = [
  { titre: "Spectral", texte: "Public Sans", url: "Spectral:ital,wght@0,300;0,400;1,300&family=Public+Sans:wght@400;500" },
  { titre: "EB Garamond", texte: "Albert Sans", url: "EB+Garamond:ital,wght@0,400;0,500;1,400&family=Albert+Sans:wght@400;500" },
  { titre: "Petrona", texte: "Onest", url: "Petrona:ital,wght@0,300;0,400;1,300&family=Onest:wght@400;500" },
  { titre: "Newsreader", texte: "Karla", url: "Newsreader:ital,opsz,wght@0,6..72,300..500;1,6..72,300..400&family=Karla:wght@400;500" },
] as const;

function e(texte: string | null | undefined): string {
  return String(texte ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const photo = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const img = (id: string | undefined, w: number, alt: string) =>
  id ? `<img src="${photo(id, w)}" alt="${e(alt)}" loading="lazy" onerror="this.remove()">` : "";
const telHref = (t: string) => `tel:${t.replace(/[^\d+]/g, "")}`;

export function renderPhotographe(d: DonneesPhotographe): string {
  const { c, ph, couleurs: col } = d;
  const m = ((d.m % 4) + 4) % 4;
  const pol = POLICES[m];
  const prestations = c.prestations.slice(0, 4);
  const reserve = d.spe !== "mariage";
  const verbe = reserve ? "Réserver une séance" : "Demander une date";
  const annee = new Date().getFullYear();
  const posHero = d.spe === "portrait" ? "50% 25%" : "50% 40%";
  const portrait = ph[ph.length - 1];
  const zone = enPhrase(c.zone.length ? c.zone : [c.commune]);
  const tarif = `<span class="todo">Votre tarif</span>`;
  const legende = `<p class="legende">Photos d'illustration : vos propres photos prendront leur place.</p>`;
  // Photos de la galerie : toutes sauf le haut de page et le portrait, à leur format d'origine quand la mise en page le permet.
  const galerie = ph.slice(1, -1).slice(0, 6);
  // 1/12 (maquette d'un vidéaste) : une prestation qui parle de format horizontal / paysage / 16:9 → UNE photo horizontale.
  const horizontales = ph.slice(0, -1).filter((id) => !estEnHauteur(id));
  const enLargeur = (x: { titre: string; description: string }) =>
    horizontales.length > 0 && /horizonta|paysage|panoram|16\s?[:/x×]\s?9|grand[- ]angle|[ée]cran large|format large|cin[ée]mascope/i.test(`${x.titre} ${x.description}`);
  const horizontale = (id: string) => (estEnHauteur(id) ? (horizontales.find((x) => x !== portrait) ?? id) : id);

  const nav = `<nav><a href="#prestations">Prestations</a><a href="#galerie">Portfolio</a><a href="#apropos">À propos</a><a href="#reserver">${reserve ? "Réserver" : "Demander une date"}</a><a href="#contact">Contact</a></nav>`;
  const moyens = [
    c.telephone ? `<a href="${telHref(c.telephone)}">${e(c.telephone)}</a>` : "",
    c.email ? `<a href="mailto:${e(c.email)}">${e(c.email)}</a>` : "",
  ].filter(Boolean);
  const demande = (titre: string) => reserve ? `<section id="reserver" class="band resa">
  <div class="resa-txt"><h2>Réserver une séance</h2>
    <p>Choisissez un créneau libre. Ensuite, on prépare la séance ensemble : le lieu, les tenues, ce que vous voulez garder en images.</p></div>
  ${planning(prestations[0]?.titre ?? "Séance", d.jours, d.creneaux)}
</section>` : `<section id="reserver" class="band resa">
  <div class="resa-txt"><h2>${titre}</h2>
    <p>Dites-moi ce que vous imaginez, la date et le lieu qui vous intéressent. Je reviens vers vous pour en parler et préparer la séance ensemble.</p></div>
  <form class="demande" aria-label="Exemple de demande de date" onsubmit="return false">
    <label>Type de séance<select>${prestations.map((x) => `<option>${e(x.titre)}</option>`).join("")}<option>Autre</option></select></label>
    <div class="deux"><label>Date souhaitée<input type="text" placeholder="Une date ou une période"></label><label>Lieu<input type="text" placeholder="${e(c.commune)}, en extérieur…"></label></div>
    <label>Votre projet<textarea rows="3" placeholder="Quelques mots sur ce que vous imaginez"></textarea></label>
    <button type="button" class="btn">Envoyer ma demande</button>
    <p class="note">Formulaire d'exemple : les demandes arriveront directement dans votre boîte mail.</p>
  </form>
</section>`;
  const apropos = (titre: string) => `<section id="apropos" class="band apropos">
  <figure class="portrait"><div>${img(portrait, 800, "Photo d'illustration")}</div><figcaption>Photo d'illustration : votre portrait prendra sa place.</figcaption></figure>
  <div class="ap-txt"><h2>${titre}</h2><p>${e(c.apropos)}</p><p class="ou">Séances à ${e(zone)}.</p></div>
</section>`;
  const contact = (titre: string, phrase: string) => `<!--contact-->
<section id="contact" class="band contact">
  <h2>${titre}</h2>
  <p>${phrase}</p>
  <div class="ct-liens"><a class="btn" href="#reserver">${verbe}</a>${moyens.map((x) => x.replace("<a ", `<a class="btn ghost" `)).join("")}</div>
</section>`;
  const pied = `<footer><span>${e(c.nom)}, ${e(c.metier.toLowerCase())} à ${e(c.commune)}</span><span>© ${annee} · Mentions légales</span></footer>`;

  let corps = "";
  let css = "";
  if (m === 0) {
    // « Journal » : colonne fixe à gauche, photos à leur format d'origine.
    corps = `<div class="j-cadre">
<header>
  <a class="logo" href="#">${e(c.nom)}</a>
  <p class="j-metier">${e(c.metier)} à ${e(c.commune)}</p>
  ${nav}
  <div class="j-bas">${moyens.join("<br>")}</div>
</header>
<main>
<!--principal-->
<section class="j-une">
  <figure class="j-photo">${img(ph[0], 1800, `Photo d'illustration : ${c.metier}`)}</figure>
  <div class="j-texte"><h1>${e(c.accroche)}</h1><p>${e(c.intro)}</p><a class="lien" href="#reserver">${verbe}</a></div>
</section>
<section id="galerie" class="band">
  <div class="j-colonnes">${galerie.map((id, i) => `<figure>${img(id, 900, `Photo d'illustration ${i + 1}`).replace("<img ", "<img ")}</figure>`).join("")}</div>
  ${legende}
</section>
<section id="prestations" class="band">
  <h2>Prestations</h2>
  <div class="j-liste">${prestations.map((x) => `<article><h3>${e(x.titre)}</h3><p>${e(x.description)}</p>${tarif}</article>`).join("")}</div>
</section>
${apropos("Qui je suis")}
${demande("Demander une date")}
${contact("Contact", "Une question, une idée de lieu, une date encore floue : écrivez-moi.")}
${pied}
</main>
</div>`;
    css = `
h1,h2,h3,.logo{font-family:"Spectral",Georgia,serif;font-weight:300;letter-spacing:-.005em}
/* 10/12 : la grille est sur .j-cadre et pas sur body : le bandeau « Ce site m'intéresse » de /m s'insère au début de body et prenait la 1re colonne (page vide). */
.j-cadre{display:grid;grid-template-columns:minmax(220px,19vw) minmax(0,1fr)}
body:has(#dv-interet) .j-cadre>header{top:64px;height:calc(100vh - 64px)}
header{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:34px 28px;border-right:1px solid var(--ligne);background:var(--fond)}
.logo{font-size:26px;line-height:1.1}
.j-metier{margin:0 0 26px;color:var(--doux);font-size:14px}
header nav{flex-direction:column;gap:8px}header nav a{font-size:15px;color:var(--encre)}
.j-bas{margin-top:auto;font-size:13px;color:var(--doux);line-height:1.8}.j-bas a{text-decoration:none}
main{min-width:0}
.j-une{padding:28px 28px 0}
.j-photo{height:min(82vh,820px)}.j-photo img{object-position:var(--pos)}
.j-texte{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:16px 5vw;padding:34px 0 0;align-items:start}
.j-texte h1{font-size:clamp(34px,3.6vw,54px);line-height:1.08}
.j-texte p{margin:6px 0 14px;color:var(--doux);font-size:17px;max-width:30em}
.j-texte .lien{grid-column:2;justify-self:start}
.band{padding-inline:28px}
.j-colonnes{columns:2 300px;column-gap:14px}
.j-colonnes figure{margin:0 0 14px;break-inside:avoid;background:none}
.j-colonnes img{height:auto}
h2{font-size:clamp(32px,3.2vw,46px);margin-bottom:26px}
.j-liste{border-top:1px solid var(--encre)}
.j-liste article{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) auto;gap:8px 4vw;padding:20px 0;border-bottom:1px solid var(--ligne);align-items:baseline}
.j-liste h3{font-size:25px}.j-liste p{margin:0;color:var(--doux)}
@media(max-width:900px){.j-cadre{display:block}header{position:sticky;height:auto;flex-direction:row;flex-wrap:wrap;align-items:baseline;padding:14px 16px;border-right:0;border-bottom:1px solid var(--ligne);z-index:20}
  .j-metier{margin:0}.j-bas{display:none}.j-une,.band{padding-inline:16px}.j-texte{grid-template-columns:1fr}.j-texte .lien{grid-column:1}
  .j-photo{height:62vh}.j-liste article{grid-template-columns:1fr}}`;
  } else if (m === 1) {
    // « Plein cadre » : une grande photo, puis un texte en deux colonnes.
    const g = repartir(galerie, ["large", "haute", "haute", "large", "haute", "haute"]);
    corps = `<div class="pc-haut"><header><a class="logo" href="#">${e(c.nom)}</a>${nav}</header>
<!--principal-->
<section class="pc-une">${img(horizontale(ph[0]), 2200, `Photo d'illustration : ${c.metier}`)}</section></div>
<section class="band pc-texte">
  <h1>${e(c.accroche)}</h1>
  <div><p>${e(c.intro)}</p><a class="lien" href="#reserver">${verbe}</a></div>
</section>
<section id="galerie" class="pc-galerie">
  <figure class="pc-large">${img(g[0], 2000, "Photo d'illustration 1")}</figure>
  <div class="pc-paire"><figure>${img(g[1], 1000, "Photo d'illustration 2")}</figure><figure class="bas">${img(g[2], 1000, "Photo d'illustration 3")}</figure></div>
  <figure class="pc-moyenne">${img(g[3], 1600, "Photo d'illustration 4")}</figure>
  <div class="pc-paire"><figure class="bas">${img(g[4], 1000, "Photo d'illustration 5")}</figure><figure>${img(g[5], 1000, "Photo d'illustration 6")}</figure></div>
  ${legende}
</section>
<section id="prestations" class="band">
  <h2>Prestations</h2>
  <div class="pc-colonnes">${prestations.map((x) => `<article><h3>${e(x.titre)}</h3><p>${e(x.description)}</p>${tarif}</article>`).join("")}</div>
</section>
${apropos("Qui suis-je")}
${demande("Votre séance")}
${contact("Écrivez-moi", "Pour une question ou une idée, je vous réponds personnellement.")}
${pied}`;
    css = `
h1,h2,h3,.logo{font-family:"EB Garamond",Georgia,serif;font-weight:400}
.pc-haut{position:relative}
header{position:absolute;left:0;right:0;top:0;z-index:20;background:transparent;color:#fff}
header.dv-ombre{box-shadow:none}
.logo{font-size:22px}header nav a{color:rgba(255,255,255,.88)}header nav a:hover{color:#fff}
.pc-une{height:100vh;min-height:520px;background:#222}.pc-une img{object-position:var(--pos)}
.pc-texte{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:24px 6vw;align-items:end}
.pc-texte h1{font-size:clamp(38px,4.6vw,68px);line-height:1.05}
.pc-texte p{margin:0 0 18px;color:var(--doux);font-size:18px;max-width:28em}
.pc-galerie{padding:0 max(5vw,16px) clamp(56px,7vw,112px);display:grid;gap:clamp(40px,7vw,110px)}
.pc-large{aspect-ratio:16/9}.pc-moyenne{aspect-ratio:3/2;width:78%;justify-self:end}
.pc-paire{display:grid;grid-template-columns:1fr 1fr;gap:clamp(20px,5vw,80px);align-items:start;width:88%}
.pc-paire figure{aspect-ratio:4/5}.pc-paire .bas{margin-top:clamp(40px,10vw,160px)}
.pc-galerie .legende{margin-top:-20px}
h2{font-size:clamp(34px,3.6vw,52px);margin-bottom:30px}
.pc-colonnes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.pc-colonnes article{padding:4px 24px 0;border-left:1px solid var(--ligne);display:grid;gap:10px;align-content:start}
.pc-colonnes article:first-child{padding-left:0;border-left:0}
.pc-colonnes h3{font-size:24px}.pc-colonnes p{margin:0;color:var(--doux);font-size:16px}
@media(max-width:820px){.pc-une{height:78vh}.pc-texte{grid-template-columns:1fr}.pc-paire,.pc-moyenne{width:100%}
  .pc-colonnes{grid-template-columns:1fr 1fr;gap:28px 0}.pc-colonnes article:nth-child(3){padding-left:0;border-left:0}}`;
  } else if (m === 2) {
    // « Planche » : fond sombre, esprit planche contact.
    const g = repartir(galerie, ["haute", "haute", "haute", "haute", "haute", "haute"]);
    const num = (i: number) => String(i + 12).padStart(2, "0");
    corps = `<header><a class="logo" href="#">${e(c.nom)}</a>${nav}</header>
<!--principal-->
<section class="band pl-une">
  <h1>${e(c.accroche)}</h1>
  <div class="pl-cote"><p>${e(c.intro)}</p><p class="pl-lieu">${e(c.metier)}, ${e(c.commune)}</p><a class="btn" href="#reserver">${verbe}</a></div>
  <figure class="pl-grande">${img(horizontale(ph[0]), 2000, `Photo d'illustration : ${c.metier}`)}</figure>
</section>
<section id="galerie" class="band">
  <div class="pl-planche">${g.map((id, i) => `<figure>${img(id, 700, `Photo d'illustration ${i + 1}`)}<span>${num(i)}</span></figure>`).join("")}</div>
  ${legende}
</section>
<section id="prestations" class="band">
  <h2>Prestations</h2>
  <div class="pl-index">${prestations.map((x, i) => `<article><span class="pl-n">${String.fromCharCode(65 + i)}</span><h3>${e(x.titre)}</h3><p>${e(x.description)}</p>${tarif}</article>`).join("")}</div>
</section>
${apropos("À propos")}
${demande("Demander une date")}
${contact("Contact", "Écrivez-moi pour une question, ou pour une séance qui ne rentre dans aucune case.")}
${pied}`;
    css = `
:root{--fond:#141412;--encre:#ECE9E2;--doux:#A19D94;--ligne:#33322E;--carte:#1C1B19}
h1,h2,h3,.logo{font-family:"Petrona",Georgia,serif;font-weight:300}
.logo{font-size:21px}
.pl-une{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:28px 5vw;align-items:end;padding-bottom:0}
.pl-une h1{font-size:clamp(40px,5.4vw,84px);line-height:1.02}
.pl-cote p{margin:0 0 16px;color:var(--doux);max-width:26em}.pl-lieu{font-size:14px}
.pl-grande{grid-column:1/-1;aspect-ratio:21/9;margin-top:clamp(10px,2vw,24px)}.pl-grande img{object-position:var(--pos)}
.btn{background:var(--encre);border-color:var(--encre);color:var(--fond)}
.pl-planche{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;background:#0B0B0A;padding:6px}
.pl-planche figure{position:relative;aspect-ratio:2/3;background:#222}
.pl-planche span{position:absolute;left:6px;bottom:4px;font-size:11px;color:#E8B04A;font-variant-numeric:tabular-nums;text-shadow:0 1px 2px #000}
h2{font-size:clamp(32px,3.4vw,50px);margin-bottom:28px}
.pl-index{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 5vw}
.pl-index article{display:grid;grid-template-columns:34px minmax(0,1fr);gap:6px 10px;padding:20px 0;border-top:1px solid var(--ligne)}
.pl-n{font-family:"Petrona",serif;font-style:italic;color:var(--doux);font-size:20px;line-height:1.2}
.pl-index h3{font-size:24px}.pl-index p,.pl-index .todo{grid-column:2;margin:0}.pl-index p{color:var(--doux)}
.demande input,.demande select,.demande textarea{background:#1F1E1B;color:var(--encre);border-color:var(--ligne)}
@media(max-width:820px){.pl-une{grid-template-columns:1fr}.pl-grande{aspect-ratio:4/3}.pl-planche{grid-template-columns:repeat(3,minmax(0,1fr))}.pl-index{grid-template-columns:1fr}}`;
  } else {
    // « Éditorial » : magazine, une photo par prestation.
    const g = repartir(galerie, ["haute", "large", "haute", "haute", "haute", "haute"]);
    corps = `<header><a class="logo" href="#">${e(c.nom)}</a>${nav}</header>
<!--principal-->
<section class="band ed-une">
  <div class="ed-txt"><p class="ed-rubrique">${e(c.metier)}, ${e(c.commune)}</p><h1>${e(c.accroche)}</h1><p class="ed-chapo">${e(c.intro)}</p><a class="lien" href="#reserver">${verbe}</a></div>
  <figure class="ed-photo">${img(ph[0], 1400, `Photo d'illustration : ${c.metier}`)}<figcaption>Photo d'illustration.</figcaption></figure>
</section>
<section id="prestations" class="band">
  <h2>Prestations</h2>
  <div class="ed-prest">${prestations.map((x, i) => `<article class="ed-p${i % 2 ? " inv" : ""}">
    <div class="p-photos${enLargeur(x) ? " large" : ""}"><figure>${img(enLargeur(x) ? horizontales[i % horizontales.length] : g[(i + 2) % g.length], 1000, "Photo d'illustration")}</figure></div>
    <div class="ed-pt"><h3>${e(x.titre)}</h3><p>${e(x.description)}</p>${tarif}</div>
  </article>`).join("")}</div>
  ${legende}
</section>
<section id="galerie" class="band">
  <h2>Portfolio</h2>
  <div class="ed-grille">${g.slice(0, 5).map((id, i) => `<figure class="ed-g${i}">${img(id, i === 1 ? 1400 : 800, `Photo d'illustration ${i + 1}`)}</figure>`).join("")}</div>
</section>
${apropos("Derrière l'objectif")}
${demande("Demander une date")}
${contact("Écrivez-moi", "Je réponds moi-même à chaque message.")}
${pied}`;
    css = `
h1,h2,h3,.logo{font-family:"Newsreader",Georgia,serif;font-weight:400;letter-spacing:-.01em}
header{border-bottom:1px solid var(--encre)}.logo{font-size:24px;font-style:italic}
.ed-une{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px 5vw;align-items:center}
.ed-rubrique{margin:0 0 20px;font-size:14px;color:var(--doux);border-top:1px solid var(--encre);padding-top:10px;display:inline-block}
.ed-une h1{font-size:clamp(42px,5.4vw,86px);line-height:1;font-weight:300}
.ed-chapo{font-family:"Newsreader",serif;font-size:21px;line-height:1.45;margin:26px 0 22px;max-width:26em}
.ed-photo{aspect-ratio:4/5;background:none}.ed-photo img{height:calc(100% - 28px);object-position:var(--pos)}
.ed-photo figcaption,.portrait figcaption{font-family:"Newsreader",serif;font-style:italic;font-size:14px;color:var(--doux);margin-top:8px}
h2{font-size:clamp(34px,3.6vw,54px);margin-bottom:34px;padding-top:12px;border-top:1px solid var(--encre)}
.ed-prest{display:grid;gap:clamp(36px,5vw,72px)}
.ed-p{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px 5vw;align-items:center}
.ed-p.inv .p-photos{order:2}
.p-photos figure{aspect-ratio:4/5}.p-photos.large figure{aspect-ratio:16/9}
.ed-pt{max-width:30em}.ed-pt h3{font-size:clamp(28px,2.6vw,38px);margin-bottom:10px}.ed-pt p{color:var(--doux);margin:0 0 14px}
.ed-grille{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.ed-grille figure{aspect-ratio:4/5}.ed-grille .ed-g1{grid-column:span 2;aspect-ratio:auto}
@media(max-width:820px){.ed-une,.ed-p{grid-template-columns:1fr}.ed-p.inv .p-photos{order:0}.ed-grille{grid-template-columns:1fr 1fr}.ed-grille .ed-g1{grid-column:1/-1;aspect-ratio:3/2}}`;
  }

  const base = `
:root{--fond:${col.fond};--encre:${col.encre};--doux:${col.doux};--acc:${col.accent};--acct:${col.accentTexte};--carte:${col.carte};--ligne:${col.ligne};--pos:${posHero}}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:72px}
body{margin:0;background:var(--fond);color:var(--encre);font:17px/1.65 "${pol.texte}",system-ui,sans-serif;overflow-x:clip;-webkit-font-smoothing:antialiased}
img{display:block;width:100%;height:100%;object-fit:cover}
figure{margin:0;overflow:hidden;background:var(--ligne)}
h1,h2,h3{margin:0;line-height:1.1;text-wrap:balance}
a{color:inherit}
header{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px max(5vw,16px);background:var(--fond)}
.logo{text-decoration:none}
nav{display:flex;gap:22px;flex-wrap:wrap}nav a{text-decoration:none;font-size:15px;color:var(--doux)}nav a:hover{color:var(--encre);text-decoration:underline;text-underline-offset:5px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;border-radius:0;background:var(--acc);color:var(--acct);text-decoration:none;border:1px solid var(--acc);font:500 15px/1 "${pol.texte}",sans-serif;cursor:pointer;white-space:nowrap}
.btn:hover{transform:none!important;box-shadow:none!important;filter:brightness(.94)}
.btn.ghost{background:transparent;color:inherit;border-color:currentColor}
.lien{color:inherit;font-weight:500;text-underline-offset:5px}
.band{padding:clamp(56px,7vw,112px) max(5vw,16px)}
.todo{font-size:14px;color:var(--doux);border-bottom:1px dashed currentColor;white-space:nowrap;justify-self:start}
.legende{color:var(--doux);font-size:13px;margin:12px 0 0}
.resa{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:clamp(28px,5vw,80px);align-items:start;border-top:1px solid var(--ligne)}
.resa-txt p{color:var(--doux);max-width:28em}
.demande{display:grid;gap:14px}
.demande label{display:grid;gap:6px;font-size:14px;color:var(--doux)}
.demande .deux{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.demande input,.demande select,.demande textarea{font:inherit;font-size:16px;color:var(--encre);background:transparent;border:0;border-bottom:1px solid var(--encre);border-radius:0;padding:8px 0;width:100%}
.demande textarea{resize:vertical}
.demande .btn{justify-self:start;margin-top:6px}
.demande .note{margin:0;font-size:13px;color:var(--doux)}
.planning{border:1px solid var(--ligne);padding:clamp(14px,2vw,22px)}
.pl-tete{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:14px}
.pl-ex{font-size:12px;border:1px solid var(--ligne);padding:1px 8px;color:var(--doux)}
.planning table{width:100%;border-collapse:collapse;table-layout:fixed}
.planning th{font-size:13px;font-weight:400;color:var(--doux);text-align:left;padding:6px 4px}
.planning thead th:first-child{width:3.2em}.planning td{padding:3px}
.planning button{width:100%;min-height:40px;border:1px solid var(--ligne);background:transparent;color:var(--encre);font:400 14px/1 "${pol.texte}",sans-serif;font-variant-numeric:tabular-nums;cursor:pointer;border-radius:0}
.planning button:hover{border-color:var(--encre)}.planning button.on{background:var(--encre);border-color:var(--encre);color:var(--fond)}
.pris{display:block;text-align:center;font-size:12px;color:var(--doux);text-decoration:line-through;opacity:.7}
.pl-note{font-size:13px;color:var(--doux);margin:12px 0 0}
.apropos{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:clamp(28px,5vw,80px);align-items:center;border-top:1px solid var(--ligne)}
.apropos .portrait{max-width:400px;background:none}.apropos .portrait div{aspect-ratio:4/5;overflow:hidden;background:var(--ligne)}
.apropos .portrait figcaption{font-size:13px;color:var(--doux);margin-top:8px}
.ap-txt{max-width:36em}.ap-txt h2{margin-bottom:20px}.ou{color:var(--doux)}
.contact{border-top:1px solid var(--ligne)}.contact p{color:var(--doux);max-width:32em;margin:0 0 24px}
.ct-liens{display:flex;gap:10px;flex-wrap:wrap}
footer{padding:22px max(5vw,16px);color:var(--doux);font-size:13px;border-top:1px solid var(--ligne);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(max-width:820px){nav{display:none}.resa,.apropos{grid-template-columns:1fr}.demande .deux{grid-template-columns:1fr}.planning th,.planning button{font-size:12px}}
`;

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(c.nom)} · ${e(c.metier)} à ${e(c.commune)}</title>
<meta name="description" content="${e(c.intro)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=${pol.url}&display=swap" rel="stylesheet">
<style>${base}${css}</style></head>
<body>
${corps}
</body></html>`;
}
