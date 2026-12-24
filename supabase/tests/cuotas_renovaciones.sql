-- Pruebas de 0013 y 0014. Continúa con los datos de los ficheros anteriores.
\set F1 '''00000000-0000-0000-0000-0000000000f1'''
\set F2 '''00000000-0000-0000-0000-0000000000f2'''
\set AD '''00000000-0000-0000-0000-00000000000a'''
\set EN '''00000000-0000-0000-0000-0000000000e1'''
\set T '''10000000-0000-0000-0000-000000000001'''
delete from inscripciones;
insert into inscripciones (id,temporada_id,usuario_id,estado,nombre,apellidos,fecha_nacimiento,direccion,codigo_postal,localidad,contactos,privacidad_at,privacidad_texto,autoriza_imagen,imagen_texto,equipo_id,created_at)
select x.id::uuid, :T, x.u::uuid, x.est, x.n, 'Demo', x.nac::date, 'c', '03830', 'Muro', '[]', now(), 'p', true, 'i', x.eq::uuid, now() + x.o * interval '1 second'
from (values
 ('50000000-0000-0000-0000-000000000001', :F1, 'aceptada', 'Mayor',  '2012-01-01', null, 1),
 ('50000000-0000-0000-0000-000000000002', :F1, 'aceptada', 'Menor',  '2016-01-01', '20000000-0000-0000-0000-000000000001', 2),
 ('50000000-0000-0000-0000-000000000003', :F2, 'aceptada', 'Adulta', '1995-01-01', null, 3),
 ('50000000-0000-0000-0000-000000000004', :F2, 'enviada',  'Espera', '2016-01-01', null, 4)) x(id,u,est,n,nac,eq,o);
delete from avisos;
\set A '''50000000-0000-0000-0000-000000000001'''
\set B '''50000000-0000-0000-0000-000000000002'''
\set C '''50000000-0000-0000-0000-000000000003'''
\set D '''50000000-0000-0000-0000-000000000004'''
select t_ok('categoría por edad', categoria_por_edad('2012-05-01','2026/2027')='Cadete' and categoria_por_edad('2016-05-01','2026/2027')='Alevín' and categoria_por_edad('2021-05-01','2026/2027')='Querubín' and categoria_por_edad('2008-01-01','2026/2027')='Juvenil');

set role authenticated;
select t_login(:AD, 'password');
select t_error('sin configurar no genera', format('select generar_recibos(%L)', :T), 'Configura antes');
insert into temporada_pagos (temporada_id, cuotas, plazos, descuento_hermano, instrucciones) values (:T,
 '[{"categoria":"Cadete","importe":200},{"categoria":"ALEVIN","importe":100.01}]',
 '[{"nombre":"Matrícula","porcentaje":50,"vence":"2020-01-01"},{"nombre":"Segundo","porcentaje":40,"vence":"2099-01-01"}]', 10, 'Por transferencia');
select t_error('los plazos suman 100', format('select generar_recibos(%L)', :T), 'sumar 100');
update temporada_pagos set plazos = jsonb_set(plazos, '{1,porcentaje}', '50');
select t_ok('genera y avisa de quien no tiene cuota', generar_recibos(:T) = '{"generadas":2,"sin_cuota":1,"becados":0}');
select t_ok('no repite', generar_recibos(:T) = '{"generadas":0,"sin_cuota":1,"becados":0}');
select t_ok('el primero paga completo', (select array_agg(importe order by vence)=array[100.00,100.00] from recibos where inscripcion_id=:A));
select t_ok('hermano: descuento, categoría del equipo y céntimos exactos', (select sum(importe)=90.01 and count(*)=2 and bool_and(concepto like '%hermano%') from recibos where inscripcion_id=:B));
update temporada_pagos set cuotas = cuotas || '[{"categoria":"","importe":50}]';
select t_ok('la cuota general cubre el resto', generar_recibos(:T) = '{"generadas":1,"sin_cuota":0,"becados":0}');
select t_ok('con su importe', (select sum(importe)=50 from recibos where inscripcion_id=:C));
select t_ok('no genera a quien no está aceptado', (select count(*)=0 from recibos where inscripcion_id=:D));
select t_ok('un aviso por solicitud', (select count(*)=3 from avisos where tipo='cuotas'));
select fijar_cuota(:C, 0);
select t_ok('beca: anula lo pendiente', (select bool_and(estado='anulado') from recibos where inscripcion_id=:C) and (select count(*)=0 from avisos where inscripcion_id=:C));
select t_ok('beca: no genera recibos', generar_recibos(:T) = '{"generadas":0,"sin_cuota":0,"becados":1}');
select fijar_cuota(:C, 33.33);
select t_ok('cuota reducida: genera', generar_recibos(:T) = '{"generadas":1,"sin_cuota":0,"becados":0}');
select t_ok('cuota reducida: importe exacto', (select sum(importe)=33.33 and count(*)=2 from recibos where inscripcion_id=:C and estado='pendiente'));
select fijar_cuota(:C, null);
select t_ok('vuelve a la cuota normal', generar_recibos(:T) = '{"generadas":1,"sin_cuota":0,"becados":0}');
select t_ok('con su importe normal', (select sum(importe)=50 from recibos where inscripcion_id=:C and estado='pendiente'));
select fijar_cuota(:B, 80);
select t_ok('la reducida no suma el descuento de hermano', generar_recibos(:T) = '{"generadas":1,"sin_cuota":0,"becados":0}');
select t_ok('importe acordado sin más descuento', (select sum(importe)=80 and bool_and(concepto not like '%hermano%') from recibos where inscripcion_id=:B and estado='pendiente'));
select t_error('no admite importes negativos', format('select fijar_cuota(%L,-1)', :C), 'negativo');
select t_error('recibo suelto solo si está aceptada', format($$select crear_recibo(%L,'Ropa',10,'2099-01-01')$$, :D), 'aceptada');
select t_error('recibo suelto con importe', format($$select crear_recibo(%L,'Ropa',0,'2099-01-01')$$, :C), 'importe');
select t_ok('recibo suelto', crear_recibo(:C, 'Ropa', 30, '2099-01-01') is not null);
select id as r from recibos where inscripcion_id=:A and vence='2020-01-01' \gset
select t_error('cobrar exige método y fecha', format('select cambiar_recibo(%L,(select updated_at from recibos where id=%L),%L,null,null)', :'r', :'r', 'pagado'), 'cómo y qué día');
select t_error('detecta cambios simultáneos', format($$select cambiar_recibo(%L,now(),'pagado','bizum','2026-01-01')$$, :'r'), 'ha cambiado');
select cambiar_recibo(:'r', (select updated_at from recibos where id=:'r'), 'pagado', 'bizum', '2026-01-01');
select t_ok('queda pagado', (select estado='pagado' and metodo='bizum' from recibos where id=:'r'));
select t_error('pagado no se anula directamente', format('select cambiar_recibo(%L,(select updated_at from recibos where id=%L),%L,null,null)', :'r', :'r', 'anulado'), 'No se puede');
select t_error('con pagos no se elimina', format('delete from inscripciones where id=%L', :A), 'pagos anotados');
select t_error('con pagos no recalcula la cuota', format('select fijar_cuota(%L,50)', :A), 'Ya ha pagado');
select t_error('nadie escribe recibos directamente', $$update recibos set estado='pagado'$$, 'permission denied');
select t_ok('recuerda solo a quien debe algo vencido', recordar_cuotas(:T)=2);
select t_ok('no insiste antes de 7 días', recordar_cuotas(:T)=0);

