-- ============================================================
-- Inscripciones · Fase 5: reserva de plaza y pago con tarjeta (Stripe)
-- ============================================================
-- Ejecutar después de 0015 y ANTES de publicar la versión de la app que lo usa.
-- Se puede ejecutar más de una vez. No cobra nada por sí sola: hasta que un
-- administrador active la tarjeta en Cuotas → Configurar, todo sigue como antes.
--
-- Los números de tarjeta nunca pasan por aquí: solo la referencia que da Stripe.
-- Regla principal: un recibo tiene como mucho UN intento vivo. Lo garantiza el
-- índice pagos_uno_vivo, no la app.

-- ---------- 1) Configuración y recibos ----------
alter table public.temporada_pagos add column if not exists reserva numeric(8,2) not null default 0 check (reserva >= 0);
alter table public.temporada_pagos add column if not exists tarjeta_activa boolean not null default false;

-- reserva = al enviar la solicitud · cuota = los plazos · suelto = ropa, torneos…
-- Solo los de tipo cuota se cobran solos.
alter table public.recibos add column if not exists tipo text not null default 'cuota' check (tipo in ('reserva', 'cuota', 'suelto'));
alter table public.recibos add column if not exists cobro_error text not null default '';
alter table public.recibos add column if not exists cobro_avisado_at timestamptz;

create or replace function public.hoy_madrid()
returns date language sql stable set search_path = public
as $$ select (now() at time zone 'Europe/Madrid')::date $$;

-- ---------- 2) Clientes, tarjetas autorizadas e intentos de cobro ----------
create table if not exists public.pago_clientes (
  usuario_id  uuid not null references public.profiles (id) on delete cascade,
  prueba      boolean not null,
  cliente     text not null,
  primary key (usuario_id, prueba)
);

create table if not exists public.pago_tarjetas (
  inscripcion_id  uuid primary key references public.inscripciones (id) on delete cascade,
  temporada_id    uuid not null references public.temporadas (id) on delete cascade,
  prueba          boolean not null,
  cliente         text not null,
  metodo          text not null,            -- referencia de Stripe (pm_…)
  marca           text not null default '',
  ultimos4        text not null default '',
  activa          boolean not null default true,
  tope            numeric(8,2) not null,    -- lo máximo que la familia ha autorizado cobrar
  texto           text not null,            -- autorización aceptada
  autorizado_at   timestamptz not null default now()
);

create table if not exists public.pagos (
  id              uuid primary key default gen_random_uuid(),
  temporada_id    uuid not null references public.temporadas (id) on delete cascade,
  inscripcion_id  uuid not null references public.inscripciones (id) on delete cascade,
  recibo_id       uuid references public.recibos (id) on delete cascade,  -- null = solo guardar la tarjeta
  origen          text not null check (origen in ('web', 'automatico')),
  -- abierto: la familia está en la página de pago · cobrando: cobro automático en curso
  -- revisar: no se sabe si se cobró · sobrante: cobrado cuando el recibo ya no lo necesitaba
  estado          text not null check (estado in ('abierto', 'cobrando', 'revisar', 'pagado', 'fallido', 'caducado', 'sobrante', 'devuelto')),
  importe         numeric(8,2) not null check (importe >= 0),
  devuelto        numeric(8,2) not null default 0,
  reclamado       boolean not null default false,
  prueba          boolean not null default false,
  sesion          text unique,
  intento         text unique,              -- pago en Stripe (pi_…)
  guardar         boolean not null default false,
  tarjeta_ok      boolean not null default false,
  tope            numeric(8,2) not null default 0,
  texto           text not null default '',
  datos           jsonb not null default '{}',
  error           text not null default '',
  definitivo      boolean not null default false,
  created_at      timestamptz not null default now(),
  tomado_at       timestamptz not null default now()
);
create unique index if not exists pagos_uno_vivo on public.pagos (recibo_id) where estado in ('abierto', 'cobrando', 'revisar');
create index if not exists idx_pagos_recibo on public.pagos (recibo_id);
create index if not exists idx_pagos_inscripcion on public.pagos (inscripcion_id);

alter table public.pago_clientes enable row level security;
alter table public.pago_tarjetas enable row level security;
alter table public.pagos         enable row level security;
revoke all on public.pago_clientes, public.pago_tarjetas, public.pagos from anon, authenticated;
-- La familia y el club ven qué tarjeta hay, no su referencia.
grant select (inscripcion_id, temporada_id, prueba, marca, ultimos4, activa, tope, autorizado_at) on public.pago_tarjetas to authenticated;
grant select (id, temporada_id, inscripcion_id, recibo_id, origen, estado, importe, devuelto, reclamado, prueba, intento, error, created_at) on public.pagos to authenticated;

