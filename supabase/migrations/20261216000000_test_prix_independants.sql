-- 16/12 (Broise : « 2 types d'e-mails différents, un avec le prix, un sans prix, et les relances pareil ») : test A/B du
-- prix dans les e-mails des photographes et coachs (agents/lib/paiement.ts, groupeAvecPrix / LIGNE_PRIX_INDEPENDANT).
-- emails.avec_prix est rempli PAR LA BASE d'après le texte (ligne de prix présente ou non), à chaque écriture où le
-- texte n'est pas vide : la valeur reste donc connue quand le nettoyage vide les e-mails des prospects refusés.
-- null = e-mail d'avant le test, ou artisan. Rejouable sans dégât.
alter table public.emails add column if not exists avec_prix boolean;

create or replace function public.emails_avec_prix() returns trigger language plpgsql as $$
begin
  if coalesce(new.body, '') <> '' and exists (
       select 1 from public.prospects p where p.id = new.prospect_id and p.category in ('Photographe', 'Coach sportif'))
     and new.created_at >= timestamptz '2026-12-16 00:00:00+01' then
    new.avec_prix := position('Si elle vous plaît, le site complet revient à' in new.body) > 0;
  end if;
  return new;
end $$;

drop trigger if exists emails_avec_prix on public.emails;
create trigger emails_avec_prix before insert or update of body on public.emails
  for each row execute function public.emails_avec_prix();
