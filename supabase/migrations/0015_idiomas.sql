-- ============================================================
-- Idiomas del portal de familias: castellano, valenciano (va), francés e inglés
-- ============================================================
-- Ejecutar después de 0014 y ANTES de publicar la versión de la app que lo usa.
-- Se puede ejecutar más de una vez. No cambia ninguna solicitud existente.

-- ---------- 1) Idioma de cada familia (para los correos) ----------
alter table public.profiles add column if not exists idioma text
  check (idioma in ('es', 'va', 'fr', 'en'));

create or replace function public.guardar_idioma(p_idioma text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.es_familia_verificada() then
    raise exception 'Entra con el enlace o código enviado a tu correo.';
  end if;
  update public.profiles set idioma = p_idioma where id = auth.uid();
end;
$$;

-- Solo la usa la función de servidor "enviar-avisos".
create or replace function public.idioma_aviso(p_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(p.idioma, 'es')
  from public.avisos a
  join public.inscripciones i on i.id = a.inscripcion_id
  left join public.profiles p on p.id = i.usuario_id
  where a.id = p_id;
$$;

-- ---------- 2) Textos legales traducidos ----------
-- {"va": {"privacidad": "…", "imagen": "…"}, "fr": {…}, "en": {…}}
alter table public.temporadas add column if not exists traducciones jsonb not null default '{}';
alter table public.temporadas drop constraint if exists temporadas_traducciones_listas;
alter table public.temporadas add constraint temporadas_traducciones_listas check (
  jsonb_typeof(traducciones) = 'object'
  -- Igual que en castellano: no se abre con [huecos] sin rellenar.
  and (not abierta or position('[' in traducciones::text) = 0)
);

-- Guarda la solicitud y añade al texto aceptado la traducción que vio la familia.
create or replace function public.guardar_inscripcion_idioma(
  p_id uuid, p_temporada uuid, p_datos jsonb, p_privacidad boolean, p_imagen boolean, p_idioma text
) returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_id uuid := public.guardar_inscripcion(p_id, p_temporada, p_datos, p_privacidad, p_imagen);
  v_priv text;
  v_img text;
begin
  if p_idioma in ('va', 'fr', 'en') then
    select trim(coalesce(t.traducciones -> p_idioma ->> 'privacidad', '')),
           trim(coalesce(t.traducciones -> p_idioma ->> 'imagen', ''))
      into v_priv, v_img
      from public.temporadas t join public.inscripciones i on i.temporada_id = t.id
      where i.id = v_id;
    update public.inscripciones set
      privacidad_texto = privacidad_texto || case when v_priv <> '' then E'\n\n(' || p_idioma || E')\n' || v_priv else '' end,
      imagen_texto = imagen_texto || case when v_img <> '' then E'\n\n(' || p_idioma || E')\n' || v_img else '' end
    where id = v_id;
  end if;
  return v_id;
end;
$$;

revoke execute on function public.guardar_idioma(text) from public, anon;
grant execute on function public.guardar_idioma(text) to authenticated;
revoke execute on function public.guardar_inscripcion_idioma(uuid, uuid, jsonb, boolean, boolean, text) from public, anon;
grant execute on function public.guardar_inscripcion_idioma(uuid, uuid, jsonb, boolean, boolean, text) to authenticated;
revoke execute on function public.idioma_aviso(uuid) from public, anon, authenticated;
grant execute on function public.idioma_aviso(uuid) to service_role;
