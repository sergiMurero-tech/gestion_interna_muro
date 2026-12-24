-- ============================================================
-- Inscripciones · Fase 3: cuotas, plazos y control de cobros
-- ============================================================
-- Ejecutar después de 0012 y ANTES de publicar la versión de la app que lo usa.
-- Se puede ejecutar más de una vez. No cobra nada: anota lo que hay que pagar
-- y lo que el club marca como cobrado.

-- ---------- 1) Configuración por temporada ----------
create table if not exists public.temporada_pagos (
  temporada_id       uuid primary key references public.temporadas (id) on delete cascade,
  cuotas             jsonb not null default '[]',   -- [{categoria, importe}] · categoria '' = el resto
  plazos             jsonb not null default '[]',   -- [{nombre, porcentaje, vence}]
  descuento_hermano  numeric(5,2) not null default 0 check (descuento_hermano between 0 and 90),
  instrucciones      text not null default '',      -- cómo pagar; lo leen las familias
  updated_at         timestamptz not null default now()
);

-- Cuota acordada con una familia: vacía = la normal, 0 = becado, otro importe = reducida.
-- Solo la ven la familia y los administradores. No se guarda el motivo.
alter table public.inscripciones add column if not exists cuota_especial numeric(8,2) check (cuota_especial >= 0);

-- ---------- 2) Recibos ----------
create table if not exists public.recibos (
  id              uuid primary key default gen_random_uuid(),
  temporada_id    uuid not null references public.temporadas (id) on delete restrict,
  inscripcion_id  uuid not null references public.inscripciones (id) on delete cascade,
  concepto        text not null check (length(trim(concepto)) between 1 and 150),
  importe         numeric(8,2) not null check (importe > 0),
  vence           date not null,
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'pagado', 'anulado')),
  metodo          text check (metodo in ('transferencia', 'bizum', 'efectivo', 'tarjeta', 'otro')),
  pagado_el       date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint recibos_pago_completo check ((estado = 'pagado') = (metodo is not null and pagado_el is not null))
);
create index if not exists idx_recibos_temporada on public.recibos (temporada_id, vence);
create index if not exists idx_recibos_inscripcion on public.recibos (inscripcion_id);

alter table public.temporada_pagos enable row level security;
alter table public.recibos         enable row level security;
revoke all on public.temporada_pagos, public.recibos from anon, authenticated;
grant select, insert, update, delete on public.temporada_pagos to authenticated;
grant select on public.recibos to authenticated;

drop policy if exists temporada_pagos_select on public.temporada_pagos;
create policy temporada_pagos_select on public.temporada_pagos
  for select using (public.is_admin() or public.es_familia_verificada());
drop policy if exists temporada_pagos_write on public.temporada_pagos;
create policy temporada_pagos_write on public.temporada_pagos
  for all using (public.is_admin()) with check (public.is_admin());

-- Quien ve la solicitud ve sus recibos. Solo se escriben con las funciones de abajo.
drop policy if exists recibos_select on public.recibos;
create policy recibos_select on public.recibos
  for select using (exists (select 1 from public.inscripciones i where i.id = inscripcion_id));

-- ---------- 3) Avisos nuevos ----------
alter table public.avisos drop constraint if exists avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in (
  'recibida', 'correccion', 'espera', 'aceptada', 'rechazada', 'documento', 'recordatorio',
  'cuotas', 'cuota_vencida'));

-- ---------- 4) Generar los recibos ----------
-- Igual que categoriaOrientativa() en src/lib/inscripciones.ts.
create or replace function public.categoria_por_edad(p_nacimiento date, p_temporada text)
returns text
language sql immutable set search_path = public
as $$
  select case
    when e < 6 then 'Querubín' when e < 8 then 'Prebenjamín' when e < 10 then 'Benjamín'
    when e < 12 then 'Alevín' when e < 14 then 'Infantil' when e < 16 then 'Cadete'
    when e < 19 then 'Juvenil' else 'Amateur' end
  from (select left(p_temporada, 4)::int - extract(year from p_nacimiento)::int as e) x;
$$;

create or replace function public.clave_categoria(p text)
returns text
language sql immutable set search_path = public
as $$ select translate(lower(trim(coalesce(p, ''))), 'áéíóúàèòü', 'aeiouaeou') $$;

