// Rattrapage (16/12, décision de Broise) : met les photos du site actuel dans les maquettes de photographes déjà faites
// (pas encore envoyées, ou envoyées mais encore dans la période de relance / intéressés), voir agents/lib/photos-site.ts.
// Simulation par défaut (compte seulement) ; « photos-maquettes appliquer » en 1re ligne de tests/compteur.txt pour écrire.
// Journal public : seulement des nombres (aucun nom, aucune adresse).
import { connecter } from "./lib/db.ts";
import { photosDuSite } from "./lib/photos-site.ts";
import { ajouterResume } from "./lib/sortie-publique.ts";

const appliquer = process.argv.includes("appliquer");
const sql = connecter();
const fin = Date.now() + 8 * 60_000;
const bilan = { candidates: 0, lues: 0, avec_photos: 0, sans_assez: 0, ecrites: 0, temps_ecoule: false, photos: 0 };
try {
  const liste = await sql<{ id: string; site: string }[]>`
    select w.id, p.current_website as site
    from public.websites w join public.prospects p on p.id = w.prospect_id
    where w.kind = 'demo' and w.template = 'independant' and w.status <> 'archive' and w.is_demo = false
      and w.content->>'metier' = 'Photographe' and w.content->'photosSite' is null and w.content->'reel' is null
      and p.current_website is not null
      and (p.status in ('qualifie', 'demo_prete', 'interesse')
           or (p.status = 'contacte' and exists (select 1 from public.emails e where e.prospect_id = p.id and e.relance_de is null
                 and e.sent_at > now() - interval '9 days')))
    order by (p.status = 'demo_prete') desc, w.created_at desc limit 200`;
  bilan.candidates = liste.length;
  for (const w of liste) {
    if (Date.now() > fin) { bilan.temps_ecoule = true; break; }
    bilan.lues++;
    const photos = await photosDuSite(w.site).catch(() => []);
    if (!photos.length) {
      bilan.sans_assez++;
      // Liste vide notée : la maquette garde ses photos d'illustration et n'est plus relue au passage suivant.
      if (appliquer) await sql`update public.websites set content = content || ${sql.json({ photosSite: [] } as never)} where id = ${w.id} and content->'photosSite' is null`;
      continue;
    }
    bilan.avec_photos++;
    bilan.photos += photos.length;
    if (appliquer) {
      await sql`update public.websites set content = content || ${sql.json({ photosSite: photos } as never)}
                where id = ${w.id} and content->'photosSite' is null`;
      bilan.ecrites++;
    }
  }
  const texte = `## Photos du site dans les maquettes de photographes (${appliquer ? "appliqué" : "simulation"})\n\n`
    + Object.entries(bilan).map(([k, v]) => `- ${k} : ${v}`).join("\n") + "\n";
  console.log(texte);
  ajouterResume(texte);
} finally {
  await sql.end();
}
