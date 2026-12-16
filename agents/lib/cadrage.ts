// Cadrage des photos d'illustration (27/11, demande de Broise : « fais attention à ce que les photos soient bien cadrées »).
// Chaque photo Unsplash a un point à garder visible (visages, sujet), en % de sa largeur et de sa hauteur. Une seule feuille
// de style (`cssCadrage`) est ajoutée à toutes les maquettes : elle vise les images et les fonds par l'identifiant de la photo
// dans l'adresse, donc elle marche partout (haut de page, galeries, cartes, cadres en image de fond), quel que soit le modèle.
// Vérification : /demo/planche (chaque photo entière, puis recadrée en large, 4:5 et carré avec ce point).
// Une photo absente d'ici reste centrée (50 % 50 %). Ce fichier n'importe rien.

/** Identifiant Unsplash → [x %, y %] du point à garder. */
/** Les photos bien centrées (intérieurs, gros plans, paysages) n'y sont pas : elles restent à 50 % 50 %. */
export const CADRAGE: Record<string, [number, number]> = {
  "1519741497674-611481863552": [50, 45],
  "1622277430358-f4d134452e2e": [50, 42],
  "1769540209420-f137f98194e8": [68, 62],
  "1757647630063-dd5cd82271f3": [55, 58],
  "1758810409996-583f3bad7d51": [55, 40],
  "1617724975854-70b5d0cedb0a": [55, 50],
  "1630526720753-aa4e71acf67d": [55, 38],
  "1519741196428-6a2175fa2557": [50, 45],
  "1602255680702-c47261041a97": [45, 38],
  "1685873875056-bb96de15555c": [55, 42],
  "1561524891-8e08ab8569f3": [55, 22],
  "1559734840-f9509ee5677f": [50, 62],
  "1542037104857-ffbb0b9155fb": [52, 18],
  "1529518152792-d08317b26e22": [50, 62],
  "1685873875872-ecd77ba5a2b0": [55, 42],
  "1573496358961-3c82861ab8f4": [50, 35],
  "1573497019940-1c28c88b4f3e": [50, 33],
  "1560250097-0b93528c311a": [50, 25],
  "1781888681811-332968760c2a": [50, 22],
  "1500648767791-00dcc994a43e": [50, 30],
  "1573496359142-b8d87734a5a2": [55, 28],
  "1568602471122-7832951cc4c5": [52, 40],
  "1685760259914-ee8d2c92d2e0": [50, 22],
  "1494790108377-be9c29b29330": [50, 30],
  "1775850576250-d4296a7af153": [55, 55],
  "1759476532444-fa17a7131941": [50, 40],
  "1746003625470-8dde780622f8": [45, 55],
  "1542354771-435b9f200e57": [45, 50],
  "1759300642211-4e81a270a358": [50, 40],
  "1759300642338-c5c7cd576a22": [50, 40],
  "1552674605-db6ffd4facb5": [55, 50],
  "1502904550040-7534597429ae": [70, 35],
  "1634921363975-46fa99024422": [50, 47],
  "1607962837359-5e7e89f86776": [55, 45],
  "1571008887538-b36bb32f4571": [45, 40],
  "1761035005546-62b8018b212a": [65, 22],
  "1758274535230-3641d0632878": [45, 55],
  "1506126613408-eca07ce68773": [50, 35],
  "1544367567-0f2fcb009e0b": [50, 45],
  "1787647089633-37e49ee2e054": [55, 45],
  "1588286840104-8957b019727f": [50, 50],
  "1758273241078-8eec353836be": [50, 32],
  "1616740793717-0aca29b92221": [55, 45],
  "1461468611824-46457c0e11fd": [62, 50],
  "1642086545847-7b7c16631fa9": [40, 35],
  "1526779259212-939e64788e3c": [45, 40],
  "1676210134188-4c05dd172f89": [60, 45],
  "1749532125405-70950966b0e5": [50, 45],
  "1676210133055-eab6ef033ce3": [55, 30],
  "1621905251189-08b45d6a269e": [40, 30],
  "1660330589693-99889d60181e": [50, 35],
  "1758101755915-462eddc23f57": [45, 55],
  "1635424824849-1b09bdcc55b1": [45, 35],
  "1763665814538-8ba04597286c": [50, 45],
  "1632759145351-1d592919f522": [55, 12],
  "1717281234297-3def5ae3eee1": [50, 25],
  "1652829069834-2c05031199c5": [50, 55],
  "1688372199140-cade7ae820fe": [50, 35],
  "1595844730298-b960ff98fee0": [50, 45],
  "1779031242515-205111711b23": [50, 50],
  "1572739275114-ec3764ba1477": [55, 50],
  "1704005445445-2747074be8ac": [50, 60],
  "1701850009190-2859ba2aeea6": [55, 45],
  "1673865641469-34498379d8af": [58, 35],
  "1523413307857-ef24c53571ae": [65, 60],
  "1523413363574-c30aa1c2a516": [60, 62],
  "1768839725085-829e6ac7ac26": [45, 55],
  "1770838773417-08b18661c62f": [45, 65],
  "1776860150305-108ed577d7d4": [55, 50],
  "1734079692160-fcbe4be6ab96": [45, 40],
  "1734079692079-aae7e24a7035": [50, 55],
  "1734303023491-db8037a21f09": [40, 50],
  "1607400201889-565b1ee75f8e": [55, 50],
  "1752852381113-7d93abc9d7ea": [50, 40],
  "1624397640148-949b1732bb0a": [35, 50],
  "1655300256335-beef51a914fe": [55, 40],
  "1635961134620-5da36ab4ad72": [45, 55],
  "1587582423116-ec07293f0395": [45, 40],
  "1768321913920-d3ac011e0683": [50, 60],
  "1768321918210-a775e4c88f08": [50, 55],
  "1542013936693-884638332954": [45, 45],
  "1761758674188-2b8e4c89c5e2": [50, 45],
  "1635424709845-3a85ad5e1f5e": [50, 35],
  "1643225523483-e2c434191bba": [55, 45],
  "1633759593085-1eaeb724fc88": [50, 40],
  "1763665814605-a6489a3bf2a0": [60, 30],
  "1554995207-c18c203602cb": [50, 55],
  "1786204697642-328c597b6f05": [45, 30],
  "1544164560-adac3045edb2": [45, 50],
  "1561297331-a9c00b9c2c44": [45, 35],
  "1773430272653-375174373c4f": [55, 58],
  "1562259929-b4e1fd3aef09": [55, 50],
  "1774931363306-5a896cd4dd02": [50, 45],
  "1617720356637-6264c1c0b4bb": [60, 40],
  "1758832505443-26bfecea4669": [50, 30],
  "1782805153002-96e099970a9d": [50, 60],
  "1733431774078-692252a6605e": [50, 55],
  "1718203862467-c33159fdc504": [45, 50],
  "1776860150250-757406c52438": [60, 45],
  "1784293449032-200db587788c": [50, 55],
  "1783451439661-152793447cbf": [50, 55],
  "1668120089662-42642838cfef": [50, 60],
  "1778869290979-6f09567a0eee": [50, 55],
  "1776604336398-decfacdc7c07": [50, 45],
  "1613665813446-82a78c468a1d": [50, 55],
  "1754329717646-8101c55a4b43": [50, 45],
  "1603283297903-81277ca7ce8f": [50, 40],
  "1772442198624-4fc4d7281e89": [55, 35],
};