drop policy if exists pago_tarjetas_select on public.pago_tarjetas;
create policy pago_tarjetas_select on public.pago_tarjetas
  for select using (exists (select 1 from public.inscripciones i where i.id = inscripcion_id));
drop policy if exists pagos_select on public.pagos;
create policy pagos_select on public.pagos for select using (public.is_admin());

-- ---------- 3) Avisos nuevos ----------
alter table public.avisos drop constraint if exists avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in (
  'recibida', 'correccion', 'espera', 'aceptada', 'rechazada', 'documento', 'recordatorio',
  'cuotas', 'cuota_vencida', 'cobro_proximo', 'cobro_fallido'));

-- ---------- 4) Reserva de plaza ----------
-- Al enviar la solicitud. No se crea si su categoría no paga cuota (p. ej. Amateur).
create or replace function public.crear_reserva()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  c public.temporada_pagos;
  v_cat text;
begin
  select * into c from public.temporada_pagos where temporada_id = new.temporada_id;
  if not found or c.reserva <= 0 then return null; end if;
  select public.categoria_por_edad(new.fecha_nacimiento, nombre) into v_cat from public.temporadas where id = new.temporada_id;
  if exists (select 1 from jsonb_array_elements(c.cuotas) x
             where public.clave_categoria(x ->> 'categoria') in (public.clave_categoria(v_cat), '')) then
    insert into public.recibos (temporada_id, inscripcion_id, concepto, importe, vence, tipo)
    values (new.temporada_id, new.id, 'Reserva de plaza', c.reserva, public.hoy_madrid() + 7, 'reserva');
  end if;
  return null;
end;
$$;
drop trigger if exists inscripciones_crear_reserva on public.inscripciones;
create trigger inscripciones_crear_reserva after insert on public.inscripciones
  for each row execute function public.crear_reserva();

-- ---------- 5) Funciones de 0013 que ahora tienen en cuenta la reserva ----------
-- La cuota del año es la misma: la reserva se descuenta y el resto se reparte.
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
    select s.*, coalesce(nullif(trim(e.categoria), ''), public.categoria_por_edad(s.fecha_nacimiento, v_temp)) as cat,
           coalesce((select sum(r.importe) from public.recibos r
                     where r.inscripcion_id = s.id and r.tipo = 'reserva' and r.estado <> 'anulado'), 0) as reserva
    from public.inscripciones s left join public.equipos e on e.id = s.equipo_id
    where s.temporada_id = p_temporada and s.estado = 'aceptada'
      and not exists (select 1 from public.recibos r where r.inscripcion_id = s.id and r.estado <> 'anulado' and r.tipo <> 'reserva')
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
      where h.usuario_id = i.usuario_id and h.id <> i.id and h.temporada_id = p_temporada
        and r.estado <> 'anulado' and r.tipo <> 'reserva');
    v_total := round(case when v_desc then v_base * (100 - c.descuento_hermano) / 100 else v_base end, 2) - i.reserva;
    if v_total <= 0 then
      raise exception 'La cuota de % % no supera lo que ya tiene como reserva.', i.nombre, i.apellidos;
    end if;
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

-- Haber pagado la reserva no impide acordar después una cuota reducida.
create or replace function public.fijar_cuota(p_inscripcion uuid, p_importe numeric)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  ins public.inscripciones;
  v_reserva numeric;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  select * into ins from public.inscripciones where id = p_inscripcion for update;
  if not found then raise exception 'Solicitud no encontrada.'; end if;
  if p_importe < 0 then raise exception 'El importe no puede ser negativo.'; end if;
  if p_importe is distinct from 0 and exists (
    select 1 from public.recibos where inscripcion_id = ins.id and estado = 'pagado' and tipo <> 'reserva'
  ) then
    raise exception 'Ya ha pagado algún recibo. Anula los pendientes y crea un recibo suelto con lo que falte.';
  end if;
  select coalesce(sum(importe), 0) into v_reserva from public.recibos
    where inscripcion_id = ins.id and tipo = 'reserva' and estado <> 'anulado';
  if p_importe > 0 and p_importe <= v_reserva then
    raise exception 'El total del año incluye la reserva y tiene que ser mayor que ella (% €).', v_reserva;
  end if;
  update public.inscripciones set cuota_especial = round(p_importe, 2) where id = ins.id;
  update public.recibos set estado = 'anulado', updated_at = clock_timestamp()
    where inscripcion_id = ins.id and estado = 'pendiente' and (tipo <> 'reserva' or p_importe = 0);
  delete from public.avisos where inscripcion_id = ins.id and estado = 'pendiente' and tipo in ('cuotas', 'cuota_vencida');
