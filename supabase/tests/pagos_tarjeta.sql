-- Pruebas de 0016. Continúa con los datos de los ficheros anteriores.
\set F1 '''00000000-0000-0000-0000-0000000000f1'''
\set F2 '''00000000-0000-0000-0000-0000000000f2'''
\set AD '''00000000-0000-0000-0000-00000000000a'''
\set T '''10000000-0000-0000-0000-000000000016'''
reset role;
update temporadas set abierta = false where abierta;
insert into temporadas (id, nombre, abierta, texto_privacidad, texto_imagen) values (:T, '2024/2025', true, 'P', 'I');
insert into temporada_pagos (temporada_id, cuotas, plazos, reserva, tarjeta_activa) values (:T,
 '[{"categoria":"Prebenjamín","importe":300},{"categoria":"Cadete","importe":350}]',
 jsonb_build_array(jsonb_build_object('nombre','Primer pago','porcentaje',50,'vence',hoy_madrid()), jsonb_build_object('nombre','Segundo pago','porcentaje',50,'vence',hoy_madrid()+120)), 50, true);
delete from avisos;

-- Reserva al enviar
set role authenticated;
select t_login(:F1, 'otp');
select guardar_inscripcion(null, :T, t_datos('Reserva','2017-03-02','1Z'), true, false) as i \gset
select t_ok('la reserva se crea al enviar', (select count(*)=1 and bool_and(tipo='reserva' and importe=50 and estado='pendiente') from recibos where inscripcion_id=:'i'));
select guardar_inscripcion(null, :T, t_datos('Mayor','1995-03-02','1Z'), true, false) as am \gset
select t_ok('sin cuota en su categoría no hay reserva', (select count(*)=0 from recibos where inscripcion_id=:'am'));
select id as r from recibos where inscripcion_id=:'i' \gset

-- Empezar un pago
select t_ok('tope: la cuota más alta menos la reserva', condiciones_cobro(:'i', :'r') = 300);
select t_error('no acepta un tope distinto del que se enseña', format('select iniciar_pago(%L,%L,true,999)', :'i', :'r'), 'han cambiado');
select iniciar_pago(:'i', :'r', true, 300) ->> 'pago' as p \gset
select t_ok('un segundo intento reutiliza el mismo pago', iniciar_pago(:'i', :'r', true, 300) ->> 'pago' = :'p');
select t_error('no se paga la reserva sin autorizar los plazos', format('select iniciar_pago(%L,%L,false,null)', :'i', :'r'), 'autorizar también');
select t_error('la familia no ve la tabla de pagos completa', 'select datos from pagos', 'permission denied');
select t_ok('ni sus filas', (select count(*)=0 from pagos));
select t_error('la familia no se confirma el pago', format($$select confirmar_pago(%L,'x',5000,false)$$, :'p'), 'permission denied');
select t_error('ni toma cobros', 'select tomar_cobros(true,5)', 'permission denied');
select t_error('ni guarda una tarjeta por su cuenta', format($$select guardar_tarjeta(%L,'c','p','visa','1',true)$$, :'p'), 'permission denied');
select t_login(:F2, 'otp');
select t_error('otra familia no paga ni mira lo ajeno', format('select iniciar_pago(%L,%L,false,null)', :'i', :'r'), 'no encontrada');
select t_error('ni consulta el tope', format('select condiciones_cobro(%L,%L)', :'i', :'r'), 'no encontrada');
select t_error('ni quita su tarjeta', format('select quitar_tarjeta(%L)', :'i'), 'no encontrada');
select t_login(:F1, 'password');
select t_error('exige sesión verificada', format('select iniciar_pago(%L,%L,false,null)', :'i', :'r'), 'enlace o código');
select t_login(:AD, 'password');
select t_error('con la página de pago abierta no se marca a mano', format($$select cambiar_recibo(%L,(select updated_at from recibos where id=%L),'pagado','bizum',current_date)$$, :'r', :'r'), 'abierta la página');

