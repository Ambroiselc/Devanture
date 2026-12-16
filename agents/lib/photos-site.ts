// Photos du site actuel d'un photographe, pour sa maquette (16/12, décision de Broise).
// Constat du 16/12 : 119 maquettes de photographes et coachs ouvertes, un seul clic « Ce site m'intéresse ». Un photographe
// juge d'abord les photos : une maquette remplie de photos d'illustration ne lui parle pas. Sid reprend donc quelques
// photos de son site actuel (accueil + 3 pages de portfolio au plus), qui restent hébergées chez lui : la maquette les
// affiche avec leur adresse d'origine (rien n'est copié chez nous), et la case « À propos » garde un portrait d'illustration.
// Lecture polie : 4 pages HTML au plus, puis le début de chaque image (64 Ko) pour connaître sa taille.
import { http, USER_AGENT } from "./http.ts";
import { PHOTOS_SITE_MIN } from "./demo-independant.ts";

export interface PhotoDuSite {
  url: string;
  largeur: number;
  hauteur: number;
}

const PHOTOS_SITE_MAX = 12;
const PAGES_MAX = 3;
const CANDIDATES_MAX = 40;

/** Largeur et hauteur lues dans les premiers octets d'un JPEG, PNG, GIF ou WebP (null si autre format ou illisible). */
export function tailleImage(b: Uint8Array): { largeur: number; hauteur: number } | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1];
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u24le = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const u32 = (i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  if (b.length < 30) return null;
  // PNG
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { largeur: u32(16), hauteur: u32(20) };
  // GIF
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { largeur: u16le(6), hauteur: u16le(8) };
  // WebP
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    const type = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (type === "VP8X") return { largeur: u24le(24) + 1, hauteur: u24le(27) + 1 };
    if (type === "VP8 ") return { largeur: u16le(26) & 0x3fff, hauteur: u16le(28) & 0x3fff };
    if (type === "VP8L") {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { largeur: (bits & 0x3fff) + 1, hauteur: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  // JPEG : on parcourt les segments jusqu'au SOFn.
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marque = b[i + 1];
      if (marque === 0xd8 || marque === 0x01 || (marque >= 0xd0 && marque <= 0xd7)) { i += 2; continue; }
      const longueur = u16(i + 2);
      if (marque >= 0xc0 && marque <= 0xcf && marque !== 0xc4 && marque !== 0xc8 && marque !== 0xcc) {
        return { largeur: u16(i + 7), hauteur: u16(i + 5) };
      }
      i += 2 + longueur;
    }
  }
  return null;
}

/** Version plus grande d'une image de plateforme connue (Wix, Squarespace, WordPress), sinon l'adresse telle quelle. */
export function versionGrande(url: string): string {
  // Wix : https://static.wixstatic.com/media/<id>~mv2.jpg/v1/fill/w_300,h_200,.../x.jpg → l'original.
  const wix = url.match(/^(https:\/\/static\.wixstatic\.com\/media\/[^/]+\.(?:jpe?g|png|webp))\/v1\//i);
  if (wix) return wix[1];
  // Squarespace : ?format=300w → 1500w.
  if (/images\.squarespace-cdn\.com/i.test(url)) {
    const u = new URL(url);
    u.searchParams.set("format", "1500w");
    return u.toString();
  }
  // WordPress : image-300x200.jpg → image.jpg (l'original existe toujours à côté).
  return url.replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))(\?.*)?$/i, "$1$2");
}