-- Crea los recibos de las solicitudes aceptadas que aún no tienen.
-- La categoría es la del equipo asignado y, si no hay equipo, la que toca por edad.
-- Hermanos: el primero paga completo; los demás, con descuento.
create or replace function public.generar_recibos(p_temporada uuid)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  c        public.temporada_pagos;
  v_temp   text;
  i        record;
  p        record;
  v_base   numeric;
  v_total  numeric;
  v_resto  numeric;
  v_parte  numeric;
  v_desc   boolean;
  n_ok     integer := 0;
  n_sin    integer := 0;
  n_beca   integer := 0;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  -- El bloqueo evita recibos dobles si dos administradores pulsan a la vez.
  select * into c from public.temporada_pagos where temporada_id = p_temporada for update;
  if not found or jsonb_array_length(c.cuotas) = 0 or jsonb_array_length(c.plazos) = 0 then
    raise exception 'Configura antes las cuotas y los plazos de la temporada.';
  end if;
  if exists (select 1 from jsonb_array_elements(c.cuotas) x where coalesce((x ->> 'importe')::numeric, 0) <= 0) then
    raise exception 'Todas las cuotas deben tener un importe mayor que cero.';
  end if;
  if exists (select 1 from jsonb_array_elements(c.plazos) x
             where trim(coalesce(x ->> 'nombre', '')) = '' or coalesce(x ->> 'vence', '') = ''
                or coalesce((x ->> 'porcentaje')::numeric, 0) <= 0)
     or (select sum((x ->> 'porcentaje')::numeric) from jsonb_array_elements(c.plazos) x) <> 100 then
    raise exception 'Cada plazo necesita nombre, fecha y porcentaje, y los porcentajes deben sumar 100.';
  end if;
  select nombre into v_temp from public.temporadas where id = p_temporada;

  for i in
    select s.*, coalesce(nullif(trim(e.categoria), ''), public.categoria_por_edad(s.fecha_nacimiento, v_temp)) as cat
    from public.inscripciones s left join public.equipos e on e.id = s.equipo_id
    where s.temporada_id = p_temporada and s.estado = 'aceptada'
      and not exists (select 1 from public.recibos r where r.inscripcion_id = s.id and r.estado <> 'anulado')
    order by s.created_at, s.id
    for update of s
  loop
    if i.cuota_especial = 0 then n_beca := n_beca + 1; continue; end if;
    select (x ->> 'importe')::numeric into v_base from jsonb_array_elements(c.cuotas) x
      where public.clave_categoria(x ->> 'categoria') in (public.clave_categoria(i.cat), '')
      order by public.clave_categoria(x ->> 'categoria') = '' limit 1;
    v_base := coalesce(i.cuota_especial, v_base);
    if v_base is null then n_sin := n_sin + 1; continue; end if;

    -- El descuento no se suma a una cuota ya reducida.
    v_desc := c.descuento_hermano > 0 and i.cuota_especial is null and i.usuario_id is not null and exists (
      select 1 from public.recibos r join public.inscripciones h on h.id = r.inscripcion_id
      where h.usuario_id = i.usuario_id and h.id <> i.id and h.temporada_id = p_temporada and r.estado <> 'anulado');
    v_total := round(case when v_desc then v_base * (100 - c.descuento_hermano) / 100 else v_base end, 2);
    v_resto := v_total;

    for p in
      select trim(x ->> 'nombre') as nombre, (x ->> 'porcentaje')::numeric as pct, (x ->> 'vence')::date as vence,
             o = jsonb_array_length(c.plazos) as ultimo
      from jsonb_array_elements(c.plazos) with ordinality as t(x, o) order by o
    loop
      -- El último plazo recoge los céntimos del redondeo.
      v_parte := case when p.ultimo then v_resto else round(v_total * p.pct / 100, 2) end;
      v_resto := v_resto - v_parte;
      insert into public.recibos (temporada_id, inscripcion_id, concepto, importe, vence)
      values (p_temporada, i.id, left(p.nombre || case when v_desc then ' (descuento por hermano)' else '' end, 150), v_parte, p.vence);
    end loop;

    insert into public.avisos (inscripcion_id, tipo) values (i.id, 'cuotas')
      on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
    n_ok := n_ok + 1;
  end loop;
  return jsonb_build_object('generadas', n_ok, 'sin_cuota', n_sin, 'becados', n_beca);
end;
$$;

-- Beca (0), cuota reducida (importe) o cuota normal (vacío).
-- Anula los recibos pendientes para que se vuelvan a generar con el importe nuevo.
create or replace function public.fijar_cuota(p_inscripcion uuid, p_importe numeric)
returns void
language plpgsql
security definer set search_path = public
as $$
declare ins public.inscripciones;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into ins from public.inscripciones where id = p_inscripcion for update;
  if not found then raise exception 'Solicitud no encontrada.'; end if;
  if p_importe < 0 then raise exception 'El importe no puede ser negativo.'; end if;
  if p_importe is distinct from 0 and exists (
    select 1 from public.recibos where inscripcion_id = ins.id and estado = 'pagado'
  ) then
    raise exception 'Ya ha pagado algún recibo. Anula los pendientes y crea un recibo suelto con lo que falte.';
  end if;
  update public.inscripciones set cuota_especial = round(p_importe, 2) where id = ins.id;
  update public.recibos set estado = 'anulado', updated_at = clock_timestamp()
    where inscripcion_id = ins.id and estado = 'pendiente';
  delete from public.avisos where inscripcion_id = ins.id and estado = 'pendiente' and tipo in ('cuotas', 'cuota_vencida');
end;
$$;

