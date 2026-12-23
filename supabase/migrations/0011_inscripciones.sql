-- ============================================================
-- Inscripciones propias · Fase 1
-- Temporadas, cuentas de familia, solicitudes y revisión del club.
-- ============================================================
-- Ejecuta este fichero ANTES de publicar la versión de la app que lo usa.
-- Es seguro ejecutarlo más de una vez. No abre las inscripciones:
-- eso se hace después desde Gestión → Inscripciones.

-- ---------- 1) Rol "familia" ----------
alter table public.profiles drop constraint if exists profiles_rol_check;
alter table public.profiles
  add constraint profiles_rol_check check (rol in ('admin', 'entrenador', 'coordinador', 'familia'));

-- Los perfiles solo los crea el trigger. Con la política anterior, una cuenta
-- sin perfil podía insertarse uno propio con rol 'admin'.
drop policy if exists profiles_insert_self on public.profiles;

-- Solo las cuentas internas (<dni>@muro.local) entran como entrenador.
-- Cualquier otra cuenta nueva es una familia, sin acceso a la gestión.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  interno boolean := coalesce(new.email, '') ilike '%@muro.local';
begin
  insert into public.profiles (id, nombre, email, dni, rol, activo)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', ''),
    coalesce(new.email, ''),
    case when interno then nullif(new.raw_user_meta_data ->> 'dni', '') end,
    case when interno then 'entrenador' else 'familia' end,
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ¿Es una familia que ha entrado demostrando que el correo es suyo?
-- "Confirm email" está desactivado por los entrenadores, así que cualquiera
-- podría registrar un correo ajeno con contraseña. Por eso no basta con el
-- rol: la sesión tiene que venir del enlace o código enviado al correo.
create or replace function public.es_familia_verificada()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and rol = 'familia' and activo
  ) and exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
    ) a
    where a ->> 'method' in ('otp', 'magiclink')
  );
$$;

-- ---------- 2) Publicación en la web ----------
-- Los jugadores actuales siguen igual. Los que llegan por inscripción solo se
-- publican si la familia lo ha autorizado.
alter table public.jugadores add column if not exists publicar_web boolean not null default true;

drop policy if exists jugadores_select on public.jugadores;
create policy jugadores_select on public.jugadores
  for select using (
    (activo and publicar_web)
    or public.can_view_all()
    or (equipo_id is not null and public.coach_can_see_team(equipo_id))
  );

-- Interruptor: la página "Inscripciones" usa el portal propio o el enlace externo.
alter table public.site_config add column if not exists inscripciones_propias boolean not null default false;

-- ---------- 3) Temporadas ----------
create table if not exists public.temporadas (
  id                uuid primary key default gen_random_uuid(),
  nombre            text not null unique check (nombre ~ '^20\d{2}/20\d{2}$'),
  abierta           boolean not null default false,
  texto_privacidad  text not null default '',
  texto_imagen      text not null default '',
  created_at        timestamptz not null default now(),
  -- No se puede abrir con los textos legales vacíos o con [huecos] sin rellenar.
  constraint temporadas_textos_listos check (
    not abierta or (
      length(trim(texto_privacidad)) > 0 and length(trim(texto_imagen)) > 0
      and position('[' in texto_privacidad || texto_imagen) = 0
    )
  )
);
create unique index if not exists temporadas_una_abierta on public.temporadas (abierta) where abierta;