end;
$$;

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
  insert into public.recibos (temporada_id, inscripcion_id, concepto, importe, vence, tipo)
  values (ins.temporada_id, ins.id, left(trim(p_concepto), 150), round(p_importe, 2), p_vence, 'suelto')
  returning id into v_id;
  insert into public.avisos (inscripcion_id, tipo) values (ins.id, 'cuotas')
    on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
  return v_id;
end;
$$;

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
  if r.estado = 'pagado' and exists (select 1 from public.pagos where recibo_id = r.id and estado = 'pagado') then
    raise exception 'Se pagó con tarjeta en la web. Devuelve el dinero desde Stripe y el recibo se actualizará solo.';
  end if;
  if exists (select 1 from public.pagos where recibo_id = r.id and estado = 'cobrando') then
    raise exception 'Se está cobrando con tarjeta ahora mismo. Espera unos minutos y vuelve a mirarlo.';
  end if;
  if exists (select 1 from public.pagos where recibo_id = r.id and estado = 'abierto') then
    raise exception 'La familia tiene abierta la página de pago de este recibo. Espera una hora y vuelve a mirarlo.';
  end if;
  update public.pagos set estado = 'caducado' where recibo_id = r.id and estado = 'revisar';
  update public.recibos set estado = p_estado, updated_at = clock_timestamp(), cobro_error = '',
    metodo = case when p_estado = 'pagado' then p_metodo end,
    pagado_el = case when p_estado = 'pagado' then p_fecha end
  where id = p_id;
end;
$$;

-- Si deja de estar aceptada, no se le reclaman los plazos. Si se rechaza, tampoco
-- la reserva, y la tarjeta deja de poder cobrarse.
create or replace function public.anular_recibos_pendientes()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update public.recibos set estado = 'anulado', updated_at = clock_timestamp()
    where inscripcion_id = new.id and estado = 'pendiente' and (tipo <> 'reserva' or new.estado = 'rechazada');
  if new.estado = 'rechazada' then
    update public.pago_tarjetas set activa = false where inscripcion_id = new.id;
  end if;
  delete from public.avisos where inscripcion_id = new.id and estado = 'pendiente' and tipo in ('cuotas', 'cuota_vencida');
  return null;
end;
$$;
drop trigger if exists inscripciones_anular_recibos on public.inscripciones;
create trigger inscripciones_anular_recibos after update of estado on public.inscripciones
  for each row when (old.estado <> new.estado and (old.estado = 'aceptada' or new.estado = 'rechazada'))
  execute function public.anular_recibos_pendientes();

-- Una solicitud con cobros no se borra. Los hechos con Stripe en modo de prueba
-- no son dinero: esos no cuentan. La app lo pregunta antes de borrar los documentos.
create or replace function public.tiene_cobros(p_inscripcion uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.recibos r where r.inscripcion_id = p_inscripcion and r.estado = 'pagado'
                 and not exists (select 1 from public.pagos p where p.recibo_id = r.id and p.estado = 'pagado' and p.prueba))
      or exists (select 1 from public.pagos where inscripcion_id = p_inscripcion and recibo_id is not null and not prueba
                 and (estado in ('cobrando', 'revisar', 'pagado', 'sobrante')
                      -- Sin sesión, la familia no llegó a tener dónde pagar.
                      or (estado = 'abierto' and (sesion is not null or created_at > now() - interval '5 minutes'))));
$$;

create or replace function public.proteger_cobros()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if public.tiene_cobros(old.id) then
    raise exception 'Esta solicitud tiene pagos anotados y no se puede eliminar.';
  end if;
  return old;
end;
$$;

create or replace function public.puede_eliminarse(p_inscripcion uuid)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  return not public.tiene_cobros(p_inscripcion);
end;
$$;

-- Al pagar o anular un recibo se retiran los correos que ya no tocan.
create or replace function public.limpiar_avisos_cobro()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  delete from public.avisos a where a.inscripcion_id = new.inscripcion_id and a.estado = 'pendiente' and (
    (a.tipo = 'cobro_proximo' and not exists (select 1 from public.recibos r where r.inscripcion_id = new.inscripcion_id
       and r.estado = 'pendiente' and r.cobro_avisado_at is not null))
    or (a.tipo = 'cobro_fallido' and not exists (select 1 from public.recibos r where r.inscripcion_id = new.inscripcion_id
       and r.estado = 'pendiente' and r.cobro_error <> ''))
    or (a.tipo = 'cuota_vencida' and not exists (select 1 from public.recibos r where r.inscripcion_id = new.inscripcion_id
       and r.estado = 'pendiente' and r.vence < public.hoy_madrid())));
  return null;
