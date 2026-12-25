-- Comprobación del portal de inscripciones. SOLO LEE: no cambia nada.
-- Pégalo en Supabase → SQL Editor → Run, antes y después de cada migración.
-- Cada bloque pasa a OK al ejecutar la migración que lleva su nombre.
with c (orden, bloque, comprobacion, ok) as (
  values
  (1, 'A. Base', 'Tablas de gestión (0001)', to_regclass('public.jugadores') is not null and to_regclass('public.licencias') is not null),
  (2, 'A. Base', 'Acceso por DNI (0006)', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'dni')),
  (3, 'A. Base', 'Rol coordinador (0007)', to_regprocedure('public.can_view_all()') is not null),
  (4, 'A. Base', 'Web pública (0008)', to_regclass('public.site_config') is not null),
  (5, 'A. Base', 'Permisos de la web pública (0009)', exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'config_select')),
  (6, 'A. Base', 'Hay al menos un administrador activo', exists (select 1 from public.profiles where rol = 'admin' and activo)),
  (7, 'A. Base', 'Esta cuenta puede leer los archivos desde las funciones',
      has_table_privilege(current_user, 'storage.objects', 'select')
      and (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)),
  (10, 'B. Inscripciones (0011)', 'Tablas creadas', to_regclass('public.inscripciones') is not null and to_regclass('public.temporadas') is not null),
  (11, 'B. Inscripciones (0011)', 'Las cuentas nuevas entran como familia',
      exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'handle_new_user' and prosrc like '%''familia''%')
      and exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and tgenabled <> 'D')),
  (12, 'B. Inscripciones (0011)', 'Nadie puede crearse su propio perfil', not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'profiles_insert_self')),
  (13, 'B. Inscripciones (0011)', 'Funciones de envío y revisión', to_regprocedure('public.guardar_inscripcion(uuid,uuid,jsonb,boolean,boolean)') is not null and to_regprocedure('public.alta_inscripcion(uuid,uuid)') is not null),
  (14, 'B. Inscripciones (0011)', 'Solicitudes protegidas', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.inscripciones')), false)
      and not coalesce(has_table_privilege('anon', to_regclass('public.inscripciones'), 'select'), true)),
  (20, 'C. Documentos y avisos (0012)', 'Tablas creadas', to_regclass('public.inscripcion_documentos') is not null and to_regclass('public.avisos') is not null),
  (21, 'C. Documentos y avisos (0012)', 'Documentos y avisos protegidos', coalesce((select bool_and(relrowsecurity) and count(*) = 2 from pg_class where oid in (to_regclass('public.inscripcion_documentos'), to_regclass('public.avisos'))), false)),
  (22, 'C. Documentos y avisos (0012)', 'Carpeta de archivos privada', exists (select 1 from storage.buckets where id = 'inscripciones' and not public)),
  (23, 'C. Documentos y avisos (0012)', 'Permisos de los archivos', (select count(*) = 3 from pg_policies where schemaname = 'storage' and policyname like 'ins\_archivo\_%')),
  (24, 'C. Documentos y avisos (0012)', 'Avisos automáticos activos', exists (select 1 from pg_trigger where tgname = 'inscripciones_avisar' and tgenabled <> 'D')),
  (25, 'C. Documentos y avisos (0012)', 'Solo el servidor puede enviar avisos', coalesce(has_function_privilege('service_role', to_regprocedure('public.tomar_avisos(integer)'), 'execute')
      and not has_function_privilege('authenticated', to_regprocedure('public.tomar_avisos(integer)'), 'execute'), false)),
  (30, 'D. Cuotas (0013)', 'Tablas creadas', to_regclass('public.recibos') is not null and to_regclass('public.temporada_pagos') is not null),
  (31, 'D. Cuotas (0013)', 'Pagos protegidos', coalesce((select bool_and(relrowsecurity) and count(*) = 2 from pg_class where oid in (to_regclass('public.recibos'), to_regclass('public.temporada_pagos'))), false)
      and not coalesce(has_table_privilege('authenticated', to_regclass('public.recibos'), 'update'), true)),
  (32, 'D. Cuotas (0013)', 'Funciones de cobro', to_regprocedure('public.generar_recibos(uuid)') is not null and to_regprocedure('public.fijar_cuota(uuid,numeric)') is not null and to_regprocedure('public.cambiar_recibo(uuid,timestamptz,text,text,date)') is not null),
  (33, 'D. Cuotas (0013)', 'Los pagos anotados no se borran', exists (select 1 from pg_trigger where tgname = 'inscripciones_proteger_cobros' and tgenabled <> 'D')),
  (40, 'E. Renovaciones (0014)', 'Historial por temporada', to_regclass('public.jugador_temporadas') is not null
      and exists (select 1 from pg_trigger where tgname = 'jugadores_anotar_temporada' and tgenabled <> 'D')),
  (41, 'E. Renovaciones (0014)', 'Historial protegido', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.jugador_temporadas')), false)
      and not coalesce(has_table_privilege('anon', to_regclass('public.jugador_temporadas'), 'select'), true)),
  (50, 'F. Idiomas (0015)', 'Idioma de cada familia', to_regprocedure('public.guardar_idioma(text)') is not null and coalesce(has_function_privilege('service_role', to_regprocedure('public.idioma_aviso(uuid)'), 'execute'), false)),
  (51, 'F. Idiomas (0015)', 'Textos legales traducidos', to_regprocedure('public.guardar_inscripcion_idioma(uuid,uuid,jsonb,boolean,boolean,text)') is not null
      and exists (select 1 from pg_constraint where conname = 'temporadas_traducciones_listas')),
  (60, 'G. Pago con tarjeta (0016)', 'Tablas creadas', to_regclass('public.pagos') is not null and to_regclass('public.pago_tarjetas') is not null and to_regclass('public.pago_clientes') is not null),
  (61, 'G. Pago con tarjeta (0016)', 'Un recibo no se cobra dos veces', exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'pagos_uno_vivo')),
  (62, 'G. Pago con tarjeta (0016)', 'Datos de pago protegidos', coalesce((select bool_and(relrowsecurity) and count(*) = 3 from pg_class where oid in (to_regclass('public.pagos'), to_regclass('public.pago_tarjetas'), to_regclass('public.pago_clientes'))), false)
      and not coalesce(has_table_privilege('authenticated', to_regclass('public.pago_tarjetas'), 'select'), true)),
  (63, 'G. Pago con tarjeta (0016)', 'Solo el servidor puede cobrar', coalesce(has_function_privilege('service_role', to_regprocedure('public.tomar_cobros(boolean,integer)'), 'execute')
      and not has_function_privilege('authenticated', to_regprocedure('public.tomar_cobros(boolean,integer)'), 'execute')
      and not has_function_privilege('authenticated', to_regprocedure('public.confirmar_pago(uuid,text,integer,boolean)'), 'execute'), false)),
  (70, 'H. Autorizar los plazos (0017)', 'No se paga la reserva sin autorizar', coalesce((select prosrc like '%autorizar también los plazos%' from pg_proc where oid = to_regprocedure('public.iniciar_pago(uuid,uuid,boolean,numeric)')), false))
)
select bloque, comprobacion, case when ok then 'OK' else 'FALTA' end as resultado from c order by orden;