-- ---------- 4) Inscripciones (datos privados) ----------
create table if not exists public.inscripciones (
  id                uuid primary key default gen_random_uuid(),
  temporada_id      uuid not null references public.temporadas (id) on delete restrict,
  usuario_id        uuid references public.profiles (id) on delete set null,
  estado            text not null default 'enviada'
                    check (estado in ('enviada', 'correccion', 'espera', 'aceptada', 'rechazada')),
  nombre            text not null,
  apellidos         text not null,
  fecha_nacimiento  date not null,
  documento         text not null default '',
  direccion         text not null,
  codigo_postal     text not null,
  localidad         text not null,
  contactos         jsonb not null,   -- [{nombre, documento, relacion, telefono, email}]
  comentarios       text not null default '',
  mensaje_club      text not null default '',   -- visible para la familia
  equipo_id         uuid references public.equipos (id) on delete set null,
  jugador_id        uuid references public.jugadores (id) on delete set null,
  -- Consentimientos: se guarda el texto exacto que vio la familia.
  privacidad_at     timestamptz not null,
  privacidad_texto  text not null,
  autoriza_imagen   boolean not null,
  imagen_texto      text not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists idx_inscripciones_usuario on public.inscripciones (usuario_id);
create unique index if not exists inscripciones_sin_repetir
  on public.inscripciones (temporada_id, usuario_id, lower(nombre), lower(apellidos), fecha_nacimiento);

alter table public.temporadas    enable row level security;
alter table public.inscripciones enable row level security;

grant select on public.temporadas to anon;
grant select, insert, update, delete on public.temporadas to authenticated;
revoke all on public.inscripciones from anon, authenticated;
grant select, delete on public.inscripciones to authenticated;

drop policy if exists temporadas_select on public.temporadas;
create policy temporadas_select on public.temporadas for select using (true);
drop policy if exists temporadas_write on public.temporadas;
create policy temporadas_write on public.temporadas
  for all using (public.is_admin()) with check (public.is_admin());

-- Entrenadores y coordinadores no ven las solicitudes.
-- Crear y modificar solo es posible a través de las funciones de abajo.
drop policy if exists inscripciones_select on public.inscripciones;
create policy inscripciones_select on public.inscripciones
  for select using (public.is_admin() or (usuario_id = auth.uid() and public.es_familia_verificada()));
drop policy if exists inscripciones_delete on public.inscripciones;
create policy inscripciones_delete on public.inscripciones
  for delete using (public.is_admin());

-- ---------- 5) La familia envía o corrige una solicitud ----------
create or replace function public.guardar_inscripcion(
  p_id uuid, p_temporada uuid, p_datos jsonb, p_privacidad boolean, p_imagen boolean
) returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  t   public.temporadas;
  ins public.inscripciones;
  c   jsonb;
  cs  jsonb := '[]'::jsonb;
  v_nombre text := regexp_replace(trim(coalesce(p_datos ->> 'nombre', '')), '\s+', ' ', 'g');
  v_apellidos text := regexp_replace(trim(coalesce(p_datos ->> 'apellidos', '')), '\s+', ' ', 'g');
  v_doc text := upper(regexp_replace(coalesce(p_datos ->> 'documento', ''), '[^a-zA-Z0-9]', '', 'g'));
  v_dir text := trim(coalesce(p_datos ->> 'direccion', ''));
  v_cp text := trim(coalesce(p_datos ->> 'codigo_postal', ''));
  v_loc text := trim(coalesce(p_datos ->> 'localidad', ''));
  v_com text := trim(coalesce(p_datos ->> 'comentarios', ''));
  v_nac date;
  v_id uuid;
begin
  if not public.es_familia_verificada() then
    raise exception 'Entra con el enlace o código enviado a tu correo.';
  end if;

  if p_id is not null then
    select * into ins from public.inscripciones
      where id = p_id and usuario_id = auth.uid() for update;
    if not found then raise exception 'Solicitud no encontrada.'; end if;
    if ins.estado not in ('enviada', 'correccion') then
      raise exception 'El club ya ha tramitado esta solicitud. Contacta con el club para cambiarla.';
    end if;
    select * into t from public.temporadas where id = ins.temporada_id;
  else
    select * into t from public.temporadas where id = p_temporada and abierta;
    if not found then raise exception 'Las inscripciones no están abiertas.'; end if;
    if (select count(*) from public.inscripciones
        where usuario_id = auth.uid() and temporada_id = t.id) >= 10 then
      raise exception 'Has llegado al máximo de solicitudes. Contacta con el club.';
    end if;
  end if;

  if p_privacidad is not true then
    raise exception 'Debes aceptar la información de protección de datos.';
  end if;
  if p_imagen is null then
    raise exception 'Indica si autorizas o no el uso de la imagen.';
  end if;

  begin
    v_nac := (p_datos ->> 'fecha_nacimiento')::date;
  exception when others then
    raise exception 'La fecha de nacimiento no es válida.';
  end;
  if v_nac is null or v_nac > current_date - interval '3 years' or v_nac < date '1930-01-01' then
    raise exception 'La fecha de nacimiento no es válida.';
  end if;
  if v_nombre = '' or v_apellidos = '' or v_dir = '' or v_loc = '' then
    raise exception 'Faltan datos obligatorios.';
  end if;
  if v_cp !~ '^\d{5}$' then raise exception 'El código postal debe tener 5 cifras.'; end if;
  if greatest(length(v_nombre), length(v_apellidos), length(v_loc)) > 100
     or length(v_dir) > 200 or length(v_doc) > 20 or length(v_com) > 1000 then
    raise exception 'Algún campo es demasiado largo.';
  end if;

  if jsonb_typeof(p_datos -> 'contactos') is distinct from 'array'
     or jsonb_array_length(p_datos -> 'contactos') not between 1 and 2 then
    raise exception 'Indica uno o dos contactos.';
  end if;
  for c in select * from jsonb_array_elements(p_datos -> 'contactos') loop
    if trim(coalesce(c ->> 'nombre', '')) = '' or trim(coalesce(c ->> 'relacion', '')) = ''
       or coalesce(c ->> 'telefono', '') !~ '^\+?[0-9 ]{9,20}$'
       or coalesce(c ->> 'email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
       or length(c::text) > 600 then
      raise exception 'Revisa los datos de contacto: nombre, relación, teléfono y correo.';
    end if;
    if v_nac > current_date - interval '18 years' and coalesce(trim(c ->> 'documento'), '') = '' then
      raise exception 'Indica el DNI o NIE del padre, madre o tutor.';
    end if;
    -- Solo se guardan los campos conocidos.
    cs := cs || jsonb_build_object(
      'nombre', trim(c ->> 'nombre'),
      'relacion', trim(c ->> 'relacion'),
      'documento', upper(regexp_replace(coalesce(c ->> 'documento', ''), '[^a-zA-Z0-9]', '', 'g')),
      'telefono', trim(c ->> 'telefono'),
      'email', lower(trim(c ->> 'email')));
  end loop;

  if p_id is null then
    insert into public.inscripciones (
      temporada_id, usuario_id, nombre, apellidos, fecha_nacimiento, documento, direccion,
      codigo_postal, localidad, contactos, comentarios,
      privacidad_at, privacidad_texto, autoriza_imagen, imagen_texto)
    values (
      t.id, auth.uid(), v_nombre, v_apellidos, v_nac, v_doc, v_dir, v_cp, v_loc, cs, v_com,
      now(), t.texto_privacidad, p_imagen, t.texto_imagen)
    returning id into v_id;
  else
    update public.inscripciones set
      estado = 'enviada', nombre = v_nombre, apellidos = v_apellidos, fecha_nacimiento = v_nac,
      documento = v_doc, direccion = v_dir, codigo_postal = v_cp, localidad = v_loc,
      contactos = cs, comentarios = v_com, privacidad_at = now(),
      privacidad_texto = t.texto_privacidad, autoriza_imagen = p_imagen,
      imagen_texto = t.texto_imagen, updated_at = now()
    where id = p_id returning id into v_id;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'Ya has enviado una solicitud para este jugador en esta temporada.';
end;
$$;

-- ---------- 6) El club resuelve la solicitud ----------
-- p_version evita aceptar unos datos que la familia acaba de cambiar.
create or replace function public.resolver_inscripcion(
  p_id uuid, p_version timestamptz, p_estado text, p_mensaje text, p_equipo uuid
) returns void
language plpgsql
security definer set search_path = public
as $$
declare ins public.inscripciones;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into ins from public.inscripciones where id = p_id for update;
  if not found then raise exception 'Solicitud no encontrada.'; end if;
  if ins.updated_at is distinct from p_version then
    raise exception 'La solicitud ha cambiado mientras la revisabas. Vuelve a abrirla.';
  end if;
  if ins.jugador_id is not null then
    raise exception 'El jugador ya está en la plantilla. Cámbialo desde Jugadores.';
  end if;
  if p_estado = 'correccion' and trim(coalesce(p_mensaje, '')) = '' then
    raise exception 'Explica a la familia qué debe corregir.';
  end if;
  update public.inscripciones
    set estado = p_estado, mensaje_club = trim(coalesce(p_mensaje, '')),
        equipo_id = p_equipo, updated_at = now()
    where id = p_id;
