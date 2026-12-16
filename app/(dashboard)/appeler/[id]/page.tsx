// Fiche d'appel personnalisée d'un artisan (24/11) : qui il est, ce qu'il a regardé, et un script d'appel écrit pour lui
// (nom, métier, prestations et zone de sa maquette, site actuel, offre en cours), les réponses aux objections, le message
// de répondeur, puis le résultat de l'appel (app/appel-actions.ts). Offre : agents/lib/redaction-reponse.ts et paiement.ts.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Lien from "@/components/lien";
import { Badge, PageHeader, Panel } from "@/components/ui";
import { VisitesMaquette } from "@/components/visites-maquette";
import { noterAppel } from "@/app/appel-actions";
import { CONTENU_INDEPENDANT, OFFRE_LANCEMENT_JUSQU_AU, OFFRE_LANCEMENT_OUVERTE, PHRASE_PRIX_INDEPENDANT, PRIX_INDEPENDANT } from "@/agents/lib/paiement";
import { aAppeler, dateAppel, lignesAppel, telAffiche, telLien, type AAppeler } from "@/lib/a-appeler";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatDate, formatSecondes } from "@/lib/format";
import { estIndependant } from "@/agents/lib/cible";
import { ReponseAppel } from "@/components/reponse-appel";
import { Copier } from "@/components/copier";
import { appelsAvecCompteRendu, FORMULAIRE_APPEL } from "@/lib/compte-rendu";

export const metadata: Metadata = { title: "Script d'appel" };

const messages: Record<string, string> = {
  note: "Résultat de l'appel enregistré.",
  demo: "Mode démo : rien n'est enregistré.",
  acces: "Ton compte n'a pas les droits d'administrateur.",
  resultat: "Choisis d'abord le résultat de l'appel.",
  echec: "L'enregistrement a échoué. Réessaie dans un instant.",
};

/** Une réplique à dire (en gros), avec une consigne facultative en dessous. */
function Dire({ children, aide }: { children: ReactNode; aide?: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="rounded-lg border-l-4 border-shop bg-shop-soft/50 px-3 py-2 text-[15px] leading-relaxed">« {children} »</p>
      {aide && <p className="px-1 text-sm text-muted">{aide}</p>}
    </div>
  );
}

function Etape({ n, titre, children }: { n: number; titre: string; children: ReactNode }) {
  return (
    <section className="space-y-2 px-4 py-4 sm:px-5">
      <h3 className="font-semibold"><span className="mr-2 text-shop">{n}.</span>{titre}</h3>
      {children}
    </section>
  );
}

function Objection({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group px-4 py-3 sm:px-5">
      <summary className="cursor-pointer font-medium">« {q} »</summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  );
}

/** « le 18 novembre » (date courte, sans l'heure). */
function jour(iso: string | null | undefined): string {
  if (!iso) return "il y a quelques jours";
  return "le " + new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long" }).format(new Date(iso));
}

/** « de Lille », « d'Aire-sur-la-Lys ». */
function de(ville: string): string {
  return /^[aeiouyhâéèêîôAEIOUYHÂÉÈÊÎÔ]/.test(ville) ? `d'${ville}` : `de ${ville}`;
}

/**
 * 25/11 (demande de Broise : « prends en compte que je les ai déjà appelés et laissé un message ») : ce que les notes
 * disent des appels déjà faits. `messagerie` = la 1re ligne « Messagerie » (le message laissé : on n'en laisse qu'un) ;
 * `rappel` = le dernier appel est un « À rappeler » (on s'est parlé : on le rappelle comme convenu, pas « je vous ai
 * laissé un message »).
 */
function contexteAppels(notes: string | null) {
  const appels = lignesAppel(notes);
  const dernier = appels[appels.length - 1] ?? null;
  return {
    appels,
    messagerie: appels.find((l) => /\] Messagerie/.test(l)) ?? null,
    rappel: dernier && /\] À rappeler/.test(dernier) ? dernier : null,
  };
}

/** « [Appel 25/11 10:12] Messagerie… » → « 25/11 10:12 ». */
const quandAppel = (ligne: string) => ligne.replace(/^\[Appel ([^\]]*)\].*$/, "$1");