-- Confirmar
reset role; set role service_role;
select t_error('un importe distinto no vale', format($$select confirmar_pago(%L,'pi_1',4900,true)$$, :'p'), 'no coincide');
select t_ok('confirma', confirmar_pago(:'p','pi_1',5000,true) = 'pagado');
select t_ok('repetir no hace nada', confirmar_pago(:'p','pi_1',5000,true) = 'pagado');
select t_ok('guarda la tarjeta', guardar_tarjeta(:'p','cus_1','pm_1','visa','4242',true) is null);
reset role;
select t_ok('recibo pagado con tarjeta', (select estado='pagado' and metodo='tarjeta' and pagado_el=hoy_madrid() from recibos where id=:'r'));
select t_ok('autorización guardada con su texto y su tope', (select activa and tope=300 and texto like '%hasta 300% € en total%Primer pago%' from pago_tarjetas where inscripcion_id=:'i'));
set role authenticated;
select t_login(:F1, 'otp');
select t_ok('la familia ve qué tarjeta hay', (select ultimos4='4242' from pago_tarjetas));
select t_error('pero no su referencia', 'select metodo from pago_tarjetas', 'permission denied');
select t_error('no paga dos veces', format('select iniciar_pago(%L,%L,false,null)', :'i', :'r'), 'ya no está pendiente');

-- Plazos: la reserva se descuenta
select t_login(:AD, 'password');
select t_error('un pago de la web no se deshace a mano', format($$select cambiar_recibo(%L,(select updated_at from recibos where id=%L),'pendiente',null,null)$$, :'r', :'r'), 'Stripe');
select resolver_inscripcion(:'i', (select updated_at from inscripciones where id=:'i'), 'aceptada', '', null);
select t_ok('genera aunque ya tenga la reserva', (generar_recibos(:T) ->> 'generadas')::int = 1);
select t_ok('300 = 50 + 125 + 125', (select array_agg(importe order by vence)=array[125.00,125.00] from recibos where inscripcion_id=:'i' and tipo='cuota'));
select t_ok('no repite', (generar_recibos(:T) ->> 'generadas')::int = 0);
select t_error('la reducida tiene que superar la reserva', format('select fijar_cuota(%L,50)', :'i'), 'mayor que ella');
select fijar_cuota(:'i', 120);
select t_ok('cuota reducida con la reserva pagada', (generar_recibos(:T) ->> 'generadas')::int = 1);
select t_ok('120 = 50 + 35 + 35', (select array_agg(importe order by vence)=array[35.00,35.00] from recibos where inscripcion_id=:'i' and tipo='cuota' and estado='pendiente'));
select fijar_cuota(:'i', null);
select t_ok('vuelve a la normal', (generar_recibos(:T) ->> 'generadas')::int = 1);
select crear_recibo(:'i', 'Ropa', 30, current_date - 1) as ropa \gset
reset role;
delete from avisos;