end;
$$;
drop trigger if exists recibos_limpiar_avisos on public.recibos;
create trigger recibos_limpiar_avisos after update of estado on public.recibos
  for each row when (old.estado = 'pendiente' and new.estado <> 'pendiente')
  execute function public.limpiar_avisos_cobro();

-- ---------- 6) Lo que la familia autoriza ----------
-- Lo máximo que se podrá cobrar después de pagar p_recibo. Antes de saber la
-- categoría definitiva se toma la cuota más alta: nunca se cobra más de esto.
create or replace function public.tope_cobro(p_inscripcion uuid, p_recibo uuid)
returns numeric
language sql stable security definer set search_path = public
as $$
  select case
    when i.cuota_especial = 0 or i.estado = 'rechazada' then 0
    when exists (select 1 from public.recibos r where r.inscripcion_id = i.id and r.tipo = 'cuota' and r.estado <> 'anulado') then
      coalesce((select sum(r.importe) from public.recibos r where r.inscripcion_id = i.id and r.tipo = 'cuota'
                and r.estado = 'pendiente' and r.id is distinct from p_recibo), 0)
    else greatest(0, coalesce(i.cuota_especial,
             (select max((x ->> 'importe')::numeric) from public.temporada_pagos c, jsonb_array_elements(c.cuotas) x where c.temporada_id = i.temporada_id), 0)
           - coalesce((select sum(r.importe) from public.recibos r where r.inscripcion_id = i.id and r.tipo = 'reserva' and r.estado <> 'anulado'), 0))
  end
  from public.inscripciones i where i.id = p_inscripcion;
$$;

create or replace function public.condiciones_cobro(p_inscripcion uuid, p_recibo uuid)
returns numeric
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.es_familia_verificada() or not exists (
    select 1 from public.inscripciones where id = p_inscripcion and usuario_id = auth.uid()) then
    raise exception 'Solicitud no encontrada.';
  end if;
  return public.tope_cobro(p_inscripcion, p_recibo);
end;
$$;

-- Empieza un pago (p_recibo) o solo guarda la tarjeta (p_recibo vacío).
-- p_tope es el máximo que ha leído la familia: si ha cambiado, no vale.
create or replace function public.iniciar_pago(p_inscripcion uuid, p_recibo uuid, p_guardar boolean, p_tope numeric)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  ins public.inscripciones;
  c   public.temporada_pagos;
  r   public.recibos;
  v   public.pagos;
  v_guardar boolean := coalesce(p_guardar, false) or p_recibo is null;
  v_tope numeric := 0;
  v_temp text;
  v_igual boolean := true;
