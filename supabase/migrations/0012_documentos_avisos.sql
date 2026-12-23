-- ============================================================
-- Inscripciones · Fase 2: documentos y avisos por correo
-- ============================================================
-- Ejecutar después de 0011. Se puede ejecutar más de una vez.

-- ---------- 1) Qué documentos pide cada temporada ----------
create table if not exists public.documentos_requeridos (
  id            uuid primary key default gen_random_uuid(),
  temporada_id  uuid not null references public.temporadas (id) on delete cascade,
  nombre        text not null check (length(trim(nombre)) between 1 and 100),
  ayuda         text not null default '',
  obligatorio   boolean not null default true,
  solo_menores  boolean not null default false,
  orden         integer not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists idx_doc_req_temporada on public.documentos_requeridos (temporada_id, orden);

-- ---------- 2) Documentos entregados (uno vigente por tipo) ----------
create table if not exists public.inscripcion_documentos (
  id              uuid primary key default gen_random_uuid(),
  inscripcion_id  uuid not null references public.inscripciones (id) on delete cascade,
  requerido_id    uuid not null references public.documentos_requeridos (id) on delete restrict,
  path            text unique,          -- null = validado y archivo ya borrado
  nombre_archivo  text not null default '',
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'valido', 'rechazado')),
  motivo          text not null default '',
  updated_at      timestamptz not null default now(),
  unique (inscripcion_id, requerido_id)
);

-- ---------- 3) Avisos por enviar ----------
create table if not exists public.avisos (
  id              uuid primary key default gen_random_uuid(),
  inscripcion_id  uuid not null references public.inscripciones (id) on delete cascade,
  tipo            text not null check (tipo in (
                    'recibida', 'correccion', 'espera', 'aceptada', 'rechazada', 'documento', 'recordatorio')),
  estado          text not null default 'pendiente'
                  check (estado in ('pendiente', 'enviando', 'enviado', 'error', 'caducado')),
  intentos        integer not null default 0,
  error           text not null default '',
  created_at      timestamptz not null default now(),
  tomado_at       timestamptz,
  enviado_at      timestamptz
);
create index if not exists idx_avisos_inscripcion on public.avisos (inscripcion_id);
-- Varios documentos rechazados seguidos generan un solo correo.
create unique index if not exists avisos_un_pendiente on public.avisos (inscripcion_id, tipo) where estado = 'pendiente';

alter table public.documentos_requeridos  enable row level security;
alter table public.inscripcion_documentos enable row level security;
alter table public.avisos                 enable row level security;

revoke all on public.documentos_requeridos, public.inscripcion_documentos, public.avisos from anon, authenticated;
grant select, insert, update, delete on public.documentos_requeridos to authenticated;
grant select on public.inscripcion_documentos, public.avisos to authenticated;

drop policy if exists doc_req_select on public.documentos_requeridos;
create policy doc_req_select on public.documentos_requeridos for select using (true);
drop policy if exists doc_req_write on public.documentos_requeridos;
create policy doc_req_write on public.documentos_requeridos
  for all using (public.is_admin()) with check (public.is_admin());

-- Se apoya en los permisos de inscripciones: quien ve la solicitud ve sus documentos.
drop policy if exists ins_doc_select on public.inscripcion_documentos;
create policy ins_doc_select on public.inscripcion_documentos
  for select using (exists (select 1 from public.inscripciones i where i.id = inscripcion_id));

drop policy if exists avisos_select on public.avisos;
create policy avisos_select on public.avisos for select using (public.is_admin());

-- ---------- 4) Archivos: bucket privado ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inscripciones', 'inscripciones', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Ruta de cada archivo: <id de solicitud>/<uuid>.<ext>
create or replace function public.es_doc_propio(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.es_familia_verificada() and exists (
    select 1 from public.inscripciones
    where id::text = split_part(p_name, '/', 1) and usuario_id = auth.uid()
  );
$$;

create or replace function public.puede_subir_doc(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.es_doc_propio(p_name)
    and p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|pdf)$'
    and exists (select 1 from public.inscripciones
                where id::text = split_part(p_name, '/', 1) and estado <> 'rechazada')
    and (select count(*) from storage.objects
         where bucket_id = 'inscripciones' and name like split_part(p_name, '/', 1) || '/%') < 30;
$$;

create or replace function public.doc_en_uso(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.inscripcion_documentos where path = p_name) $$;

drop policy if exists ins_archivo_select on storage.objects;
create policy ins_archivo_select on storage.objects
  for select using (bucket_id = 'inscripciones' and (public.is_admin() or public.es_doc_propio(name)));
drop policy if exists ins_archivo_insert on storage.objects;
create policy ins_archivo_insert on storage.objects
  for insert with check (bucket_id = 'inscripciones' and public.puede_subir_doc(name));
-- La familia solo puede borrar archivos que ya ha sustituido.
drop policy if exists ins_archivo_delete on storage.objects;
create policy ins_archivo_delete on storage.objects
  for delete using (
    bucket_id = 'inscripciones'
    and (public.is_admin() or (public.es_doc_propio(name) and not public.doc_en_uso(name)))
  );

-- ---------- 5) Entrega y revisión ----------
-- Registra un archivo ya subido. Devuelve la ruta del que sustituye, si lo hay.
create or replace function public.registrar_documento(
  p_inscripcion uuid, p_requerido uuid, p_path text, p_nombre text
) returns text
language plpgsql
security definer set search_path = public
as $$
declare
  ins public.inscripciones;
  ant public.inscripcion_documentos;
