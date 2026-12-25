-- Muro CF - Autorizar los plazos es obligatorio al pagar con tarjeta
-- Requiere 0016. Se puede ejecutar más de una vez. No borra ni cambia datos.
-- Solo rehace iniciar_pago: es la de 0016 con una comprobación más.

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
    -- La reserva y los plazos no se pagan sueltos: si quedan plazos y no hay tarjeta, hay que autorizarlos.
    if r.tipo <> 'suelto' and not v_guardar and public.tope_cobro(ins.id, r.id) > 0
       and not exists (select 1 from public.pago_tarjetas where inscripcion_id = ins.id and activa) then
      raise exception 'Para pagar con tarjeta tienes que autorizar también los plazos. Recarga la página.';
    end if;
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
