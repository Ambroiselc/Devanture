-- =====================================================================
-- Devanture — confirmation automatique d'un STOP (23/12, décision de Broise)
-- La base laissait passer UNE réponse écrite par Broise à un message « stop » (20261127000000_reponse_au_stop.sql).
-- Même exception pour la confirmation d'Inès (sent_by = 'agent', catégorie « stop »), aux mêmes conditions : en réponse
-- au message STOP lui-même, à la même adresse, dans les 7 jours, une seule fois. Tout le reste reste bloqué.
-- =====================================================================

create or replace function public.block_opposed_replies()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.direction = 'sortant' and new.status in ('valide', 'envoye') and public.is_opposed(new.to_email) then
    if (new.sent_by = 'broise' or new.sent_by = 'agent' and new.category = 'stop') and new.reply_to_id is not null and exists (
         select 1 from public.mailbox_messages r
         where r.id = new.reply_to_id and r.direction = 'entrant' and r.category = 'stop'
           and lower(r.from_email) = lower(new.to_email) and r.created_at > now() - interval '7 days')
       and not exists (
         select 1 from public.mailbox_messages s
         where s.reply_to_id = new.reply_to_id and s.direction = 'sortant' and s.id <> new.id
           and s.status in ('valide', 'envoye')) then
      return new;
    end if;
    raise exception 'Adresse sur la liste d''opposition : réponse bloquée (%).', new.to_email
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