export function pointDe(id: string): [number, number] {
  return CADRAGE[id] ?? [50, 50];
}

/** Feuille de style à mettre dans le <head> de chaque maquette. */
export function cssCadrage(): string {
  return Object.entries(CADRAGE).map(([id, [x, y]]) =>
    `img[src*="photo-${id}"]{object-position:${x}% ${y}%!important}[style*="photo-${id}"]{background-position:${x}% ${y}%!important}`).join("\n");
}

/** Ajoute la feuille de style de cadrage juste avant </head>. */
export function avecCadrage(html: string): string {
  const css = cssCadrage();
  return css && html.includes("</head>") ? html.replace("</head>", `<style id="cadrage">${css}</style></head>`) : html;
}

/**
 * Photos prises EN HAUTEUR (27/11 midi, demande de Broise : dans la galerie « famille », deux photos en hauteur tombaient
 * dans les cases très larges → têtes coupées / rien de visible). Les autres photos des indépendants sont à l'horizontale.
 * Une case large doit recevoir une photo horizontale, une case haute une photo en hauteur : voir `repartir`.
 */
export const EN_HAUTEUR = new Set<string>([
  // mariage
  "1622277430358-f4d134452e2e", "1757647630063-dd5cd82271f3", "1617724975854-70b5d0cedb0a", "1630526720753-aa4e71acf67d",
  "1519741196428-6a2175fa2557",
  // famille
  "1602255680702-c47261041a97", "1685873875056-bb96de15555c", "1559734840-f9509ee5677f", "1529518152792-d08317b26e22",
  "1685873875872-ecd77ba5a2b0", "1573496358961-3c82861ab8f4",
  // portrait
  "1573497019940-1c28c88b4f3e", "1560250097-0b93528c311a", "1781888681811-332968760c2a", "1500648767791-00dcc994a43e",
  "1573496359142-b8d87734a5a2", "1685760259914-ee8d2c92d2e0", "1494790108377-be9c29b29330",
  // coachs
  "1759476532444-fa17a7131941", "1542354771-435b9f200e57", "1634921363975-46fa99024422", "1761035005546-62b8018b212a",
  "1506126613408-eca07ce68773", "1616740793717-0aca29b92221", "1642086545847-7b7c16631fa9",
]);