-- Recibo suelto: un ajuste, la ropa, un torneo…
create or replace function public.crear_recibo(p_inscripcion uuid, p_concepto text, p_importe numeric, p_vence date)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  ins  public.inscripciones;
  v_id uuid;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into ins from public.inscripciones where id = p_inscripcion for update;
  if not found or ins.estado <> 'aceptada' then raise exception 'La solicitud tiene que estar aceptada.'; end if;
  if trim(coalesce(p_concepto, '')) = '' or coalesce(p_importe, 0) <= 0 or p_vence is null then
    raise exception 'Indica el concepto, un importe mayor que cero y la fecha límite.';
  end if;
  insert into public.recibos (temporada_id, inscripcion_id, concepto, importe, vence)
  values (ins.temporada_id, ins.id, left(trim(p_concepto), 150), round(p_importe, 2), p_vence)
  returning id into v_id;
  insert into public.avisos (inscripcion_id, tipo) values (ins.id, 'cuotas')
    on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
  return v_id;
end;
$$;

-- ---------- 5) Cobrar, deshacer o anular ----------
create or replace function public.cambiar_recibo(
  p_id uuid, p_version timestamptz, p_estado text, p_metodo text, p_fecha date
) returns void
language plpgsql
security definer set search_path = public
as $$
declare r public.recibos;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into r from public.recibos where id = p_id for update;
  if not found then raise exception 'Recibo no encontrado.'; end if;
  if r.updated_at is distinct from p_version then
    raise exception 'El recibo ha cambiado mientras lo mirabas. Vuelve a intentarlo.';
  end if;
  if not ((r.estado = 'pendiente' and p_estado in ('pagado', 'anulado')) or (r.estado = 'pagado' and p_estado = 'pendiente')) then
    raise exception 'No se puede hacer ese cambio en este recibo.';
  end if;
  if p_estado = 'pagado' and (p_metodo is null or p_fecha is null or p_fecha > current_date + 1) then
    raise exception 'Indica cómo y qué día se pagó.';
  end if;
  update public.recibos set estado = p_estado, updated_at = clock_timestamp(),
    metodo = case when p_estado = 'pagado' then p_metodo end,
    pagado_el = case when p_estado = 'pagado' then p_fecha end
  where id = p_id;
end;
$$;

-- Recordatorio a quien tenga recibos vencidos (como mucho uno cada 7 días).
create or replace function public.recordar_cuotas(p_temporada uuid)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  insert into public.avisos (inscripcion_id, tipo)
  select i.id, 'cuota_vencida' from public.inscripciones i
  where i.temporada_id = p_temporada and i.usuario_id is not null
    and exists (select 1 from public.recibos r where r.inscripcion_id = i.id and r.estado = 'pendiente' and r.vence < current_date)
    and not exists (select 1 from public.avisos a where a.inscripcion_id = i.id
                    and a.tipo = 'cuota_vencida' and a.created_at > now() - interval '7 days')
  on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- 6) Coherencia con la solicitud ----------
-- Si deja de estar aceptada, no se le reclama lo pendiente. Lo cobrado se conserva.
create or replace function public.anular_recibos_pendientes()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update public.recibos set estado = 'anulado', updated_at = clock_timestamp()
    where inscripcion_id = new.id and estado = 'pendiente';
  delete from public.avisos where inscripcion_id = new.id and estado = 'pendiente' and tipo in ('cuotas', 'cuota_vencida');
  return null;
end;
$$;
drop trigger if exists inscripciones_anular_recibos on public.inscripciones;
create trigger inscripciones_anular_recibos after update of estado on public.inscripciones
  for each row when (old.estado = 'aceptada' and new.estado <> 'aceptada')
  execute function public.anular_recibos_pendientes();

-- Una solicitud con cobros no se borra por descuido.
create or replace function public.proteger_cobros()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if exists (select 1 from public.recibos where inscripcion_id = old.id and estado = 'pagado') then
    raise exception 'Esta solicitud tiene pagos anotados y no se puede eliminar.';
  end if;
  return old;
end;
$$;
drop trigger if exists inscripciones_proteger_cobros on public.inscripciones;
create trigger inscripciones_proteger_cobros before delete on public.inscripciones
  for each row execute function public.proteger_cobros();

revoke execute on function public.generar_recibos(uuid) from public, anon;
revoke execute on function public.fijar_cuota(uuid, numeric) from public, anon;
revoke execute on function public.crear_recibo(uuid, text, numeric, date) from public, anon;
revoke execute on function public.cambiar_recibo(uuid, timestamptz, text, text, date) from public, anon;
revoke execute on function public.recordar_cuotas(uuid) from public, anon;
grant execute on function public.generar_recibos(uuid) to authenticated;
grant execute on function public.fijar_cuota(uuid, numeric) to authenticated;
grant execute on function public.crear_recibo(uuid, text, numeric, date) to authenticated;
grant execute on function public.cambiar_recibo(uuid, timestamptz, text, text, date) to authenticated;
grant execute on function public.recordar_cuotas(uuid) to authenticated;
