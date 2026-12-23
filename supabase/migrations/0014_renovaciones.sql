-- ============================================================
-- Inscripciones · Fase 4: historial de cada jugador por temporada
-- ============================================================
-- Ejecutar después de 0013. Se puede ejecutar más de una vez.
-- La ficha del jugador solo guarda su equipo actual; aquí queda en qué equipo
-- estuvo cada temporada, aunque después cambie de equipo o se borre el equipo.

create table if not exists public.jugador_temporadas (
  jugador_id  uuid not null references public.jugadores (id) on delete cascade,
  temporada   text not null,
  equipo      text not null,
  updated_at  timestamptz not null default now(),
  primary key (jugador_id, temporada)
);

alter table public.jugador_temporadas enable row level security;
revoke all on public.jugador_temporadas from anon, authenticated;
grant select on public.jugador_temporadas to authenticated;
drop policy if exists jugador_temporadas_select on public.jugador_temporadas;
create policy jugador_temporadas_select on public.jugador_temporadas
  for select using (public.can_view_all());

create or replace function public.anotar_temporada()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if trim(new.temporada) <> '' and new.equipo_id is not null then
    insert into public.jugador_temporadas (jugador_id, temporada, equipo)
    select new.id, trim(new.temporada), e.nombre from public.equipos e where e.id = new.equipo_id
    on conflict (jugador_id, temporada) do update set equipo = excluded.equipo, updated_at = now();
  end if;
  return null;
end;
$$;
drop trigger if exists jugadores_anotar_temporada on public.jugadores;
create trigger jugadores_anotar_temporada after insert or update of equipo_id, temporada on public.jugadores
  for each row execute function public.anotar_temporada();

-- Punto de partida: la temporada en la que está cada jugador ahora.
insert into public.jugador_temporadas (jugador_id, temporada, equipo)
select j.id, trim(j.temporada), e.nombre
from public.jugadores j join public.equipos e on e.id = j.equipo_id
where trim(j.temporada) <> ''
on conflict (jugador_id, temporada) do nothing;