begin
  if not public.es_familia_verificada() then
    raise exception 'Entra con el enlace o código enviado a tu correo.';
  end if;
  select * into ins from public.inscripciones
    where id = p_inscripcion and usuario_id = auth.uid() for update;
  if not found then raise exception 'Solicitud no encontrada.'; end if;
  if ins.estado = 'rechazada' then raise exception 'Esta solicitud ya no admite documentos.'; end if;
  if not exists (select 1 from public.documentos_requeridos
                 where id = p_requerido and temporada_id = ins.temporada_id) then
    raise exception 'Este documento no corresponde a la temporada.';
  end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> p_inscripcion::text or not exists (
    select 1 from storage.objects where bucket_id = 'inscripciones' and name = p_path
  ) then
    raise exception 'No se ha encontrado el archivo subido.';
  end if;

  select * into ant from public.inscripcion_documentos
    where inscripcion_id = p_inscripcion and requerido_id = p_requerido for update;
  if ant.estado = 'valido' then raise exception 'El club ya ha validado este documento.'; end if;

  insert into public.inscripcion_documentos (inscripcion_id, requerido_id, path, nombre_archivo)
  values (p_inscripcion, p_requerido, p_path, left(coalesce(p_nombre, ''), 150))
  on conflict (inscripcion_id, requerido_id) do update
    set path = excluded.path, nombre_archivo = excluded.nombre_archivo,
        estado = 'pendiente', motivo = '', updated_at = now();
  return ant.path;
end;
$$;

