// 7/12 : tests de refusClair (refus clair reconnu sans IA). node agents/test-refus.ts
import { refusClair } from "./lib/boite.ts";
const cas: [string, boolean][] = [
  ["Non merci !", true], ["non merci", true], ["Bonjour, ça ne m'intéresse pas. Cordialement", true],
  ["Pas intéressée, merci", true], ["J'ai déjà un site, merci", true], ["Nous ne donnerons pas suite.", true],
  ["Bonjour, oui je suis intéressé, appelez-moi ce soir", false], ["Combien ça coûte ?", false],
  ["Oui pourquoi pas\n\nLe 3 déc. 2026, Ambroise a écrit :\n> répondez simplement « non merci » et je ne vous écrirai plus.", false],
];
let ko = 0;
for (const [t, att] of cas) { const r = refusClair(t); if (r !== att) { ko++; console.log("ÉCHEC", JSON.stringify(t), r); } }
console.log(ko ? `${ko} échec(s)` : `${cas.length} cas OK`); process.exit(ko ? 1 : 0);