end;
$$;

-- ---------- 7) Pasar una solicitud aceptada a la plantilla ----------
-- Separado de "aceptar": un jugador solo tiene un equipo, y aceptar en junio
-- la temporada siguiente no debe sacarlo del equipo en el que aún juega.
create or replace function public.alta_inscripcion(p_id uuid, p_jugador uuid)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  ins public.inscripciones;
  v_temporada text;
  v_jugador uuid;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into ins from public.inscripciones where id = p_id for update;
  if not found then raise exception 'Solicitud no encontrada.'; end if;
  if ins.estado <> 'aceptada' then raise exception 'Primero hay que aceptar la solicitud.'; end if;
  if ins.jugador_id is not null then raise exception 'El jugador ya está en la plantilla.'; end if;
  if ins.equipo_id is null then raise exception 'Asigna un equipo antes de pasarlo a la plantilla.'; end if;
  if p_jugador is not null and exists (
    select 1 from public.inscripciones where jugador_id = p_jugador and temporada_id = ins.temporada_id
  ) then
    raise exception 'Ese jugador ya está vinculado a otra solicitud de esta temporada.';
  end if;
  select nombre into v_temporada from public.temporadas where id = ins.temporada_id;

  if p_jugador is null then
    insert into public.jugadores (nombre_completo, equipo_id, temporada, activo, publicar_web)
    values (ins.nombre || ' ' || ins.apellidos, ins.equipo_id, v_temporada, true, ins.autoriza_imagen)
    returning id into v_jugador;
  else
    update public.jugadores
      set equipo_id = ins.equipo_id, temporada = v_temporada, activo = true,
          publicar_web = ins.autoriza_imagen
      where id = p_jugador returning id into v_jugador;
    if v_jugador is null then raise exception 'Jugador no encontrado.'; end if;
  end if;

  update public.inscripciones set jugador_id = v_jugador, updated_at = now() where id = p_id;
  return v_jugador;
end;
$$;

revoke execute on function public.guardar_inscripcion(uuid, uuid, jsonb, boolean, boolean) from public, anon;
revoke execute on function public.resolver_inscripcion(uuid, timestamptz, text, text, uuid) from public, anon;
revoke execute on function public.alta_inscripcion(uuid, uuid) from public, anon;
grant execute on function public.guardar_inscripcion(uuid, uuid, jsonb, boolean, boolean) to authenticated;
grant execute on function public.resolver_inscripcion(uuid, timestamptz, text, text, uuid) to authenticated;
grant execute on function public.alta_inscripcion(uuid, uuid) to authenticated;