-- Cobro automático
set role service_role;
select t_ok('sin aviso previo no cobra', tomar_cobros(true, 10) = '[]');
select t_ok('avisa solo del plazo que toca', preparar_cobros(true) = 1);
select t_ok('no avisa dos veces', preparar_cobros(true) = 0);
select t_ok('aviso en cola no basta', tomar_cobros(true, 10) = '[]');
reset role;
select id as av from avisos where tipo='cobro_proximo' \gset
select t_ok('el correo dice importe y fecha (nunca antes de 2 días)', (select (x->>'importe')::numeric=125 and (x->>'fecha')::date=hoy_madrid()+2 and x->>'ultimos4'='4242' from cobro_aviso(:'av') x));
update avisos set estado='enviado', enviado_at=now() where id=:'av';
select t_ok('enviado hoy: aún no cobra', tomar_cobros(true, 10) = '[]');
-- Se simula que el correo salió hace 2 días.
update recibos set cobro_avisado_at = cobro_avisado_at - interval '2 days' where cobro_avisado_at is not null;
update avisos set enviado_at = now() - interval '2 days' where id=:'av';
select t_ok('en modo real no usa tarjetas de prueba', tomar_cobros(false, 10) = '[]');
update temporada_pagos set tarjeta_activa=false where temporada_id=:T;
select t_ok('con la tarjeta desactivada no cobra', tomar_cobros(true, 10) = '[]');
update temporada_pagos set tarjeta_activa=true where temporada_id=:T;
select tomar_cobros(true, 10) as l \gset
select t_ok('cobra solo el plazo vencido, no la ropa ni el siguiente', jsonb_array_length(:'l') = 1 and (:'l'::jsonb -> 0 ->> 'centimos')::int = 12500 and :'l'::jsonb -> 0 ->> 'tarjeta' = 'pm_1');
select t_ok('no lo toma dos veces', tomar_cobros(true, 10) = '[]');
select :'l'::jsonb -> 0 ->> 'pago' as c \gset
select recibo_id as rc from pagos where id=:'c' \gset
select t_error('la base de datos impide dos intentos vivos', format($$insert into pagos(temporada_id,inscripcion_id,recibo_id,origen,estado,importe) select temporada_id,inscripcion_id,recibo_id,'web','abierto',importe from pagos where id=%L$$, :'c'), 'pagos_uno_vivo');
set role authenticated;
select t_login(:F1, 'otp');
select t_error('mientras se cobra, la familia no puede pagar lo mismo', format('select iniciar_pago(%L,%L,false,null)', :'i', :'rc'), 'cobro en marcha');
select t_login(:AD, 'password');
select t_error('ni el club marcarlo', format($$select cambiar_recibo(%L,(select updated_at from recibos where id=%L),'pagado','bizum',current_date)$$, :'rc', :'rc'), 'cobrando');
reset role;
update pagos set tomado_at = now() - interval '11 minutes' where id=:'c';
select t_ok('si se corta, repite la misma orden', tomar_cobros(true, 10) -> 0 ->> 'pago' = :'c');

-- Fallos
select cerrar_pago(:'c', 'fallido', 'No había saldo suficiente', false);
select t_ok('el fallo se ve y se avisa', (select cobro_error like '%saldo%' from recibos where id=:'rc') and (select count(*)=1 from avisos where tipo='cobro_fallido'));
select t_ok('no insiste antes de 3 días', tomar_cobros(true, 10) = '[]');
update pago_tarjetas set autorizado_at = now() - interval '30 days';
update pagos set created_at = now() - interval '4 days' where id=:'c';
select tomar_cobros(true, 10) -> 0 ->> 'pago' as c2 \gset
select t_ok('reintenta a los 3 días con una orden nueva', :'c2' <> :'c');
select cerrar_pago(:'c2', 'fallido', 'caducada', true);
update pagos set created_at = now() - interval '9 days' where id in (:'c', :'c2');
select t_ok('si la tarjeta no vale, no insiste', tomar_cobros(true, 10) = '[]');
update pagos set definitivo=false where id=:'c2';
select tomar_cobros(true, 10) -> 0 ->> 'pago' as c3 \gset
select cerrar_pago(:'c3', 'fallido', 'x', false);
update pagos set created_at = now() - interval '9 days' where id = :'c3';
select t_ok('como mucho 3 intentos', tomar_cobros(true, 10) = '[]');

-- Tarjeta nueva
set role authenticated;
select t_login(:F1, 'otp');
select t_ok('al cambiarla autoriza lo que queda', condiciones_cobro(:'i', null) = 250);
select iniciar_pago(:'i', null, true, 250) ->> 'pago' as s \gset
reset role;
select t_ok('devuelve la anterior para olvidarla', guardar_tarjeta(:'s','cus_1','pm_2','mastercard','4444',true) = 'pm_1');
select t_ok('limpia el error', (select cobro_error='' from recibos where id=:'rc') and (select count(*)=0 from avisos where tipo='cobro_fallido' and estado='pendiente'));
select tomar_cobros(true, 10) as l \gset
select t_ok('y cobra con la nueva', :'l'::jsonb -> 0 ->> 'tarjeta' = 'pm_2');
select :'l'::jsonb -> 0 ->> 'pago' as c \gset