begin
  if not public.es_familia_verificada() then
    raise exception 'Entra con el enlace o código enviado a tu correo.';
  end if;
  select * into ins from public.inscripciones where id = p_inscripcion and usuario_id = auth.uid() for update;
  if not found or ins.estado = 'rechazada' then raise exception 'Solicitud no encontrada.'; end if;
  select * into c from public.temporada_pagos where temporada_id = ins.temporada_id;
  if not found or not c.tarjeta_activa then raise exception 'El pago con tarjeta no está disponible.'; end if;
  select nombre into v_temp from public.temporadas where id = ins.temporada_id;

  if p_recibo is not null then
    select * into r from public.recibos where id = p_recibo and inscripcion_id = ins.id for update;
    if not found or r.estado <> 'pendiente' then raise exception 'Este recibo ya no está pendiente.'; end if;
  elsif (select count(*) from public.pagos where inscripcion_id = ins.id and recibo_id is null
         and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Demasiados intentos. Prueba dentro de una hora.';
  end if;

  if v_guardar then
    v_tope := public.tope_cobro(ins.id, p_recibo);
    if v_tope <= 0 then raise exception 'No hay más plazos que cobrar en esta tarjeta.'; end if;
    if p_tope is distinct from v_tope then raise exception 'Los importes han cambiado. Recarga la página.'; end if;
  end if;

  if p_recibo is not null then
    select * into v from public.pagos where recibo_id = r.id and estado in ('abierto', 'cobrando', 'revisar') for update;
    if found then
      if v.estado <> 'abierto' then raise exception 'Hay un cobro en marcha para este recibo. Espera unos minutos.'; end if;
      v_igual := v.guardar = v_guardar and v.tope = v_tope and v.importe = r.importe;
    end if;
  end if;
  if v.id is null then
    insert into public.pagos (temporada_id, inscripcion_id, recibo_id, origen, estado, importe, guardar, tope, texto, datos)
    values (ins.temporada_id, ins.id, r.id, 'web', 'abierto', coalesce(r.importe, 0), v_guardar, v_tope,
      case when v_guardar then format('Autorizo al Muro CF a guardar mi tarjeta en Stripe y a cobrar en ella los plazos pendientes de la cuota %s, hasta %s € en total. Plazos previstos: %s. Recibiré un correo con el importe y la fecha antes de cada cobro y puedo retirar este permiso en cualquier momento.',
        v_temp, v_tope, (select string_agg(coalesce(x ->> 'nombre', '') || ' (' || to_char((x ->> 'vence')::date, 'DD/MM/YYYY') || ')', ', ' order by o) from jsonb_array_elements(c.plazos) with ordinality as t(x, o))) else '' end,
      jsonb_build_object('descripcion', 'Muro CF · ' || coalesce(r.concepto, 'Tarjeta') || ' ' || v_temp || coalesce(' · ' || upper(left(r.id::text, 8)), '')))
    returning * into v;
  end if;
  return jsonb_build_object('pago', v.id, 'sesion', v.sesion, 'igual', v_igual, 'importe', v.importe, 'guardar', v.guardar,
    'recibo', v.recibo_id, 'creado', extract(epoch from v.created_at)::int, 'descripcion', v.datos ->> 'descripcion', 'usuario', ins.usuario_id,
    'email', (select email from public.profiles where id = ins.usuario_id));
end;
$$;

-- Últimos pagos web sin cerrar de una solicitud propia, para comprobarlos al volver de Stripe.
create or replace function public.pagos_abiertos(p_inscripcion uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('pago', x.id, 'sesion', x.sesion)), '[]') from (
    select p.id, p.sesion from public.pagos p join public.inscripciones i on i.id = p.inscripcion_id
    where i.id = p_inscripcion and i.usuario_id = auth.uid() and public.es_familia_verificada()
      and p.estado = 'abierto' and p.sesion is not null
    order by p.created_at desc limit 3) x;
$$;

-- La familia retira el permiso. Devuelve la referencia para olvidarla también en Stripe.
create or replace function public.quitar_tarjeta(p_inscripcion uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare v text;
begin
  if not public.es_familia_verificada() then
    raise exception 'Entra con el enlace o código enviado a tu correo.';
  end if;
  update public.pago_tarjetas t set activa = false from public.inscripciones i
    where t.inscripcion_id = p_inscripcion and i.id = t.inscripcion_id and i.usuario_id = auth.uid()
    returning t.metodo into v;
  if v is null then raise exception 'Solicitud no encontrada.'; end if;
  delete from public.avisos where inscripcion_id = p_inscripcion and estado = 'pendiente' and tipo = 'cobro_proximo';
  -- Si más adelante pone otra tarjeta, hay que volver a avisar antes de cobrar.
  update public.recibos set cobro_avisado_at = null where inscripcion_id = p_inscripcion and estado = 'pendiente';
  return v;
end;
$$;

-- ---------- 7) Solo para la función de servidor "pagos" ----------
create or replace function public.cliente_pago(p_usuario uuid, p_prueba boolean, p_cliente text)
returns text
language plpgsql
security definer set search_path = public
as $$
begin
  if p_cliente is not null then
    insert into public.pago_clientes values (p_usuario, p_prueba, p_cliente) on conflict do nothing;
  end if;
  return (select cliente from public.pago_clientes where usuario_id = p_usuario and prueba = p_prueba);
end;
$$;

create or replace function public.anotar_sesion(p_pago uuid, p_sesion text, p_prueba boolean)
returns void
language sql security definer set search_path = public
as $$ update public.pagos set sesion = p_sesion, prueba = p_prueba where id = p_pago $$;

-- El dinero ha llegado. Se puede llamar varias veces: solo cuenta la primera.
create or replace function public.confirmar_pago(p_pago uuid, p_intento text, p_centimos integer, p_prueba boolean)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  r public.recibos;
  v public.pagos;
