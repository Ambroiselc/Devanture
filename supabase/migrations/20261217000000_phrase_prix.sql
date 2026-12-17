-- 17/12 (Broise : « revient à partir de », formulation bizarre) : la phrase de prix devient « …le site complet coûte à
-- partir de 19 € par mois… ». Le repère lu par la base est raccourci pour reconnaître l'ancienne et la nouvelle phrase
-- (agents/lib/paiement.ts, PREFIXE_LIGNE_PRIX). Rejouable sans dégât.
create or replace function public.emails_avec_prix() returns trigger language plpgsql as $$
begin
  if coalesce(new.body, '') <> '' and exists (
       select 1 from public.prospects p where p.id = new.prospect_id and p.category in ('Photographe', 'Coach sportif'))
     and new.created_at >= timestamptz '2026-12-16 00:00:00+01' then
    new.avec_prix := position('Si elle vous plaît, le site complet' in new.body) > 0;
  end if;
  return new;
end $$;