/** Adresses d'images trouvées dans une page : src, data-src, srcset (la plus grande), og:image, background-image. */
export function extraireImages(html: string, base: string): string[] {
  const vues: string[] = [];
  const ajouter = (brut: string | undefined) => {
    if (!brut) return;
    const t = brut.trim().replace(/&amp;/g, "&");
    if (!t || t.startsWith("data:")) return;
    try {
      const u = new URL(t, base);
      if (u.protocol !== "https:" && u.protocol !== "http:") return;
      u.protocol = "https:";
      const s = versionGrande(u.toString());
      if (/\.(svg|gif|ico)(\?|$)/i.test(s)) return;
      if (/logo|favicon|icon|sprite|avatar|placeholder|loader|spinner|badge|flag|emoji|pixel|tracking|signature|stripe|paypal|cookie/i.test(s)) return;
      if (!vues.includes(s)) vues.push(s);
    } catch {
      /* adresse invalide : ignorée */
    }
  };
  const plusGrande = (srcset: string) => {
    let meilleure: string | undefined;
    let max = -1;
    for (const morceau of srcset.split(",")) {
      const [url, taille] = morceau.trim().split(/\s+/);
      const n = Number.parseFloat(taille ?? "1") * (taille?.endsWith("x") ? 1000 : 1);
      if (url && n > max) { max = n; meilleure = url; }
    }
    return meilleure;
  };
  for (const m of html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi)) ajouter(m[1]);
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const balise = m[0];
    const attr = (nom: string) => balise.match(new RegExp(`\\s${nom}=["']([^"']+)["']`, "i"))?.[1];
    const srcset = attr("srcset") ?? attr("data-srcset");
    ajouter(srcset ? plusGrande(srcset) : undefined);
    ajouter(attr("data-src") ?? attr("data-lazy-src") ?? attr("data-original") ?? attr("src"));
  }
  for (const m of html.matchAll(/background-image\s*:\s*url\((["']?)([^"')]+)\1\)/gi)) ajouter(m[2]);
  return vues;
}

/** Pages de portfolio du même site (galerie, mariage, portrait…), 3 au plus. */
function pagesPortfolio(html: string, base: string): string[] {
  const liens: string[] = [];
  const hoteBase = new URL(base).hostname;
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const [, href, label] = m;
    if (!/portfolio|galerie|gallery|mariage|wedding|portrait|famille|family|naissance|grossesse|couple|book|r[ée]alisations|photos|s[ée]ances?|travaux|work/i.test(`${href} ${label}`)) continue;
    try {
      const u = new URL(href, base);
      u.hash = "";
      if (u.hostname === hoteBase && u.toString() !== base && !liens.includes(u.toString()) && !/\.(jpe?g|png|pdf|webp)$/i.test(u.pathname)) liens.push(u.toString());
    } catch {
      /* lien invalide */
    }
    if (liens.length >= PAGES_MAX) break;
  }
  return liens;
}

async function lireHtml(url: string): Promise<{ html: string; url: string } | null> {
  try {
    const res = await http(url, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, redirect: "follow" }, 10_000);
    if (!res.ok || !(res.headers.get("content-type") ?? "text/html").includes("html")) return null;
    return { html: (await res.text()).slice(0, 800_000), url: res.url || url };
  } catch {
    return null;
  }
}

/** Les 64 premiers Ko d'une image, pour lire sa taille. Null si ce n'est pas une image accessible. */
async function debutImage(url: string): Promise<Uint8Array | null> {
  try {
    const res = await http(url, { headers: { "user-agent": USER_AGENT, accept: "image/*", range: "bytes=0-65535" }, redirect: "follow" }, 10_000);
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/") || !res.body) return null;
    const lecteur = res.body.getReader();
    const morceaux: Uint8Array[] = [];
    let total = 0;
    while (total < 65_536) {
      const { done, value } = await lecteur.read();
      if (done || !value) break;
      morceaux.push(value);
      total += value.length;
    }
    await lecteur.cancel().catch(() => {});
    const out = new Uint8Array(total);
    let i = 0;
    for (const m of morceaux) { out.set(m, i); i += m.length; }
    return out;
  } catch {
    return null;
  }
}

/** Une photo utilisable en grand : au moins 700 px sur le petit côté, pas une bannière ni une bande étroite. */
export function photoUtilisable(t: { largeur: number; hauteur: number }): boolean {
  const petit = Math.min(t.largeur, t.hauteur);
  const ratio = t.largeur / t.hauteur;
  return petit >= 700 && ratio >= 0.55 && ratio <= 2;
}

/**
 * Photos du site actuel, dans l'ordre de la page (souvent les plus belles d'abord). Une horizontale en premier (en-tête).
 * Renvoie [] s'il y en a moins de PHOTOS_SITE_MIN : la maquette garde alors ses photos d'illustration.
 */
export async function photosDuSite(site: string | null): Promise<PhotoDuSite[]> {
  if (!site) return [];
  const accueil = await lireHtml(site);
  if (!accueil) return [];
  const adresses = extraireImages(accueil.html, accueil.url);
  for (const page of pagesPortfolio(accueil.html, accueil.url)) {
    const p = await lireHtml(page);
    if (p) for (const a of extraireImages(p.html, p.url)) if (!adresses.includes(a)) adresses.push(a);
    if (adresses.length >= CANDIDATES_MAX) break;
  }
  const photos: PhotoDuSite[] = [];
  const tailles = new Set<string>();
  for (const url of adresses.slice(0, CANDIDATES_MAX)) {
    const debut = await debutImage(url);
    const t = debut ? tailleImage(debut) : null;
    if (!t || !photoUtilisable(t)) continue;
    // Même image à plusieurs adresses (miniature + originale déjà ramenée à l'originale) : même taille exacte = doublon probable.
    const cle = `${t.largeur}x${t.hauteur}:${url.replace(/[?#].*$/, "").split("/").pop()}`;
    if (tailles.has(cle)) continue;
    tailles.add(cle);
    photos.push({ url, ...t });
    if (photos.length >= PHOTOS_SITE_MAX) break;
  }
  if (photos.length < PHOTOS_SITE_MIN) return [];
  const i = photos.findIndex((p) => p.largeur >= p.hauteur);
  if (i > 0) photos.unshift(...photos.splice(i, 1));
  return photos;
}