begin
  -- Siempre se bloquea antes el recibo que el pago, para no cruzarse con otras funciones.
  select x.* into r from public.recibos x join public.pagos p on p.recibo_id = x.id where p.id = p_pago for update of x;
  select * into v from public.pagos where id = p_pago for update;
  if v.id is null then return 'desconocido'; end if;
  if v.estado in ('pagado', 'sobrante', 'devuelto') then return v.estado; end if;
  if v.recibo_id is null or p_centimos <> round(v.importe * 100) then
    raise exception 'El importe cobrado no coincide con el del pago %.', p_pago;
  end if;
  if r.estado = 'pendiente' and r.importe = v.importe then
    update public.pagos set estado = 'pagado', intento = p_intento, prueba = p_prueba, error = '' where id = v.id;
    update public.recibos set estado = 'pagado', metodo = 'tarjeta', pagado_el = public.hoy_madrid(), cobro_error = '',
      updated_at = clock_timestamp() where id = r.id;
    return 'pagado';
  end if;
  update public.pagos set estado = 'sobrante', intento = p_intento, prueba = p_prueba,
    error = 'Se cobró cuando el recibo ya no estaba pendiente.' where id = v.id;
  return 'sobrante';
end;
$$;

-- Guarda la tarjeta autorizada. Devuelve la anterior si ya no se usa.
create or replace function public.guardar_tarjeta(p_pago uuid, p_cliente text, p_metodo text, p_marca text, p_ultimos4 text, p_prueba boolean)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  v   public.pagos;
  ant public.pago_tarjetas;
begin
  select * into v from public.pagos where id = p_pago for update;
  if v.id is null or not v.guardar or v.tarjeta_ok then return null; end if;
  update public.pagos set tarjeta_ok = true, prueba = p_prueba, estado = case when recibo_id is null then 'pagado' else estado end where id = v.id;
  select * into ant from public.pago_tarjetas where inscripcion_id = v.inscripcion_id for update;
  -- Una autorización más antigua que la vigente no la sustituye.
  if ant.autorizado_at > v.created_at or exists (select 1 from public.inscripciones where id = v.inscripcion_id and estado = 'rechazada') then
    return p_metodo;
  end if;
  insert into public.pago_tarjetas (inscripcion_id, temporada_id, prueba, cliente, metodo, marca, ultimos4, tope, texto)
  values (v.inscripcion_id, v.temporada_id, p_prueba, p_cliente, p_metodo, p_marca, p_ultimos4, v.tope, v.texto)
  on conflict (inscripcion_id) do update set prueba = excluded.prueba, cliente = excluded.cliente, metodo = excluded.metodo,
    marca = excluded.marca, ultimos4 = excluded.ultimos4, tope = excluded.tope, texto = excluded.texto,
    activa = true, autorizado_at = now();
  update public.recibos set cobro_error = '' where inscripcion_id = v.inscripcion_id and estado = 'pendiente';
  delete from public.avisos where inscripcion_id = v.inscripcion_id and estado = 'pendiente' and tipo = 'cobro_fallido';
  return case when ant.metodo <> p_metodo and ant.prueba = p_prueba then ant.metodo end;
end;
$$;