function liste(mots: string[]): string {
  return mots.length <= 1 ? mots.join("") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`;
}

function Script({ a }: { a: AAppeler }) {
  const metier = (a.metier ?? "artisan").toLowerCase();
  const premier = a.envois.find((e) => e.type !== "relance");
  const relance = a.envois.find((e) => e.type === "relance");
  const services = a.services.map((s) => s.toLowerCase());
  const autres = a.zone.filter((c) => c && c !== a.ville).slice(0, 3);
  const site = a.siteActuel?.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const indep = estIndependant(a.metier);
  // 16/12 (décision de Broise) : photographes et coachs = formule Indépendant seule, sans tarif de lancement.
  const lancement = OFFRE_LANCEMENT_OUVERTE && !indep;
  const { messagerie, rappel } = contexteAppels(a.notes);
  const emailEnvoye = <>{jour(premier?.sent_at)} par e-mail une maquette de site faite pour vous{relance ? ", puis un petit rappel" : ""}</>;

  return (
    <Panel title="Script d'appel">
      <div className="divide-y divide-line">
        <Etape n={1} titre="Se présenter (10 secondes)">
          <Dire aide={<>
            Parle lentement, souris. S&apos;il est sur un chantier ou au volant : demande quand rappeler, note-le et raccroche.
            {rappel && <> Tu lui avais dit que tu le rappellerais ({quandAppel(rappel)}) : relis la note de l&apos;appel et reprends le jour ou l&apos;heure convenus.</>}
            {!rappel && messagerie && <> Tu as déjà laissé un message sur sa messagerie ({quandAppel(messagerie)}) : ne le répète pas, et s&apos;il ne décroche pas, raccroche sans en laisser un 2<sup>e</sup>.</>}
          </>}>
            Bonjour, je suis bien chez {a.nom} ? Je suis Ambroise Le Clerc, de Devanture : je fais des sites internet pour les artisans.{" "}
            {rappel
              ? <>On s&apos;est parlé {jour(dateAppel(rappel))} : je vous rappelle comme prévu, au sujet de la maquette de site que je vous ai envoyée {emailEnvoye}. </>
              : messagerie
                ? <>Je vous ai laissé un message {jour(dateAppel(messagerie))}, et je vous ai envoyé {emailEnvoye}. </>
                : <>Je vous ai envoyé {emailEnvoye}. </>}
            Je vous dérange deux minutes ?
          </Dire>
        </Etape>

        <Etape n={2} titre="Lui faire parler de la maquette">
          <Dire aide="Ne dis jamais que tu as vu qu'il l'avait ouverte : demande simplement. Puis tais-toi et écoute, c'est le plus important de l'appel.">
            Vous avez peut-être eu l&apos;occasion d&apos;y jeter un œil ? Qu&apos;est-ce que vous en avez pensé ?
          </Dire>
          <ReponseAppel prospectId={a.prospectId} question="Ce qu'il pense de la maquette" />
          <p className="text-sm font-medium">S&apos;il l&apos;a regardée :</p>
          <Dire aide="Ouvre sa maquette dans un onglet pendant l'appel (lien en haut de page) pour parler de la même chose que lui.">
            {services.length
              ? <>J&apos;ai mis en avant {liste(services)}{a.ville ? <>, et votre zone autour {de(a.ville)}{autres.length ? <> : {liste(autres)}</> : null}</> : null}. </>
              : <>J&apos;ai mis en avant vos prestations de {metier}{a.ville ? <> autour {de(a.ville)}</> : null}. </>}
            Les photos sont des photos d&apos;illustration : sur le vrai site, ce seraient les vôtres. Il y a des choses que vous changeriez ?
          </Dire>
          <ReponseAppel prospectId={a.prospectId} question="Ce qu'il changerait" />
          <p className="text-sm font-medium">S&apos;il ne l&apos;a pas vue (ou ne s&apos;en souvient pas) :</p>
          <Dire aide="Puis renvoie-lui l'e-mail (lien « Voir l'e-mail » en haut) et propose de le rappeler dans deux jours.">
            Pas de souci, ça passe vite dans les e-mails. Je vous la renvoie tout de suite : c&apos;est gratuit et sans engagement, c&apos;est juste pour vous montrer ce que ça donnerait.
          </Dire>
        </Etape>

        <Etape n={3} titre="Comprendre son besoin">
          <Dire>Aujourd&apos;hui, vos nouveaux clients vous trouvent comment ? Plutôt le bouche-à-oreille, ou aussi par Google ?</Dire>
          <ReponseAppel prospectId={a.prospectId} question="Comment ses clients le trouvent" />
          {site
            ? <Dire aide={<>Il a déjà un site : <a href={a.siteActuel!} target="_blank" rel="noopener" className="text-shop hover:underline">{site}</a>. Regarde-le avant d&apos;appeler pour voir ce que la maquette fait de mieux.</>}>
                J&apos;ai vu que vous aviez déjà {site}. Il vous amène des demandes ? Vous pouvez le modifier facilement ?
              </Dire>
            : <Dire>Vous n&apos;avez pas encore de site : c&apos;est un choix, ou c&apos;est surtout le temps qui manque ?</Dire>}
          <ReponseAppel prospectId={a.prospectId} question="Son site actuel, ou pourquoi il n'en a pas" />
        </Etape>

        <Etape n={4} titre="Présenter l'offre (seulement s'il est réceptif)">
          {indep ? (
            <Dire aide="Une seule formule pour les photographes et les coachs : pas d'Essentiel, pas de Pro, pas de tarif de lancement.">
              C&apos;est très simple : {CONTENU_INDEPENDANT}. C&apos;est {PHRASE_PRIX_INDEPENDANT}, souvent le prix d&apos;un abonnement Wix,
              sauf que le site est fait pour vous et que je m&apos;occupe de tout. Le nom de domaine est à votre nom.
            </Dire>
          ) : (
          <Dire aide={<>Seulement si on te le demande, la formule Pro : jusqu&apos;à 5 pages, fiche Google suivie, 2 modifications par mois, {lancement ? "345 € au lieu de 690 €" : "690 €"} puis 39 €/mois (ou 0 € de départ et 99 €/mois sur 12 mois).</>}>
            Le plus simple, c&apos;est la formule Essentiel : votre site complet avec un bouton d&apos;appel, un formulaire de demande de devis,
            vos photos de chantiers, et je vous crée votre fiche Google.{" "}
            {lancement
              ? <>En ce moment j&apos;ai un tarif de lancement, jusqu&apos;au {OFFRE_LANCEMENT_JUSQU_AU} : la création est à 195 € au lieu de 390, </>
              : <>C&apos;est 390 € de création, </>}
            puis 19 € par mois, sans engagement. Et si vous préférez ne rien avancer, c&apos;est 0 € de départ et 55 € par mois pendant un an.
            Le nom de domaine est à votre nom.
            {lancement ? <> En échange du tarif de lancement, je vous demande juste de pouvoir montrer votre site en exemple.</> : null}
          </Dire>
          )}
          <ReponseAppel prospectId={a.prospectId} question="Sa réaction à l'offre et aux prix" />
        </Etape>

        <Etape n={5} titre="Conclure : une seule prochaine étape">
          <Dire aide="Après l'appel : coche « Intéressé » en bas de page, puis réponds-lui depuis la boîte mail (fil de son e-mail) avec le récapitulatif et le lien de paiement de la formule choisie (carte « Liens de paiement » de la page Inès).">
            Si ça vous va, je vous envoie un e-mail avec le récapitulatif et ce qu&apos;il me faut pour démarrer : quelques photos de vos chantiers,
            votre logo si vous en avez un, et vos horaires. Je mets le site en ligne seulement une fois que vous l&apos;avez validé. Ça vous va ?
          </Dire>
          <Dire aide="S'il hésite encore : propose un jour précis pour le rappeler, et note-le en bas (« À rappeler »).">
            Je vous propose d&apos;y réfléchir tranquillement, et je vous rappelle en fin de semaine ?
          </Dire>
          <ReponseAppel prospectId={a.prospectId} question="Prochaine étape convenue" placeholder="Ex. : d'accord pour le récapitulatif, rappel vendredi soir…" />
        </Etape>
      </div>
    </Panel>
  );
}

function Objections({ a }: { a: AAppeler }) {
  const indep = estIndependant(a.metier);
  return (
    <Panel title="S'il dit…">
      <div className="divide-y divide-line">
        <Objection q="Je me méfie, on m'a déjà fait le coup">
          <Dire aide="C'est l'objection la plus probable : beaucoup d'artisans ont signé des contrats de location de site sur 4 ans. Rassure par les faits.">
            Je comprends, il y a eu beaucoup d&apos;abus. Chez moi il n&apos;y a pas de contrat de location : c&apos;est sans engagement, vous arrêtez quand vous voulez.
            Le nom de domaine est à votre nom, et si vous arrêtez je vous le transfère gratuitement. Et vous voyez la maquette avant de payer quoi que ce soit.
          </Dire>
        </Objection>
        <Objection q="C'est combien ?">
          {indep ? (
            <Dire aide="Réponds franchement et tout de suite : esquiver le prix renforce la méfiance.">
              {PRIX_INDEPENDANT} € par mois, tout compris : la création, la réservation en ligne, le nom de domaine, l&apos;hébergement et une modification par mois.
              Rien à payer au départ, et c&apos;est sans engagement.
            </Dire>
          ) : (
          <Dire aide="Réponds franchement et tout de suite : esquiver le prix renforce la méfiance.">
            Formule Essentiel : {OFFRE_LANCEMENT_OUVERTE ? `195 € de création au lieu de 390, c'est mon tarif de lancement jusqu'au ${OFFRE_LANCEMENT_JUSQU_AU}` : "390 € de création"}, puis 19 € par mois sans engagement.
            Ou 0 € de départ et 55 € par mois pendant un an.
          </Dire>
          )}
        </Objection>
        <Objection q="Vous avez d'autres clients ? Je peux voir des sites que vous avez faits ?">
          <Dire aide="Ne mens jamais et n'invente aucun client : dis-le avec assurance, sans t'excuser. Ta preuve, c'est sa maquette : elle est déjà faite pour lui.">
            Je lance Devanture en ce moment{OFFRE_LANCEMENT_OUVERTE ? <>, c&apos;est d&apos;ailleurs pour ça que j&apos;ai ce tarif de lancement jusqu&apos;au {OFFRE_LANCEMENT_JUSQU_AU}</> : null}.
            Mais le mieux, c&apos;est que vous avez déjà vu le travail : la maquette que je vous ai envoyée, je l&apos;ai faite pour vous.
            Et le site n&apos;est mis en ligne qu&apos;une fois que vous l&apos;avez validé.
          </Dire>
        </Objection>
        <Objection q="J'ai assez de travail, pas besoin">
          <Dire aide="Ne force pas. Le but est qu'il garde une bonne image : il reviendra peut-être plus tard.">
            Tant mieux ! Un site sert aussi à choisir ses chantiers : les clients voient vos réalisations et votre zone avant d&apos;appeler,
            donc vous recevez moins de demandes qui ne vous intéressent pas. Mais je comprends, je vous laisse la maquette : si un jour ça vous dit, répondez simplement à l&apos;e-mail.
          </Dire>
        </Objection>
        <Objection q={a.siteActuel ? "J'ai déjà un site" : "Je suis sur Facebook, ça suffit"}>
          <Dire>
            {a.siteActuel
              ? <>Oui, j&apos;ai vu. La différence, c&apos;est que je m&apos;occupe de tout, y compris la fiche Google et les modifications chaque mois : vous n&apos;avez rien à gérer. Vous voulez que je vous dise ce que je changerais sur le vôtre ?</>
              : <>Facebook, c&apos;est bien pour ceux qui vous connaissent déjà. Quand quelqu&apos;un cherche un {(a.metier ?? "artisan").toLowerCase()} {a.ville ? <>à {a.ville}</> : <>près de chez lui</>} sur Google, il tombe sur des sites et des fiches Google, pas sur Facebook.</>}
          </Dire>
        </Objection>
        <Objection q="Envoyez-moi un e-mail">
          <Dire aide="Ça peut être une façon polie de raccrocher : demande ce qu'il veut y trouver pour qu'il le lise vraiment.">
            Bien sûr. Qu&apos;est-ce qui vous serait le plus utile : les prix, ou ce qu&apos;il me faudrait de votre part pour démarrer ?
          </Dire>
        </Objection>
        <Objection q="Je dois en parler à ma femme / à mon associé">
          <Dire>Bien sûr. Je vous envoie la maquette et les prix par e-mail pour que vous puissiez lui montrer, et je vous rappelle quel jour ?</Dire>
        </Objection>
        <Objection q="Ne m'appelez plus / ne m'écrivez plus">
          <Dire aide={<>Ensuite : coche « Pas intéressé » et ajoute son adresse sur la <Lien href="/opposition" className="text-shop hover:underline">liste d&apos;opposition</Lien> (plus aucun e-mail).</>}>
            Entendu, je ne vous recontacterai plus. Bonne journée !
          </Dire>
        </Objection>
        <div className="px-4 py-3 sm:px-5">
          <ReponseAppel prospectId={a.prospectId} question="Ses questions et objections" />
        </div>
      </div>
    </Panel>
  );
}


/** Un message de l'échange par e-mail avec le prospect (30/11 : fiche des intéressés). */
interface MessageFil {
  direction: "entrant" | "sortant"; from_name: string | null; body_text: string; summary: string | null;
  quand: string; status: string;
}

/** Le texte écrit par la personne, sans la citation de notre message (« Le ven. 27 nov. … a écrit : »). */
function sansCitation(texte: string): string {
  // La ligne « Le ven. 27 nov. 2026 à 12:48, Ambroise <…> a écrit : » est souvent coupée en deux par la messagerie.
  const coupe = texte.split(/\n\s*(?:Le\s[\s\S]{5,250}?a\s+écrit\s*:|On\s[\s\S]{5,250}?wrote\s*:|-{2,}\s*Message d'origine|De\s*:\s)/)[0];
  return coupe.split("\n").filter((l) => !/^\s*>/.test(l)).join("\n").trim().slice(0, 600);
}

/** Prénom : 1er mot du nom affiché de ses e-mails (« Remi Dutilleul » → « Rémi » si le nom du prospect l'écrit avec l'accent). */
function prenomDe(fil: MessageFil[], nom: string): string | null {
  const brut = fil.find((m) => m.direction === "entrant" && m.from_name)?.from_name?.trim().split(/\s+/)[0];
  if (!brut || brut.length < 2 || /@/.test(brut)) return null;
  const sansAccent = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const dansNom = nom.split(/[\s\-–,]+/).find((m) => sansAccent(m) === sansAccent(brut));
  const p = dansNom ?? brut;
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
}

/**
 * Ce que l'échange dit déjà : formule regardée, appel demandé, et (15/12, demande de Broise : « on n'a absolument pas
 * parlé des tarifs », alors que la fiche disait « je vous les ai envoyés ») si les tarifs ont VRAIMENT été donnés par
 * e-mail (`tarifsEnvoyes` : un de nos messages partis cite un prix ou une formule) ou demandés (`tarifsDemandes`).
 */
function lireFil(fil: MessageFil[]) {
  const lui = fil.filter((m) => m.direction === "entrant").map((m) => sansCitation(m.body_text)).join("\n");
  const nous = fil.filter((m) => m.direction === "sortant" && m.status === "envoye").map((m) => sansCitation(m.body_text)).join("\n");
  const formule = /\b(345|pro)\b/i.test(lui) ? "Pro" : /\b(195|390|essentiel|19\s?(?:€|e|euros?))\b/i.test(lui) ? "Essentiel" : null;
  return {
    formule,
    appel: /appel|t[ée]l[ée]phon|s'appeler/i.test(lui),
    tarifsEnvoyes: /\d\s?(?:€|euros?)|\bformule (?:essentiel|pro)\b/i.test(nous),
    tarifsDemandes: /tarif|\bprix\b|combien|co[uû]te?\b|budget/i.test(lui),
  };
}

function EchangeEmails({ fil }: { fil: MessageFil[] }) {
  if (!fil.length) return null;
  return (
    <Panel title="Votre échange par e-mail (à relire avant d'appeler)">
      <ul className="divide-y divide-line text-sm">
        {fil.map((m, i) => (
          <li key={i} className="space-y-1 px-4 py-3 sm:px-5">
            <p className="text-xs text-muted">
              {m.direction === "entrant" ? <span className="font-semibold text-[var(--fg,inherit)]">Lui</span> : <span className="font-semibold">Toi</span>}
              {" · "}{formatDate(m.quand)}{m.direction === "sortant" && m.status !== "envoye" ? ` · ${m.status}` : ""}
            </p>
            {m.direction === "entrant"
              ? <p className="whitespace-pre-line">« {sansCitation(m.body_text)} »</p>
              : <p className="text-muted">{m.summary ?? sansCitation(m.body_text).slice(0, 220)}</p>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/**
 * 30/11 (demande de Broise, avant l'appel de Rémi) : script pour quelqu'un qui a DÉJÀ répondu et est intéressé (il a
 * demandé l'appel). Pas de présentation à froid : on reprend l'échange, on comprend son activité, on choisit la formule
 * et on obtient une seule chose, son accord pour recevoir le lien de paiement. Version photographe / coach (réservation
 * en ligne, séances, galeries) ou artisan.
 */
/**
 * 3/12 (demande de Broise, appel de Rémi) : deux versions de la fiche « chaude ». « reponse » = il a accepté le créneau
 * proposé, il attend l'appel ; « spontane » = il n'a pas répondu à la proposition d'appel mais avait dit qu'un appel le
 * soir lui allait : on demande d'abord s'il a 5 minutes, et sans réponse, message court puis SMS / e-mail avec 2 créneaux.
 * Choix par le bouton en haut de la fiche (?version=…), « reponse » par défaut.
 */
type Version = "reponse" | "spontane";

/** Les 2 prochains soirs ouvrables (hors dimanche), à proposer : « demain vendredi », « lundi ». */
function deuxSoirs(): [string, string] {
  const jours: string[] = [];
  const nomJour = (d: Date) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long" }).format(d);
  for (let i = 1; jours.length < 2 && i < 5; i++) {
    const d = new Date(Date.now() + i * 86_400_000);
    if (nomJour(d) === "dimanche") continue;
    jours.push(i === 1 ? `demain ${nomJour(d)}` : nomJour(d));
  }
  return [jours[0], jours[1]];
}

/** « pour la maquette avec la réservation en ligne » (photographe / coach) ou « pour la maquette de votre site ». */
function sujetAppel(a: AAppeler): string {
  return estIndependant(a.metier) ? "pour la maquette avec la réservation en ligne" : "pour la maquette de votre site";
}

function ChoixVersion({ version }: { version: Version }) {
  const bouton = (v: Version, texte: string) => (
    <Lien href={`?version=${v}`} aria-current={version === v ? "page" : undefined}
      className={`rounded-lg px-3 py-2 text-sm font-semibold ${version === v ? "bg-shop text-white dark:text-[var(--paper)]" : "text-shop hover:bg-shop-soft"}`}>
      {texte}
    </Lien>
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted">Version de la fiche :</span>
      <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1">
        {bouton("reponse", "✅ Il a accepté mon créneau")}
        {bouton("spontane", "📞 Appel spontané")}
      </div>
    </div>
  );
}

function ScriptInteresse({ a, fil, version }: { a: AAppeler; fil: MessageFil[]; version: Version }) {
  const spontane = version === "spontane";
  const [soir1, soir2] = deuxSoirs();
  const indep = estIndependant(a.metier);
  const photographe = a.metier === "Photographe";
  const prenom = prenomDe(fil, a.nom);
  const { formule, appel, tarifsEnvoyes, tarifsDemandes } = lireFil(fil);
  const lancement = OFFRE_LANCEMENT_OUVERTE && !indep;
  const dernierLui = [...fil].reverse().find((m) => m.direction === "entrant");
  const services = a.services.map((s) => s.toLowerCase());
  const site = a.siteActuel?.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const essentiel = lancement ? "195 € de création au lieu de 390" : "390 € de création";
  const pro = lancement ? "345 € de création au lieu de 690" : "690 € de création";
  const seance = a.metier === "Coach sportif" ? "séance" : "séance photo";

  return (
    <Panel title={spontane ? "Script d'appel — appel spontané (il n'attend pas ton appel)" : "Script d'appel — il a accepté ton créneau"}>
      <div className="divide-y divide-line">
        {spontane ? (
          <Etape n={1} titre="Ouvrir : lui demander s'il a 5 minutes">
            <Dire aide={<>
              Il avait dit qu&apos;un appel le soir lui allait, mais n&apos;a pas répondu à ta proposition de créneau : il ne t&apos;attend pas.
              Va droit au but, sur un ton détendu{dernierLui ? <> (son dernier message date du {formatDate(dernierLui.quand)})</> : null}.
              S&apos;il dit oui, enchaîne sur l&apos;étape 2. S&apos;il n&apos;a que peu de temps, saute à l&apos;étape 5 (choisir la formule).
            </>}>
              Bonjour{prenom ? ` ${prenom}` : ""}, c&apos;est Ambroise de Devanture, {sujetAppel(a)}. Vous avez 5 minutes, ou je vous rappelle à un meilleur moment ?
            </Dire>
            <p className="text-sm font-medium">S&apos;il est occupé :</p>
            <Dire aide="Ne force pas. Note le créneau choisi en bas (« À rappeler »), et confirme-le par SMS ou e-mail juste après.">
              Pas de souci. {soir1.charAt(0).toUpperCase() + soir1.slice(1)} vers 18 h, ou {soir2} vers 18 h, qu&apos;est-ce qui vous arrange le mieux ?
            </Dire>
            <ReponseAppel prospectId={a.prospectId} question="Créneau pour le rappeler" />
          </Etape>
        ) : (
          <Etape n={1} titre="Ouvrir : il a accepté ce créneau, il t'attend">
            <Dire aide={<>
              Pas de présentation à froid : il te connaît déjà{dernierLui ? <>, son dernier message date du {formatDate(dernierLui.quand)}</> : null}.
              Ton but : qu&apos;il reparte avec une formule choisie et l&apos;accord pour recevoir le lien de paiement.
            </>}>
              Bonjour{prenom ? ` ${prenom}` : ""}, c&apos;est Ambroise, de Devanture. Je vous appelle comme convenu au sujet de votre site
              {a.ville ? <> pour {a.nom.split(/\s[-–]\s/)[0]}</> : null}. C&apos;est toujours un bon moment pour vous ?
            </Dire>
          </Etape>
        )}

        <Etape n={2} titre="Reprendre là où vous en étiez">
          <Dire aide={<>
            Rappelle en une phrase ce qui est déjà dit par e-mail, rien de plus : il n&apos;a pas à te reposer ses questions.
            {!tarifsEnvoyes && !formule && <> <b>Les tarifs n&apos;ont pas encore été donnés par e-mail</b> : ne dis pas qu&apos;il les a reçus. Tu les donnes en entier à l&apos;étape 5.</>}
            {!tarifsEnvoyes && !formule && tarifsDemandes && <> Il les a demandés : s&apos;il y revient dès le début, réponds tout de suite (étape 5) au lieu de le faire attendre.</>}
          </>}>
            {spontane && <>Merci. Vous m&apos;aviez dit qu&apos;un appel en soirée vous allait, alors j&apos;ai tenté ma chance. </>}
            {indep && (formule || tarifsEnvoyes)
              ? <>Je vous avais donné mon tarif : {PHRASE_PRIX_INDEPENDANT}. </>
              : formule === "Essentiel"
              ? <>On avait parlé de la formule Essentiel : {essentiel}, puis 19 € par mois sans engagement. </>
              : formule === "Pro"
                ? <>Vous aviez regardé la formule Pro : {pro}, puis 39 € par mois sans engagement. </>
                : tarifsEnvoyes
                  ? <>Je vous avais envoyé mes tarifs par e-mail. </>
                  : tarifsDemandes
                    ? <>Vous vouliez connaître mes tarifs : je vous les donne dans une minute, c&apos;est très simple. </>
                    : !spontane && appel
                      ? <>Merci d&apos;avoir proposé qu&apos;on s&apos;appelle, c&apos;est plus simple que par e-mail. </>
                      : !spontane
                        ? <>Merci pour votre réponse à mon e-mail. </>
                        : null}
            {formule || tarifsEnvoyes
              ? <>Avant de parler formule, j&apos;aimerais surtout comprendre comment vous travaillez, pour que le site vous serve vraiment.</>
              : <>D&apos;abord, j&apos;aimerais comprendre comment vous travaillez, pour que le site vous serve vraiment. Ensuite je vous explique ce que je propose et combien ça coûte.</>}
          </Dire>
        </Etape>

        <Etape n={3} titre={indep ? "Comprendre son activité (laisse-le parler)" : "Comprendre son besoin (laisse-le parler)"}>
          {indep ? (
            <>
              <Dire aide={services.length ? <>Sur sa maquette, tu as mis : {liste(services)}. Note ce qu&apos;il ajoute ou enlève, ce sera la base de son site.</> : undefined}>
                Aujourd&apos;hui, quelles séances vous faites le plus ?{photographe ? " Mariages, familles, événements… ?" : " En individuel, en petits groupes, en ligne… ?"} Et lesquelles vous aimeriez faire plus ?
              </Dire>
              <ReponseAppel prospectId={a.prospectId} question="Séances qu'il fait le plus, et celles qu'il voudrait faire plus" />
              <Dire>Vos clients vous trouvent comment aujourd&apos;hui : bouche-à-oreille, Instagram, Google… ?</Dire>
              <ReponseAppel prospectId={a.prospectId} question="Comment ses clients le trouvent" />
              <Dire aide="C'est LE point fort de l'offre pour lui : s'il prend tout par téléphone ou messages, la réservation en ligne lui fait gagner du temps.">
                Et quand quelqu&apos;un veut réserver une {seance}, ça se passe comment ? Par téléphone, par message, par e-mail ?
              </Dire>
              <ReponseAppel prospectId={a.prospectId} question="Comment on réserve chez lui aujourd'hui" />
              {site && (<>
                <Dire aide={<>Son site actuel : <a href={a.siteActuel!} target="_blank" rel="noopener" className="text-shop hover:underline">{site}</a>. Regarde-le avant l&apos;appel.</>}>
                  Votre site actuel, qu&apos;est-ce qui vous plaît moins dedans ? Vous arrivez à le mettre à jour vous-même ?
                </Dire>
                <ReponseAppel prospectId={a.prospectId} question="Son site actuel : ce qui ne va pas" />
              </>)}
            </>
          ) : (
            <>
              <Dire>Aujourd&apos;hui, vos nouveaux clients vous trouvent comment ? Et quels chantiers vous aimeriez avoir plus souvent ?</Dire>
              <ReponseAppel prospectId={a.prospectId} question="Comment ses clients le trouvent, chantiers voulus" />
              {site && <Dire>Votre site actuel ({site}), qu&apos;est-ce qui vous manque dedans ?</Dire>}
              {site && <ReponseAppel prospectId={a.prospectId} question="Ce qui manque à son site actuel" />}
            </>
          )}
        </Etape>

        <Etape n={4} titre="Lui montrer ce que ça change pour lui">
          {indep ? (
            <Dire aide="Rebondis sur ce qu'il vient de dire (Instagram, téléphone, site difficile à modifier…), pas sur une liste.">
              Concrètement, sur votre site, la personne voit vos {seance === "séance" ? "séances" : "séances"} et vos photos, choisit sa {seance} et son créneau, et réserve directement :
              vous recevez la réservation dans votre agenda, sans échanger dix messages.
              {photographe ? " Chaque type de séance a sa galerie, avec vos vraies photos." : ""} Je crée aussi votre fiche Google, pour qu&apos;on vous trouve en cherchant
              « {(a.metier ?? "").toLowerCase()} {a.ville ? `à ${a.ville}` : "près de chez moi"} ». Et je m&apos;occupe de tout : les modifications, c&apos;est par e-mail, je les fais pour vous.
            </Dire>
          ) : (
            <Dire>
              Le site met en avant vos chantiers et votre zone, avec un bouton d&apos;appel et un formulaire de devis, et je crée votre fiche Google.
              Les modifications, vous me les demandez par e-mail et je m&apos;en occupe.
            </Dire>
          )}
          <ReponseAppel prospectId={a.prospectId} question="Sa réaction, ce qu'il veut voir sur son site" />
        </Etape>

        <Etape n={5} titre={indep ? (formule || tarifsEnvoyes ? "Redire le prix et vérifier que ça lui va" : "Donner le prix") : formule || tarifsEnvoyes ? "Choisir la formule ensemble" : "Donner les tarifs et choisir la formule"}>
          {indep ? (
            <>
              <Dire aide="16/12 (Broise) : une seule formule pour les photographes et les coachs. Ne propose aucune réduction.">
                C&apos;est une seule formule, très simple : {CONTENU_INDEPENDANT}. C&apos;est {PHRASE_PRIX_INDEPENDANT}.
                {site ? <> C&apos;est à peu près ce que coûte un abonnement Wix ou Squarespace, sauf que le site est fait pour vous et que je m&apos;occupe de tout.</> : null}
                {" "}Qu&apos;est-ce que vous en pensez ?
              </Dire>
              <Dire aide="Puis tais-toi et laisse-le répondre.">
                Le nom de domaine est à votre nom, et le site n&apos;est mis en ligne qu&apos;une fois que vous l&apos;avez validé.
              </Dire>
            </>
          ) : (
          <>
          <Dire aide={<>
            {photographe && <>Pour un photographe, la Pro est souvent la plus adaptée (une page et une galerie par type de séance) : dis-le une fois, sans insister. </>}
            S&apos;il veut ne rien avancer : 0 € de départ, puis 55 €/mois (Essentiel) ou 99 €/mois (Pro) pendant 12 mois{lancement ? ", avec le code LANCEMENT : 3 premiers mois à moitié prix" : ""}.
          </>}>
            Il y a deux formules. L&apos;Essentiel : une page complète avec vos {indep ? "séances, la réservation en ligne, une galerie de 10 photos" : "prestations, une galerie de 10 photos, le formulaire de devis"} et vos avis Google,
            {" "}{essentiel}, puis 19 € par mois.{" "}
            La Pro : jusqu&apos;à 5 pages, {indep ? "une par type de séance avec sa propre galerie, sans limite de photos" : "une par prestation, galerie sans limite"}, je suis votre fiche Google chaque mois,
            et deux modifications par mois au lieu d&apos;une : {pro}, puis 39 € par mois.
            {lancement && <> Le tarif de lancement vaut jusqu&apos;au {OFFRE_LANCEMENT_JUSQU_AU} ; en échange, je vous demande juste de pouvoir montrer votre site en exemple.</>}
            {" "}Laquelle vous parle le plus ?
          </Dire>
          <Dire aide="Puis tais-toi et laisse-le choisir.">
            Dans les deux cas c&apos;est sans engagement, le nom de domaine est à votre nom, et le site n&apos;est mis en ligne qu&apos;une fois que vous l&apos;avez validé.
          </Dire>
          </>
          )}
          <ReponseAppel prospectId={a.prospectId} question="Formule choisie, et ce qu'il dit des tarifs" placeholder="Ex. : Essentiel sans avance, trouve le mensuel un peu cher…" />
        </Etape>

        <Etape n={6} titre="Conclure : le lien de paiement ce soir">
          <Dire aide={<>
            Juste après l&apos;appel : réponds dans le fil de son e-mail (boîte mail) avec un récapitulatif court et le lien de paiement de la formule choisie
            {lancement ? <> — version <b>« lancement »</b></> : null} (carte « Liens de paiement » de la boîte mail). Puis enregistre le résultat en bas de page.
            Dès qu&apos;il a payé, il reçoit la page d&apos;accueil où il dépose ses photos{indep ? ", ses tarifs et le lien de son agenda de réservation" : ""}.
          </>}>
            Parfait. Je vous envoie ce soir un e-mail avec le récapitulatif et le lien pour régler {indep ? "le premier mois" : "la création"}. Dès que c&apos;est fait, vous recevez un lien pour m&apos;envoyer
            vos photos{indep ? ", vos tarifs si vous voulez les afficher, et vos horaires de séances" : ", votre logo et vos horaires"}. Je prépare le site, je vous l&apos;envoie,
            et on le met en ligne quand il vous plaît. Ça vous va ?
          </Dire>
          <Dire aide="S'il hésite : ne pousse pas. Fixe un jour précis, note-le en bas (« À rappeler »), et envoie quand même le récapitulatif par e-mail.">
            Bien sûr, prenez le temps d&apos;y réfléchir. Je vous envoie le récapitulatif par e-mail, et je vous rappelle quel soir ?
          </Dire>
          <ReponseAppel prospectId={a.prospectId} question="Accord pour le lien de paiement, ou jour du rappel" />
        </Etape>
      </div>
    </Panel>
  );
}

/** Appel spontané sans réponse : message court, puis SMS ou e-mail avec 2 créneaux (3/12, demande de Broise). */
function RepondeurSpontane({ a, fil }: { a: AAppeler; fil: MessageFil[] }) {
  const prenom = prenomDe(fil, a.nom);
  const [soir1, soir2] = deuxSoirs();
  const num = telLien(a.telephone)?.replace(/^tel:/, "");
  const sms = `Bonsoir${prenom ? ` ${prenom}` : ""}, c'est Ambroise de Devanture. Je viens d'essayer de vous appeler ${sujetAppel(a)}. `
    + `Est-ce que ${soir1} vers 18h ou ${soir2} vers 18h vous irait pour qu'on s'appelle 10 minutes ? Sinon dites-moi simplement le moment qui vous arrange. Bonne soirée !`;
  const email = `Bonjour${prenom ? ` ${prenom}` : ""},\n\nJ'ai essayé de vous appeler ce soir ${sujetAppel(a)}. `
    + `Est-ce que ${soir1} vers 18h ou ${soir2} vers 18h vous irait pour qu'on en parle 10 minutes au téléphone ? `
    + `Si aucun des deux ne vous convient, dites-moi simplement le moment qui vous arrange.\n\nBonne soirée,\nAmbroise`;
  return (
    <>
      <Dire aide="Un seul message, court. Puis envoie tout de suite le SMS (ou l'e-mail si c'est un fixe), et coche « Messagerie » en bas.">
        Bonjour{prenom ? ` ${prenom}` : ""}, c&apos;est Ambroise de Devanture, {sujetAppel(a)}. Je vous envoie deux créneaux par message pour qu&apos;on s&apos;appelle. Bonne soirée !
      </Dire>
      <div className="space-y-2">
        <p className="text-sm font-medium">Puis le SMS :</p>
        <p className="whitespace-pre-line rounded-lg border border-line bg-paper px-3 py-2 text-sm">{sms}</p>
        {num && (
          <a href={`sms:${num}?&body=${encodeURIComponent(sms)}`}
            className="inline-block rounded-lg bg-shop px-4 py-2 text-sm font-semibold text-white hover:opacity-90 dark:text-[var(--paper)]">
            💬 Ouvrir ce SMS sur mon téléphone
          </a>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Ou l&apos;e-mail (à envoyer depuis la <Lien href="/boite" className="text-shop hover:underline">boîte mail</Lien>, dans votre fil) :</p>
        <p className="whitespace-pre-line rounded-lg border border-line bg-paper px-3 py-2 text-sm">{email}</p>
      </div>
    </>
  );
}

function ObjectionsInteresse({ a }: { a: AAppeler }) {
  const indep = estIndependant(a.metier);
  return (
    <Panel title="S'il demande…">
      <div className="divide-y divide-line">
        <Objection q="Et la réservation en ligne, ça marche comment ?">
          {indep ? (
            <Dire aide="Outil prévu : Cal.com (gratuit pour lui). Il crée son compte, on le relie à son agenda (Google, Apple, Outlook) ; Pedro intègre son lien au site.">
              Vous indiquez vos types de séances et vos disponibilités une fois. Le client choisit un créneau libre sur votre site, il reçoit une confirmation,
              et la réservation arrive dans votre agenda habituel. Je vous aide à le mettre en place, c&apos;est gratuit de votre côté.
            </Dire>
          ) : <Dire>Pour vous, c&apos;est plutôt le formulaire de devis : la demande arrive directement par e-mail.</Dire>}
        </Objection>
        <Objection q="Je peux arrêter quand je veux ?">
          <Dire>
            Oui : l&apos;abonnement est sans engagement, vous arrêtez quand vous voulez. Le nom de domaine est à votre nom et je vous le transfère gratuitement si vous partez.
            {indep ? null : <>Seule exception : la formule à 0 € de départ, qui est sur 12 mois.</>}
          </Dire>
        </Objection>
        <Objection q="Ça prend combien de temps ?">
          <Dire aide="Ne promets pas de date précise : tout dépend du moment où il envoie ses photos.">
            Dès que j&apos;ai vos photos et vos infos, je vous prépare une première version. Vous me dites ce que vous voulez changer, et l&apos;abonnement ne commence qu&apos;à la mise en ligne.
          </Dire>
        </Objection>
        <Objection q="Pourquoi payer tous les mois ?">
          <Dire aide="15/12 (Broise) : les tarifs doivent être clairs pendant l'appel. Réponds simplement, avec ce que l'abonnement paie vraiment.">
            {indep
              ? <>Il n&apos;y a pas de frais de création : le mois paie le site lui-même, l&apos;hébergement, le nom de domaine, la réservation en ligne et une modification par mois.</>
              : <>Le mois paie tout ce qui fait tourner le site : l&apos;hébergement, le nom de domaine, la sécurité, et vos modifications, une par mois
            en Essentiel, deux en Pro.</>} Vous n&apos;avez rien à gérer. Et c&apos;est sans engagement : vous arrêtez quand vous voulez.
          </Dire>
        </Objection>
        <Objection q="C'est un peu cher pour moi">
          {indep ? (
            <Dire aide={`Ne baisse pas le prix (${PRIX_INDEPENDANT} €, c'est déjà le plancher). Compare avec ce qu'il paie, puis laisse-le réfléchir.`}>
              Je comprends. C&apos;est à peu près le prix d&apos;un abonnement Wix ou Squarespace, sans frais de départ. La différence, c&apos;est que le site est fait pour vous,
              avec la réservation en ligne, et que je fais les modifications à votre place. Et si ça ne vous plaît pas, vous arrêtez le mois suivant.
            </Dire>
          ) : (
          <Dire aide="Ne baisse pas le prix. Propose la formule sans avance, puis laisse-le choisir.">
            Je comprends. Si c&apos;est l&apos;avance qui gêne, il y a la formule sans rien à payer au départ : 55 € par mois pendant un an
            pour l&apos;Essentiel{OFFRE_LANCEMENT_OUVERTE ? <>, et avec le tarif de lancement les 3 premiers mois sont à moitié prix</> : null}.
          </Dire>
          )}
        </Objection>
        <Objection q="Je paie comment ?">
          <Dire>Par carte ou par prélèvement, avec un lien de paiement sécurisé que je vous envoie par e-mail. Vous recevez une facture à chaque paiement.</Dire>
        </Objection>
        <Objection q={a.siteActuel ? "J'ai déjà un site, je fais quoi de l'ancien ?" : "Je n'ai pas encore de photos pro de moi"}>
          <Dire>
            {a.siteActuel
              ? <>Vous pouvez le garder le temps qu&apos;on prépare le nouveau. Si vous avez déjà votre propre nom de domaine, on regarde ensemble pour le reprendre ; sinon j&apos;en réserve un à votre nom.</>
              : <>Pas de souci : on met vos plus belles réalisations, et la photo de vous est facultative.</>}
          </Dire>
        </Objection>
        <Objection q="Vous avez d'autres clients ?">
          <Dire aide="Ne mens jamais et n'invente aucun client. Dis-le avec assurance, sans t'excuser.">
            Je lance Devanture en ce moment{OFFRE_LANCEMENT_OUVERTE ? <>, c&apos;est pour ça que j&apos;ai ce tarif de lancement jusqu&apos;au {OFFRE_LANCEMENT_JUSQU_AU}</> : null}.
            Vous avez déjà vu mon travail avec votre maquette, et vous ne payez l&apos;abonnement qu&apos;une fois le site validé et en ligne.
          </Dire>
        </Objection>
        <Objection q="Je dois réfléchir / en parler">
          <Dire>Bien sûr. Je vous envoie le récapitulatif ce soir par e-mail, et je vous rappelle quel soir ?</Dire>
        </Objection>
        <div className="px-4 py-3 sm:px-5">
          <ReponseAppel prospectId={a.prospectId} question="Ses questions et objections" />
        </div>
      </div>
    </Panel>
  );
}

export default async function FicheAppel({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ info?: string; erreur?: string; version?: string }>;
}) {
  const { id } = await params;
  const { info, erreur, version: versionDemandee } = await searchParams;
  const version: Version = versionDemandee === "spontane" ? "spontane" : "reponse";
  const notice = messages[erreur ?? info ?? ""];
  let a: AAppeler | undefined;
  let probleme: string | null = null;
  if (isSupabaseConfigured && /^[0-9a-f-]{36}$/.test(id)) {
    try {
      a = (await aAppeler(await createClient(), id))[0];
    } catch (e) {
      probleme = e instanceof Error ? e.message : String(e);
    }
  }
  if (!a) {
    return (
      <div className="space-y-4">
        <PageHeader title="Script d'appel" />
        <p>{probleme ? `Lecture impossible : ${probleme}` : "Artisan introuvable (ou il n'a pas ouvert sa maquette)."}</p>
        <Lien href="/appeler" className="text-shop hover:underline">← Retour à la liste</Lien>
      </div>
    );
  }
  // 30/11 : quelqu'un qui a répondu par écrit ou qui est « intéressé » a demandé à parler : script « chaud » et échange e-mail.
  // 7/12 : sauf s'il a refusé (« Non merci ! ») : jamais de script « chaud » pour un refus.
  const interesse = (a.statut === "interesse" || a.aEcrit) && !a.refus;
  let fil: MessageFil[] = [];
  if (interesse || a.refus) {
    const { data } = await (await createClient()).from("mailbox_messages")
      .select("direction, from_name, body_text, summary, status, received_at, sent_at, created_at, category, auto_submitted")
      .eq("prospect_id", a.prospectId).order("created_at", { ascending: true }).limit(30);
    fil = ((data ?? []) as (Omit<MessageFil, "quand"> & { received_at: string | null; sent_at: string | null; created_at: string; category: string | null; auto_submitted: boolean })[])
      .filter((m) => !m.auto_submitted && !["automatique", "spam", "chauffe"].includes(m.category ?? "") && (m.direction === "entrant" || m.status === "envoye"))
      .map((m) => ({ ...m, quand: (m.direction === "entrant" ? m.received_at : m.sent_at) ?? m.created_at }));
  }
  const tel = telLien(a.telephone);
  const appels = lignesAppel(a.notes);
  const { messagerie: dejaMessagerie, rappel } = contexteAppels(a.notes);
  const premierEmail = a.envois.find((e) => e.type !== "relance");
  const compteRendu = appelsAvecCompteRendu(a.notes);
  const texteCompteRendu = [
    `Compte rendu d'appel : ${a.nom}${a.metier ? ` (${a.metier}${a.ville ? `, ${a.ville}` : ""})` : ""}`,
    ...compteRendu.flatMap((c) => [c.ligne, ...c.reponses.map((r) => `- ${r.question} : ${r.reponse}`)]),
  ].join("\n");

  return (
    <div className="space-y-6">
      <Lien href="/appeler" className="text-sm text-shop hover:underline">← Tous les artisans à appeler</Lien>
      <PageHeader title={a.nom} description={[a.metier, a.ville].filter(Boolean).join(" · ")} />
      {notice && <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm">{notice}</p>}
      {a.refus && (
        <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm font-medium">
          ⛔ Il a refusé (« pas intéressé » ou demande d&apos;arrêt) : ne l&apos;appelle pas. Votre échange est plus bas.
        </p>
      )}

      <Panel>
        <div className="space-y-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            {a.refus ? null : tel
              ? <a href={tel} className="tabular rounded-xl bg-shop px-5 py-3 text-lg font-semibold text-white hover:opacity-90 dark:text-[var(--paper)]">📞 Appeler le {telAffiche(a.telephone)}</a>
              : <span className="rounded-xl border border-line px-4 py-3 text-muted">Pas de numéro connu : écris-lui plutôt depuis la boîte mail.</span>}
            {a.chaud && !a.refus && <Badge tone="warning">chaud</Badge>}
            {a.statut === "interesse" && !a.refus && <Badge tone="success">intéressé</Badge>}
            {a.refus && <Badge tone="muted">a refusé</Badge>}
            {a.aEcrit && <Badge tone="info">a déjà écrit</Badge>}
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {a.slug && <a href={`/m/${a.slug}?apercu=1`} target="_blank" rel="noopener" className="font-medium text-shop hover:underline">Sa maquette (style chaleureux)</a>}
            {a.slug && <a href={`/m/${a.slug}?apercu=1&style=pro`} target="_blank" rel="noopener" className="font-medium text-shop hover:underline">Style sobre</a>}
            {a.siteActuel && <a href={a.siteActuel} target="_blank" rel="noopener" className="font-medium text-shop hover:underline">Son site actuel</a>}
            <Lien href={a.emailId ? `/boite?dossier=envoyes&m=e-${a.emailId}` : "/boite?dossier=envoyes"} className="font-medium text-shop hover:underline">Voir l&apos;e-mail</Lien>
            {a.email && <span className="text-muted">{a.email}</span>}
          </p>
          <div className="text-sm">
            <p>
              <span className="font-medium">Ce qu&apos;il a regardé :</span> maquette ouverte {a.vues} fois
              {a.totalS > 0 && <>, {formatSecondes(a.totalS)} au total</>}, la dernière fois {formatDate(a.derniere)}.
              {premierEmail && <> Premier e-mail : version {premierEmail.type}, {formatDate(premierEmail.sent_at)}.</>}
            </p>
            <VisitesMaquette visites={a.visites} vues={a.vues} premiere={a.premiere} envois={a.envois} />
          </div>
          {appels.length > 0 && !compteRendu.some((c) => c.reponses.length) && (
            <div className="text-sm">
              <p className="font-medium">Appels précédents :</p>
              <ul className="list-disc pl-5 text-muted">{appels.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </div>
          )}
        </div>
      </Panel>

      {/* 15/12 (demande de Broise) : compte rendu complet des appels, à copier pour demander de l'aide à Claude sur la suite. */}
      {compteRendu.some((c) => c.reponses.length) && (
        <Panel title="Compte rendu des appels">
          <div className="space-y-4 px-4 py-4 sm:px-5 text-sm">
            {compteRendu.map((c, i) => (
              <div key={i} className="space-y-1">
                <p className="font-medium">{c.ligne}</p>
                {c.reponses.length > 0 && (
                  <dl className="grid gap-x-4 gap-y-1 pl-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
                    {c.reponses.map((r, j) => (
                      <div key={j} className="contents">
                        <dt className="text-muted">{r.question}</dt>
                        <dd className="whitespace-pre-line">{r.reponse}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <Copier texte={texteCompteRendu} label="📋 Copier le compte rendu" />
              <span className="text-xs text-muted">Colle-le à Claude dans le projet : il t&apos;aide à préparer la suite (e-mail, lien de paiement, rappel).</span>
            </div>
          </div>
        </Panel>
      )}

      {interesse && <ChoixVersion version={version} />}

      {(interesse || a.refus) && <EchangeEmails fil={fil} />}

      <Panel title="Avant d'appeler">
        <ul className="list-disc space-y-1 px-9 py-4 text-sm">
          {interesse && version === "spontane" && (
            <li>
              <span className="font-medium">Appel spontané</span> : il avait dit qu&apos;un appel le soir lui allait, mais n&apos;a pas confirmé de créneau.
              Appelle en début de soirée (vers 18 h), demande-lui d&apos;abord s&apos;il a 5 minutes. S&apos;il ne décroche pas : un message court, puis le SMS ou l&apos;e-mail
              avec 2 créneaux (tout est prêt dans « Répondeur » plus bas).
            </li>
          )}
          {interesse && (
            <li>
              <span className="font-medium">{version === "spontane" ? "Il est déjà intéressé" : "Il a accepté ton créneau"}</span> : relis votre échange ci-dessus, et garde la carte « Liens de paiement »
              (<Lien href="/boite" className="text-shop hover:underline">boîte mail</Lien>) ouverte pour lui envoyer le bon lien juste après l&apos;appel.
            </li>
          )}
          {rappel && (
            <li>
              <span className="font-medium">Tu lui avais promis de le rappeler</span> ({quandAppel(rappel)}). Relis la note ci-dessus : le script commence par « on s&apos;est parlé… ».
            </li>
          )}
          {!rappel && dejaMessagerie && (
            <li>
              <span className="font-medium">Tu lui as déjà laissé un message</span> ({quandAppel(dejaMessagerie)}). Ne le répète pas : le script commence par
              « je vous ai laissé un message… », et s&apos;il ne décroche pas, tu raccroches sans en laisser un 2<sup>e</sup>.
            </li>
          )}
          {a.rouvertApresAppel && (
            <li>
              Il a rouvert sa maquette depuis ton dernier appel{dejaMessagerie ? " (peut-être après avoir écouté ton message)" : ""}. Ne le lui dis pas :
              demande-lui simplement ce qu&apos;il en a pensé.
            </li>
          )}
          {!interesse && <li>Les artisans répondent surtout tôt le matin (7 h 30 – 8 h 30), le midi ou en fin de journée (17 h 30 – 19 h).</li>}
          <li>Ouvre sa maquette dans un onglet : tu parleras de ce qu&apos;il a vu.</li>
          {interesse
            ? <li>Le but de cet appel : qu&apos;il choisisse sa formule et accepte de recevoir le lien de paiement. Écoute d&apos;abord, présente ensuite.</li>
            : <li>Le but de l&apos;appel n&apos;est pas de vendre en 3 minutes : c&apos;est de savoir ce qu&apos;il en pense et d&apos;obtenir une prochaine étape.</li>}
        </ul>
      </Panel>

      {interesse ? <ScriptInteresse a={a} fil={fil} version={version} /> : <Script a={a} />}
      {interesse ? <ObjectionsInteresse a={a} /> : <Objections a={a} />}

      <Panel title="Répondeur (20 secondes)">
        <div className="space-y-3 px-4 py-4 sm:px-5">
          {/* 25/11 (demande de Broise) : un seul message par artisan ; aux appels suivants, on raccroche. */}
          {dejaMessagerie && (
            <p className="rounded-lg border border-[var(--warning,#d97706)] bg-shop-soft px-3 py-2 text-sm font-semibold">
              ⚠️ Ne laisse PAS de message : tu es déjà tombé sur sa messagerie ({quandAppel(dejaMessagerie)}).
              Raccroche, coche « Messagerie » en bas, et réessaie à un autre moment de la journée.
            </p>
          )}
          {interesse && version === "spontane" ? (
            <RepondeurSpontane a={a} fil={fil} />
          ) : (
          <Dire aide="Puis coche « Messagerie » en bas et rappelle dans 2 ou 3 jours, à un autre moment de la journée.">
            {interesse
              ? <>Bonjour{prenomDe(fil, a.nom) ? ` ${prenomDe(fil, a.nom)}` : ""}, c&apos;est Ambroise, de Devanture : je vous appelle comme convenu au sujet de votre site.
                  Je réessaie demain soir, ou répondez-moi simplement par e-mail avec le moment qui vous arrange. Bonne soirée !</>
              : <>Bonjour, c&apos;est Ambroise Le Clerc, de Devanture. Je vous ai envoyé par e-mail une maquette de site faite pour {a.nom}, et j&apos;aurais aimé avoir votre avis.
                  Je vous rappelle dans quelques jours, ou vous pouvez simplement répondre à l&apos;e-mail. Bonne journée !</>}
          </Dire>
          )}
        </div>
      </Panel>

      <Panel title="Résultat de l'appel">
        <form id={FORMULAIRE_APPEL} action={noterAppel} className="space-y-3 px-4 py-4 sm:px-5">
          <input type="hidden" name="id" value={a.prospectId} />
          <fieldset className="flex flex-wrap gap-2">
            {[
              ["interesse", "Intéressé"], ["rappeler", "À rappeler"], ["messagerie", "Messagerie / pas de réponse"],
              ["pas_interesse", "Pas intéressé"], ["mauvais_numero", "Mauvais numéro"],
            ].map(([v, l]) => (
              <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm has-[:checked]:border-shop has-[:checked]:bg-shop-soft">
                <input type="radio" name="resultat" value={v} required /> {l}
              </label>
            ))}
          </fieldset>
          <textarea name="note" rows={3} maxLength={400} placeholder="Autre chose à retenir (en plus des réponses notées plus haut)…"
            className="w-full rounded-lg border border-line bg-paper px-3 py-2" />
          <p className="text-xs text-muted">
            « Intéressé » et « Pas intéressé » arrêtent la relance automatique. Le résultat et les réponses notées sous chaque question
            (gardées dans ce navigateur jusqu&apos;à l&apos;enregistrement) forment le compte rendu de l&apos;appel, affiché en haut de la fiche.
          </p>
          <button className="rounded-lg bg-shop px-4 py-2.5 font-semibold text-white hover:opacity-90 dark:text-[var(--paper)]">Enregistrer</button>
        </form>
      </Panel>
    </div>
  );
}