-- Dudoso
update pagos set tomado_at = now() - interval '1 hour', created_at = now() - interval '21 hours' where id=:'c';
select t_ok('pasadas 20 horas lo mira una persona', tomar_cobros(true, 10) = '[]');
select t_ok('y queda por revisar', (select estado='revisar' from pagos where id=:'c'));
set role authenticated; select t_login(:AD, 'password');
select descartar_cobro(:'rc');
reset role;
select t_ok('si no se cobró, se puede volver a cobrar', jsonb_array_length(tomar_cobros(true, 10)) = 1);
select t_ok('si el descartado sí se cobró, salta la alarma', confirmar_pago((select id from pagos where recibo_id=:'rc' and estado='cobrando'),'pi_2',12500,true) = 'pagado' and confirmar_pago(:'c','pi_3',12500,true) = 'sobrante');

-- Tope
update recibos set importe = 200, vence = hoy_madrid() where inscripcion_id=:'i' and tipo='cuota' and estado='pendiente';
select t_ok('no pasa del tope autorizado', preparar_cobros(true) = 0);
select t_ok('y se explica al club', (select cobro_error like 'Supera%' from recibos where inscripcion_id=:'i' and tipo='cuota' and estado='pendiente'));
update recibos set importe = 125 where inscripcion_id=:'i' and tipo='cuota' and estado='pendiente';
select t_ok('dentro del tope sí', preparar_cobros(true) = 1);

-- Quitar la tarjeta
set role authenticated; select t_login(:F1, 'otp');
select t_ok('la familia la quita', quitar_tarjeta(:'i') = 'pm_2');
reset role;
select t_ok('y no se le cobra ni avisa más', (select count(*)=0 from avisos where tipo='cobro_proximo' and estado='pendiente') and preparar_cobros(true) = 0);
select t_ok('ni se cobra', tomar_cobros(true, 10) = '[]');

-- Devoluciones
select anotar_devolucion('pi_2', 2500, false);
select t_ok('devolución parcial: sigue pagado', (select estado='pagado' and devuelto=25 from pagos where intento='pi_2') and (select estado='pagado' from recibos where id=:'rc'));
select anotar_devolucion('pi_2', 12500, false);
select t_ok('devolución completa: recibo anulado', (select estado='devuelto' from pagos where intento='pi_2') and (select estado='anulado' and metodo is null from recibos where id=:'rc'));
select anotar_devolucion('pi_1', 0, true);
select t_ok('reclamación anotada', (select reclamado and estado='pagado' from pagos where intento='pi_1'));

-- Rechazo
update pagos set prueba = false;
update pago_tarjetas set activa = true;
set role authenticated; select t_login(:AD, 'password');
select t_error('con pagos no se elimina', format('delete from inscripciones where id=%L', :'i'), 'pagos anotados');
select resolver_inscripcion(:'i', (select updated_at from inscripciones where id=:'i'), 'rechazada', '', null);
select t_ok('al rechazar: la tarjeta deja de valer y no queda nada pendiente', (select not activa from pago_tarjetas) and (select count(*)=0 from recibos where inscripcion_id=:'i' and estado='pendiente'));
reset role;
update pagos set prueba = true;
set role authenticated; select t_login(:AD, 'password');
select t_ok('la app puede preguntarlo antes', puede_eliminarse(:'i'));
delete from inscripciones where id=:'i';
select t_ok('si todos los pagos son de prueba, sí se elimina', (select count(*)=0 from inscripciones where id=:'i'));
select t_login(:F1, 'otp');
select guardar_inscripcion(null, :T, t_datos('Otra','2017-03-03','1Z'), true, false) as j \gset
select t_login(:AD, 'password');
select resolver_inscripcion(:'j', (select updated_at from inscripciones where id=:'j'), 'rechazada', '', null);
select t_ok('rechazada sin aceptar: tampoco debe la reserva', (select estado='anulado' from recibos where inscripcion_id=:'j'));
reset role; set role anon;
select t_error('anónimo no empieza pagos', format('select iniciar_pago(%L,null,true,1)', :'j'), 'permission denied');
select t_ok('ni ve nada', not has_table_privilege('public.pagos','select') and not has_any_column_privilege('public.pago_tarjetas','select') and not has_table_privilege('public.pago_clientes','select'));
reset role;