-- El intento no ha acabado en cobro. caducado = no cuenta como fallo.
create or replace function public.cerrar_pago(p_pago uuid, p_estado text, p_error text, p_definitivo boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v public.pagos;
begin
  if p_estado not in ('fallido', 'caducado') then raise exception 'Estado no válido.'; end if;
  perform 1 from public.recibos x join public.pagos p on p.recibo_id = x.id where p.id = p_pago for update of x;
  update public.pagos set estado = p_estado, error = left(coalesce(p_error, ''), 300), definitivo = coalesce(p_definitivo, false)
    where id = p_pago and estado in ('abierto', 'cobrando', 'revisar') returning * into v;
  if v.id is null or v.origen <> 'automatico' or p_estado <> 'fallido' then return; end if;
  update public.recibos set cobro_error = v.error where id = v.recibo_id and estado = 'pendiente';
  if found then
    insert into public.avisos (inscripcion_id, tipo) values (v.inscripcion_id, 'cobro_fallido')
      on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
  end if;
end;
$$;

-- Devolución hecha en Stripe (p_devuelto) o reclamación del titular (p_reclamado).
create or replace function public.anotar_devolucion(p_intento text, p_devuelto integer, p_reclamado boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v public.pagos;
begin
  perform 1 from public.recibos x join public.pagos p on p.recibo_id = x.id where p.intento = p_intento for update of x;
  update public.pagos set devuelto = greatest(devuelto, coalesce(p_devuelto, 0) / 100.0), reclamado = reclamado or coalesce(p_reclamado, false)
    where intento = p_intento returning * into v;
  if v.id is null or v.estado not in ('pagado', 'sobrante') or v.devuelto < v.importe then return; end if;
  update public.pagos set estado = 'devuelto' where id = v.id;
  if v.estado = 'pagado' then
    update public.recibos set estado = 'anulado', metodo = null, pagado_el = null, updated_at = clock_timestamp()
      where id = v.recibo_id and estado = 'pagado';
  end if;
end;
$$;

-- Avisa por correo 5 días antes de cada cobro automático.
create or replace function public.preparar_cobros(p_prueba boolean)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select x.id, x.inscripcion_id, x.importe, t.tope,
      coalesce((select sum(p.importe) from public.pagos p where p.inscripcion_id = x.inscripcion_id and p.origen = 'automatico'
                and p.estado in ('cobrando', 'revisar', 'pagado') and p.created_at >= t.autorizado_at), 0) as usado
    from public.recibos x
    join public.inscripciones i on i.id = x.inscripcion_id and i.estado = 'aceptada' and i.usuario_id is not null
    join public.pago_tarjetas t on t.inscripcion_id = i.id and t.activa and t.prueba = p_prueba
    join public.temporada_pagos c on c.temporada_id = x.temporada_id and c.tarjeta_activa
    where x.estado = 'pendiente' and x.tipo = 'cuota' and x.vence <= public.hoy_madrid() + 5
      and (x.cobro_avisado_at is null or not exists (
        select 1 from public.avisos a where a.inscripcion_id = i.id and a.tipo = 'cobro_proximo'
          and (a.estado in ('pendiente', 'enviando') or (a.estado = 'enviado' and a.enviado_at >= x.cobro_avisado_at))))
    order by x.vence, x.id for update of x skip locked
  loop
    if r.usado + r.importe > r.tope then
      update public.recibos set cobro_error = 'Supera lo que autorizó la familia' where id = r.id;
      continue;
    end if;
    insert into public.avisos (inscripcion_id, tipo) values (r.inscripcion_id, 'cobro_proximo')
      on conflict (inscripcion_id, tipo) where estado = 'pendiente' do nothing;
    update public.recibos set cobro_avisado_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Reserva los cobros que tocan hoy y los devuelve para que la función los haga.
-- Condiciones: solicitud aceptada, tarjeta con permiso, dentro del tope, correo
-- enviado al menos 2 días antes y ningún otro pago vivo del mismo recibo.
create or replace function public.tomar_cobros(p_prueba boolean, p_max integer)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  r record;
  v public.pagos;
  v_lista jsonb := '[]';
  v_temp text;
begin
  -- Pasadas 20 horas no es seguro repetir la orden: lo mira una persona.
  update public.pagos p set estado = 'revisar', error = 'No sabemos si se cobró. Compruébalo en Stripe.'
    where p.estado = 'cobrando' and p.prueba = p_prueba and p.tomado_at < now() - interval '10 minutes'
      and (p.created_at < now() - interval '20 hours'
           or not exists (select 1 from public.recibos x where x.id = p.recibo_id and x.estado = 'pendiente'));
  -- Interrumpidos: se repite la MISMA orden (mismo id), que Stripe no cobra dos veces.
  for v in
    update public.pagos set tomado_at = now() where id in (
      select id from public.pagos where estado = 'cobrando' and prueba = p_prueba and tomado_at < now() - interval '10 minutes'
      order by created_at limit p_max for update skip locked) returning *
  loop
    v_lista := v_lista || (v.datos || jsonb_build_object('pago', v.id, 'centimos', round(v.importe * 100)::int));
  end loop;

  for r in
    select x.*, t.cliente, t.metodo as tarjeta, t.tope, t.autorizado_at, pr.email
    from public.recibos x
    join public.inscripciones i on i.id = x.inscripcion_id and i.estado = 'aceptada'
    join public.pago_tarjetas t on t.inscripcion_id = i.id and t.activa and t.prueba = p_prueba
    join public.temporada_pagos c on c.temporada_id = x.temporada_id and c.tarjeta_activa
    join public.profiles pr on pr.id = i.usuario_id
    where x.estado = 'pendiente' and x.tipo = 'cuota' and x.vence <= public.hoy_madrid()
      and exists (select 1 from public.avisos a where a.inscripcion_id = i.id and a.tipo = 'cobro_proximo' and a.estado = 'enviado'
                  and a.enviado_at >= x.cobro_avisado_at
                  and (a.enviado_at at time zone 'Europe/Madrid')::date + 2 <= public.hoy_madrid())
      and not exists (select 1 from public.pagos p where p.recibo_id = x.id and p.estado in ('abierto', 'cobrando', 'revisar'))
      -- Con la misma tarjeta: 3 intentos como mucho, separados 3 días, y ninguno más si el fallo no tiene arreglo.
      and not exists (select 1 from public.pagos p where p.recibo_id = x.id and p.origen = 'automatico' and p.estado = 'fallido'
                      and p.created_at >= t.autorizado_at and (p.definitivo or p.created_at > now() - interval '3 days'))
      and (select count(*) from public.pagos p where p.recibo_id = x.id and p.origen = 'automatico' and p.estado = 'fallido'
           and p.created_at >= t.autorizado_at) < 3
    order by x.vence, x.id for update of x skip locked
  loop
    exit when jsonb_array_length(v_lista) >= p_max;
    if r.importe + coalesce((select sum(p.importe) from public.pagos p where p.inscripcion_id = r.inscripcion_id and p.origen = 'automatico'
        and p.estado in ('cobrando', 'revisar', 'pagado') and p.created_at >= r.autorizado_at), 0) > r.tope then
      update public.recibos set cobro_error = 'Supera lo que autorizó la familia' where id = r.id;
      continue;
    end if;
    select nombre into v_temp from public.temporadas where id = r.temporada_id;
    insert into public.pagos (temporada_id, inscripcion_id, recibo_id, origen, estado, importe, prueba, datos)
    values (r.temporada_id, r.inscripcion_id, r.id, 'automatico', 'cobrando', r.importe, p_prueba, jsonb_build_object(
      'cliente', r.cliente, 'tarjeta', r.tarjeta, 'email', r.email,
      'descripcion', 'Muro CF · ' || r.concepto || ' ' || v_temp || ' · ' || upper(left(r.id::text, 8))))
    returning * into v;
    v_lista := v_lista || (v.datos || jsonb_build_object('pago', v.id, 'centimos', round(v.importe * 100)::int));
  end loop;
  return v_lista;
end;
$$;

-- Páginas de pago abiertas hace más de 40 minutos (caducan a la hora).
create or replace function public.sesiones_por_revisar(p_prueba boolean, p_max integer)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
begin
  -- Sin sesión anotada nadie recibió la dirección de pago.
  update public.pagos set estado = 'caducado' where estado = 'abierto' and sesion is null and created_at < now() - interval '40 minutes';
  return (select coalesce(jsonb_agg(jsonb_build_object('pago', x.id, 'sesion', x.sesion)), '[]') from (
    select id, sesion from public.pagos where estado = 'abierto' and prueba = p_prueba and sesion is not null
      and created_at < now() - interval '40 minutes' order by created_at limit p_max) x);
end;
$$;

-- Importe y fecha para el correo previo al cobro. Vacío = ya no hay nada que cobrar.
create or replace function public.cobro_aviso(p_id uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when count(*) > 0 then jsonb_build_object('importe', sum(r.importe),
      'fecha', greatest(max(r.vence), public.hoy_madrid() + 2), 'ultimos4', max(t.ultimos4)) end
  from public.avisos a
  join public.pago_tarjetas t on t.inscripcion_id = a.inscripcion_id and t.activa
  join public.recibos r on r.inscripcion_id = a.inscripcion_id and r.estado = 'pendiente' and r.tipo = 'cuota'
    and r.cobro_avisado_at is not null and r.vence <= public.hoy_madrid() + 5
  where a.id = p_id;
$$;

-- ---------- 8) El club ha mirado en Stripe un cobro dudoso y no se hizo ----------
create or replace function public.descartar_cobro(p_recibo uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede hacer esto.'; end if;
  perform 1 from public.recibos where id = p_recibo for update;
  update public.pagos set estado = 'caducado' where recibo_id = p_recibo and estado = 'revisar';
  if not found then raise exception 'Este recibo no tiene ningún cobro por revisar.'; end if;
end;
$$;

-- ---------- 9) Quién puede usar cada función ----------
do $$
declare f text;
begin
  foreach f in array array[
    'condiciones_cobro(uuid,uuid)', 'iniciar_pago(uuid,uuid,boolean,numeric)', 'pagos_abiertos(uuid)', 'quitar_tarjeta(uuid)', 'descartar_cobro(uuid)', 'puede_eliminarse(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array[
    'cliente_pago(uuid,boolean,text)', 'anotar_sesion(uuid,text,boolean)', 'confirmar_pago(uuid,text,integer,boolean)',
    'guardar_tarjeta(uuid,text,text,text,text,boolean)', 'cerrar_pago(uuid,text,text,boolean)', 'anotar_devolucion(text,integer,boolean)',
    'preparar_cobros(boolean)', 'tomar_cobros(boolean,integer)', 'sesiones_por_revisar(boolean,integer)', 'cobro_aviso(uuid)', 'tope_cobro(uuid,uuid)', 'tiene_cobros(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