select t_login(:F1, 'otp');
select t_ok('la familia ve solo sus recibos', (select count(*)=4 from recibos where estado <> 'anulado') and (select count(*)=1 from temporada_pagos));
select t_error('la familia no marca pagos', format($$select cambiar_recibo(%L,(select updated_at from recibos where id=%L),'pendiente',null,null)$$, :'r', :'r'), 'administrador');
select t_error('la familia no se beca', format('select fijar_cuota(%L,0)', :A), 'administrador');
select t_error('la familia no genera', format('select generar_recibos(%L)', :T), 'administrador');
select t_error('la familia no crea recibos', format($$select crear_recibo(%L,'x',1,'2099-01-01')$$, :A), 'administrador');
select t_error('la familia no recuerda', format('select recordar_cuotas(%L)', :T), 'administrador');
update temporada_pagos set descuento_hermano = 90;
select t_ok('la familia no cambia las cuotas', (select descuento_hermano=10 from temporada_pagos));
select t_login(:F1, 'password');
select t_ok('con contraseña no ve pagos', (select count(*)=0 from recibos) and (select count(*)=0 from temporada_pagos));
select t_login(:EN, 'password');
select t_ok('entrenador no ve pagos ni historial', (select count(*)=0 from recibos) and (select count(*)=0 from temporada_pagos) and (select count(*)=0 from jugador_temporadas));

select t_login(:AD, 'password');
select resolver_inscripcion(:A, (select updated_at from inscripciones where id=:A), 'rechazada', '', null);
select t_ok('al dejar de estar aceptada se anula lo pendiente y se conserva lo cobrado', (select array_agg(estado order by vence)=array['pagado','anulado'] from recibos where inscripcion_id=:A));
select t_ok('y no se le reclama', (select count(*)=0 from avisos where inscripcion_id=:A and tipo in ('cuotas','cuota_vencida')));
delete from inscripciones where id=:C;
select t_ok('sin pagos sí se elimina, con sus recibos', (select count(*)=0 from recibos where inscripcion_id=:C));
reset role;
set role anon;
select t_ok('anónimo sin acceso', not has_table_privilege('public.recibos','select') and not has_table_privilege('public.temporada_pagos','select') and not has_table_privilege('public.jugador_temporadas','select'));
select t_error('anónimo no genera', $$select generar_recibos(null)$$, 'permission denied');
reset role;

-- Historial
insert into jugadores (id, nombre_completo, equipo_id, temporada) values ('30000000-0000-0000-0000-000000000009','Histórico','20000000-0000-0000-0000-000000000001','2026/2027');
insert into equipos (id, nombre, temporada) values ('20000000-0000-0000-0000-000000000009','Equipo nuevo','2027/2028');
update jugadores set equipo_id='20000000-0000-0000-0000-000000000009', temporada='2027/2028' where id='30000000-0000-0000-0000-000000000009';
delete from equipos where id='20000000-0000-0000-0000-000000000009';
select t_ok('conserva el equipo de cada temporada', (select array_agg(temporada||' '||equipo order by temporada)=array['2026/2027 Equipo test','2027/2028 Equipo nuevo'] from jugador_temporadas where jugador_id='30000000-0000-0000-0000-000000000009'));
