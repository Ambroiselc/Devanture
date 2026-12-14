// 14/12 : tests de santeDuDomaine et du ralenti (boîtes jugées par domaine). node agents/test-sante.ts
import { rythmeBoite, santeDuDomaine, type Sante } from "./lib/rythme-envoi.ts";
const s = (e: number, r: number, p = 0): Sante => ({ envoyes7j: e, rebonds7j: r, plaintes7j: p });
const canaux = new Map([["a.leclerc@devanture-sites.fr", s(125, 4)], ["ambroise@devanture-sites.fr", s(123, 1)], ["x@autre.fr", s(50, 0)], ["resend", s(10, 3)]]);
const premier = new Date("2026-11-01T09:00:00Z"), maintenant = new Date("2026-12-14T09:00:00Z");
let ko = 0;
const verifier = (nom: string, ok: boolean) => { if (!ok) { ko++; console.log("ÉCHEC", nom); } };
const d = santeDuDomaine("a.leclerc@devanture-sites.fr", canaux);
verifier("somme du domaine", d.envoyes7j === 248 && d.rebonds7j === 5);
verifier("autre domaine à part", santeDuDomaine("x@autre.fr", canaux).envoyes7j === 50);
verifier("resend à part", santeDuDomaine("resend", canaux).rebonds7j === 3);
verifier("2 % : pas de ralenti", !rythmeBoite(premier, maintenant, d).ralenti && rythmeBoite(premier, maintenant, d).quota === 25);
verifier("boîte seule à 3,2 % : ralenti", rythmeBoite(premier, maintenant, s(125, 4)).ralenti);
verifier("spam sur le domaine : ralenti", rythmeBoite(premier, maintenant, santeDuDomaine("a.leclerc@devanture-sites.fr",
  new Map([["a.leclerc@devanture-sites.fr", s(125, 0)], ["ambroise@devanture-sites.fr", s(123, 0, 1)]]))).ralenti);
console.log(ko ? `${ko} échec(s)` : "6 cas OK"); process.exit(ko ? 1 : 0);
