-- =====================================================================
-- Devanture — les compteurs ne reculent plus après le nettoyage (4/12, demande de Broise)
-- Le compteur « maquettes ouvertes » est passé de 41 à 40 : le nettoyage quotidien (12 h 17 UTC, après Loïc)
-- SUPPRIMAIT les maquettes et les e-mails des prospects « refusé » depuis plus de 7 jours (STOP, « pas intéressé »,
-- adresse invalide). Une maquette ouverte disparaissait donc des chiffres, ainsi que ses e-mails partis.
-- Désormais ces lignes sont vidées (plus de texte, plus d'adresse publique) mais gardées pour les comptes.
-- Seule la partie c) de nettoyer_base() change. Rejouable sans dégât.
-- =====================================================================

create or replace function public.nettoyer_base()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n_captures_sans_suite int;
  n_captures_archivees int;
  n_prospects_opposes int;
  n_prospects_vieux int;
  n_journaux int;
begin
  -- a) Photos des maquettes dont l'e-mail est parti il y a plus de 30 jours sans réponse,
  --    ou dont le prospect a refusé / s'est opposé. (La maquette elle-même reste consultable : elle est
  --    fabriquée à la demande à partir de ses textes, qui pèsent quelques Ko ; les photos se refont si besoin.)
  delete from public.website_captures c
  using public.websites w, public.prospects p
  where c.website_id = w.id and p.id = w.prospect_id
    and (p.status in ('refuse', 'ecarte')
         or (p.status = 'contacte' and exists (
               select 1 from public.emails e where e.prospect_id = p.id and e.status = 'envoye'
                 and e.sent_at < now() - interval '30 days')));
  get diagnostics n_captures_sans_suite = row_count;

  -- b) Photos des maquettes archivées (remplacées par une nouvelle version).
  delete from public.website_captures c using public.websites w
  where c.website_id = w.id and w.status = 'archive';
  get diagnostics n_captures_archivees = row_count;

  -- c) Prospects opposés ou dont l'adresse n'existe pas (depuis plus de 7 jours) : on efface leurs coordonnées, le
  --    contenu de leurs maquettes et le texte de leurs e-mails. On garde seulement le nom, le SIRET et l'identifiant
  --    Google, pour que Loïc ne les « redécouvre » pas ; leur adresse e-mail RESTE dans la liste d'opposition.
  --    4/12 (demande de Broise : « 41 maquettes ouvertes, puis 40 ») : les lignes de maquettes et d'e-mails ne sont
  --    plus SUPPRIMÉES mais vidées (plus de textes ni d'adresse publique, maquette archivée, détail des visites effacé),
  --    pour que les compteurs du tableau de bord (contactés, relances, maquettes ouvertes) ne reculent plus.
  update public.websites w
     set content = null, slug = null, url = null, status = 'archive'
    from public.prospects p
   where w.prospect_id = p.id and p.status = 'refuse' and p.updated_at < now() - interval '7 days'
     and (w.content is not null or w.slug is not null or w.url is not null or w.status <> 'archive');
  delete from public.maquette_visites v using public.websites w, public.prospects p
  where v.website_id = w.id and w.prospect_id = p.id and p.status = 'refuse' and p.updated_at < now() - interval '7 days';
  -- E-mails jamais partis : rien à compter, on les supprime comme avant. E-mails partis : on garde la ligne sans le texte.
  delete from public.emails e using public.prospects p
  where e.prospect_id = p.id and p.status = 'refuse' and p.updated_at < now() - interval '7 days' and e.sent_at is null;
  update public.emails e
     set subject = '', body = '', coco_avis = null
    from public.prospects p
   where e.prospect_id = p.id and p.status = 'refuse' and p.updated_at < now() - interval '7 days'
     and (e.subject <> '' or e.body <> '' or e.coco_avis is not null);
  update public.prospects p
     set email = null, email_source = null, address = null, phone = null, current_website = null,
         notes = 'Coordonnées effacées (opposition ou adresse invalide).'
   where p.status = 'refuse' and p.updated_at < now() - interval '7 days'
     and (p.email is not null or p.address is not null or p.phone is not null or p.current_website is not null);
  get diagnostics n_prospects_opposes = row_count;

  -- d) Durée de conservation (registre RGPD) : 3 ans après le dernier contact ou la dernière vérification.
  delete from public.prospects p
  where p.status not in ('client', 'interesse')
    and greatest(p.updated_at, coalesce(p.last_checked_at, p.created_at)) < now() - interval '3 years';
  get diagnostics n_prospects_vieux = row_count;

  -- e) Journaux détaillés des agents de plus de 90 jours (les bilans des tâches restent).
  delete from public.task_events where created_at < now() - interval '90 days';
  get diagnostics n_journaux = row_count;

  return jsonb_build_object(
    'captures_sans_suite', n_captures_sans_suite, 'captures_archivees', n_captures_archivees,
    'prospects_opposes_effaces', n_prospects_opposes, 'prospects_plus_de_3_ans', n_prospects_vieux,
    'journaux', n_journaux);
end;
$$;

revoke execute on function public.nettoyer_base() from public, anon, authenticated;