/** En hauteur : une photo d'illustration de la liste ci-dessus, ou une photo d'un client (site définitif, 27/11) dont
 *  le repère porte « H » (« reelH3 » : voir site-independant.ts). */
export const estEnHauteur = (id: string) => EN_HAUTEUR.has(id) || /^(reel|site)H\d+$/.test(id); // siteH : photo du site actuel (16/12)

export type FormeCase = "large" | "haute" | "libre";

/**
 * Place les photos dans des cases de formes données : d'abord les cases larges (photos horizontales en priorité),
 * puis les hautes (photos en hauteur en priorité), puis les libres ; l'ordre d'origine est gardé autant que possible.
 * Rend une photo par case (en reprenant depuis le début s'il y a plus de cases que de photos).
 */
export function repartir(ids: string[], formes: FormeCase[]): string[] {
  if (!ids.length) return formes.map(() => "");
  const reste = [...ids];
  const res: string[] = new Array(formes.length).fill("");
  const prendre = (veut: (id: string) => boolean) => {
    const i = reste.findIndex(veut);
    return reste.splice(i >= 0 ? i : 0, 1)[0];
  };
  for (const forme of ["large", "haute", "libre"] as const) {
    formes.forEach((f, k) => {
      if (f !== forme || !reste.length) return;
      res[k] = forme === "large" ? prendre((id) => !estEnHauteur(id)) : forme === "haute" ? prendre((id) => estEnHauteur(id)) : prendre(() => true);
    });
  }
  return res.map((id, k) => id || ids[k % ids.length]);
}

/** Pour une case large qui n'a reçu qu'une photo en hauteur : une seconde photo en hauteur à mettre à côté
 *  (prise parmi `reserve`, en évitant celles déjà affichées), ou null si la photo est horizontale. */
export function secondePhoto(id: string, dejaPrises: string[], reserve: string[]): string | null {
  if (!estEnHauteur(id)) return null;
  return reserve.find((x) => estEnHauteur(x) && !dejaPrises.includes(x)) ?? reserve.find((x) => estEnHauteur(x) && x !== id) ?? null;
}