-- p_path evita validar un archivo que la familia acaba de sustituir.
create or replace function public.revisar_documento(p_id uuid, p_path text, p_valido boolean, p_motivo text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare d public.inscripcion_documentos;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into d from public.inscripcion_documentos where id = p_id for update;
  if not found then raise exception 'Documento no encontrado.'; end if;
  if d.path is null or d.path is distinct from p_path then
    raise exception 'El documento ha cambiado mientras lo revisabas. Vuelve a abrir la solicitud.';
  end if;
  if p_valido is not true and trim(coalesce(p_motivo, '')) = '' then
    raise exception 'Explica a la familia por qué no vale el documento.';
  end if;
  update public.inscripcion_documentos
    set estado = case when p_valido then 'valido' else 'rechazado' end,
        motivo = case when p_valido then '' else trim(p_motivo) end, updated_at = now()
    where id = p_id;
  if p_valido is not true then
    insert into public.avisos (inscripcion_id, tipo) values (d.inscripcion_id, 'documento')
    on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
  end if;
end;
$$;

-- Tras borrar el archivo de un documento validado: queda constancia, sin la copia.
create or replace function public.olvidar_archivo(p_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  update public.inscripcion_documentos set path = null, nombre_archivo = '', updated_at = now()
    where id = p_id and estado = 'valido';
  if not found then raise exception 'Solo se puede borrar el archivo de un documento validado.'; end if;
end;
$$;

-- Obligatorios sin entregar o rechazados.
create or replace function public.documentos_que_faltan(p_inscripcion uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(r.nombre order by r.orden, r.nombre), '{}')
  from public.inscripciones i
  join public.documentos_requeridos r on r.temporada_id = i.temporada_id
  left join public.inscripcion_documentos d on d.inscripcion_id = i.id and d.requerido_id = r.id
  where i.id = p_inscripcion and r.obligatorio
    and (not r.solo_menores or i.fecha_nacimiento > current_date - interval '18 years')
    and (d.id is null or d.estado = 'rechazado');
$$;

-- ---------- 6) Avisos automáticos ----------
create or replace function public.avisar_inscripcion()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.avisos (inscripcion_id, tipo) values (new.id, 'recibida');
  elsif new.estado is distinct from old.estado then
    -- Si el club rectifica antes de que salga el correo, solo vale la última decisión.
    delete from public.avisos where inscripcion_id = new.id and estado = 'pendiente'
      and tipo in ('correccion', 'espera', 'aceptada', 'rechazada');
    if new.estado <> 'enviada' then
      insert into public.avisos (inscripcion_id, tipo) values (new.id, new.estado);
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists inscripciones_avisar on public.inscripciones;
create trigger inscripciones_avisar after insert or update of estado on public.inscripciones
  for each row execute function public.avisar_inscripcion();

-- Recordatorio a quien le falten documentos (como mucho uno cada 3 días).
create or replace function public.recordar_documentos(p_temporada uuid)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  insert into public.avisos (inscripcion_id, tipo)
  select i.id, 'recordatorio' from public.inscripciones i
  where i.temporada_id = p_temporada and i.usuario_id is not null
    and i.estado in ('enviada', 'correccion', 'aceptada')
    and cardinality(public.documentos_que_faltan(i.id)) > 0
    and not exists (select 1 from public.avisos a where a.inscripcion_id = i.id
                    and a.tipo = 'recordatorio' and a.created_at > now() - interval '3 days')
  on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Las dos siguientes solo las usa la función de servidor "enviar-avisos".
create or replace function public.tomar_avisos(p_max integer default 20)
returns table (id uuid, tipo text, para text, nombre text, temporada text, faltan text[])
language plpgsql
security definer set search_path = public
as $$
#variable_conflict use_column
begin
  -- Si el envío estuvo parado, no se mandan noticias viejas.
  update public.avisos set estado = 'caducado'
    where estado in ('pendiente', 'enviando') and created_at < now() - interval '3 days';
  -- Envíos que se quedaron a medias.
  update public.avisos set estado = 'error', error = 'Interrumpido demasiadas veces'
    where estado = 'enviando' and tomado_at < now() - interval '10 minutes' and intentos >= 5;

  return query
  with elegidos as (
    select a.id from public.avisos a
    where (a.estado = 'pendiente' and (a.tomado_at is null or a.tomado_at < now() - interval '4 minutes'))
       or (a.estado = 'enviando' and a.tomado_at < now() - interval '10 minutes')
    order by a.created_at limit p_max for update skip locked
  ), tomados as (
    update public.avisos a set estado = 'enviando', intentos = a.intentos + 1, tomado_at = now()
    from elegidos e where a.id = e.id returning a.id, a.tipo, a.inscripcion_id
  )
  select t.id, t.tipo, p.email, i.nombre, s.nombre, public.documentos_que_faltan(i.id)
  from tomados t
  join public.inscripciones i on i.id = t.inscripcion_id
  join public.temporadas s on s.id = i.temporada_id
  left join public.profiles p on p.id = i.usuario_id;
end;
$$;

create or replace function public.cerrar_aviso(p_id uuid, p_error text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if p_error is null then
    update public.avisos set estado = 'enviado', enviado_at = now(), error = '' where id = p_id;
    return;
  end if;
  begin
    update public.avisos set error = left(p_error, 300),
      estado = case when intentos >= 5 then 'error' else 'pendiente' end where id = p_id;
  exception when unique_violation then
    -- Ya hay otro aviso igual esperando: ese lo sustituye.
    delete from public.avisos where id = p_id;
  end;
end;
$$;

revoke execute on function public.registrar_documento(uuid, uuid, text, text) from public, anon;
revoke execute on function public.revisar_documento(uuid, text, boolean, text) from public, anon;
revoke execute on function public.olvidar_archivo(uuid) from public, anon;
revoke execute on function public.recordar_documentos(uuid) from public, anon;
grant execute on function public.registrar_documento(uuid, uuid, text, text) to authenticated;
grant execute on function public.revisar_documento(uuid, text, boolean, text) to authenticated;
grant execute on function public.olvidar_archivo(uuid) to authenticated;
grant execute on function public.recordar_documentos(uuid) to authenticated;
revoke execute on function public.documentos_que_faltan(uuid) from public, anon, authenticated;
revoke execute on function public.doc_en_uso(text) from public, anon;
grant execute on function public.doc_en_uso(text) to authenticated;
revoke execute on function public.tomar_avisos(integer) from public, anon, authenticated;
revoke execute on function public.cerrar_aviso(uuid, text) from public, anon, authenticated;
grant execute on function public.tomar_avisos(integer) to service_role;
grant execute on function public.cerrar_aviso(uuid, text) to service_role;
