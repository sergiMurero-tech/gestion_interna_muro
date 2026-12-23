-- Continúa con los datos de inscripciones.sql ("Uno" aceptado, "Adulto" enviado).
\set F1 '''00000000-0000-0000-0000-0000000000f1'''
\set F2 '''00000000-0000-0000-0000-0000000000f2'''
\set AD '''00000000-0000-0000-0000-00000000000a'''
\set EN '''00000000-0000-0000-0000-0000000000e1'''
select id as uno from inscripciones where nombre='Uno' \gset
select id as adulto from inscripciones where nombre='Adulto' \gset
select t_ok('avisos de alta, corrección y aceptación', (select array_agg(tipo order by created_at, tipo) @> array['recibida','aceptada'] from avisos where inscripcion_id=:'uno'));
select t_ok('una decisión nueva sustituye al aviso pendiente', (select count(*)=0 from avisos where inscripcion_id=:'uno' and tipo='correccion'));
delete from avisos;
\set p1 :uno/11111111-1111-1111-1111-111111111111.jpg
\set p2 :uno/22222222-2222-2222-2222-222222222222.pdf

set role authenticated;
select t_login(:AD, 'password');
insert into documentos_requeridos (id, temporada_id, nombre, solo_menores, orden) values
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Foto',false,1),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','DNI tutor',true,2),
 ('40000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','Otra temporada',false,1);
select t_login(:F1, 'otp');
select t_error('familia no cambia los requisitos', $$insert into documentos_requeridos(temporada_id,nombre) values ('10000000-0000-0000-0000-000000000001','x')$$, 'row-level security');
select t_error('exige archivo real', format($$select registrar_documento(%L,'40000000-0000-0000-0000-000000000001',%L,'a.jpg')$$, :'uno', :'p1'), 'archivo subido');
insert into storage.objects(bucket_id,name) values ('inscripciones', :'p1'), ('inscripciones', :'p2');
select t_error('rechaza rutas y tipos raros', format($$insert into storage.objects(bucket_id,name) values ('inscripciones',%L)$$, :'uno'||'/x.html'), 'row-level security');
select t_error('no toca las licencias', format($$insert into storage.objects(bucket_id,name) values ('licencias',%L)$$, :'p1'), 'row-level security');
select t_ok('entrega', registrar_documento(:'uno','40000000-0000-0000-0000-000000000001',:'p1','a.jpg') is null);
select t_error('documento de otra temporada', format($$select registrar_documento(%L,'40000000-0000-0000-0000-000000000003',%L,'a')$$, :'uno', :'p2'), 'no corresponde');
delete from storage.objects;
select t_ok('no borra un archivo en uso, sí el suelto', (select array_agg(name)=array[:'p1'] from storage.objects));
select t_error('familia no valida', $$select revisar_documento((select id from inscripcion_documentos),(select path from inscripcion_documentos),true,'')$$, 'administrador');
select t_error('familia no escribe documentos directamente', $$update inscripcion_documentos set estado='valido'$$, 'permission denied');
select t_ok('familia no ve los avisos', (select count(*)=0 from avisos));
select t_error('familia no puede tomar avisos', 'select * from tomar_avisos()', 'permission denied');

select t_login(:F1, 'password');
select t_ok('con contraseña no ve archivos', (select count(*)=0 from storage.objects) and (select count(*)=0 from inscripcion_documentos));
select t_login(:F2, 'otp');
select t_ok('otra familia no ve archivos', (select count(*)=0 from storage.objects) and (select count(*)=0 from inscripcion_documentos));
select t_error('otra familia no sube aquí', format($$insert into storage.objects(bucket_id,name) values ('inscripciones',%L)$$, :'p2'), 'row-level security');
select t_login(:EN, 'password');
select t_ok('entrenador no ve archivos', (select count(*)=0 from storage.objects) and (select count(*)=0 from inscripcion_documentos));

select t_login(:AD, 'password');
select id as doc from inscripcion_documentos \gset
select t_error('rechazar exige motivo', format('select revisar_documento(%L,%L,false,%L)', :'doc', :'p1', ' '), 'Explica');
select t_error('detecta archivo sustituido', format('select revisar_documento(%L,%L,true,%L)', :'doc', :'p2', ''), 'ha cambiado');
select revisar_documento(:'doc', :'p1', false, 'Borrosa');
select revisar_documento(:'doc', :'p1', false, 'Muy borrosa');
select t_ok('dos rechazos, un correo', (select count(*)=1 from avisos where tipo='documento'));
select t_login(:F1, 'otp');
insert into storage.objects(bucket_id,name) values ('inscripciones', :'p2');
select t_ok('sustituye y devuelve el anterior', registrar_documento(:'uno','40000000-0000-0000-0000-000000000001',:'p2','b.pdf')=:'p1');
delete from storage.objects where name=:'p1';
select t_ok('vuelve a revisión', (select estado='pendiente' and motivo='' from inscripcion_documentos));
select t_login(:AD, 'password');
select t_error('no olvida lo no validado', format('select olvidar_archivo(%L)', :'doc'), 'validado');
select revisar_documento(:'doc', :'p2', true, '');
select t_login(:F1, 'otp');
insert into storage.objects(bucket_id,name) values ('inscripciones', :'p1');
select t_error('validado no se sustituye', format($$select registrar_documento(%L,'40000000-0000-0000-0000-000000000001',%L,'c')$$, :'uno', :'p1'), 'ya ha validado');
select t_login(:AD, 'password');
select t_ok('recuerda a los dos que tienen pendientes', recordar_documentos('10000000-0000-0000-0000-000000000001')=2);
select t_ok('no insiste antes de 3 días', recordar_documentos('10000000-0000-0000-0000-000000000001')=0);
select olvidar_archivo(:'doc');
select t_ok('queda constancia sin archivo', (select estado='valido' and path is null from inscripcion_documentos));

reset role;
select t_ok('falta lo que toca según la edad', documentos_que_faltan(:'uno')=array['DNI tutor'] and documentos_que_faltan(:'adulto')=array['Foto']);
insert into avisos(inscripcion_id,tipo,created_at) values (:'uno','espera',now()-interval '4 days');
set role service_role;
create temp table t1 as select * from tomar_avisos();
select t_ok('toma avisos con destinatario y sin caducados', (select count(*)=3 and bool_and(para='f1@example.com') and bool_and(tipo<>'espera') from t1));
select t_ok('no los toma dos veces', (select count(*)=0 from tomar_avisos()));
select cerrar_aviso(id, null) from t1 where tipo='documento';
select cerrar_aviso(id, 'fallo') from t1 where tipo='recordatorio';
reset role;
select t_ok('cierra bien y reintenta los fallos', (select count(*) filter (where estado='enviado')=1 and count(*) filter (where estado='pendiente' and error='fallo')=2 and count(*) filter (where estado='caducado')=1 from avisos));
select t_ok('espera antes de reintentar', (select count(*)=0 from tomar_avisos()));
update avisos set intentos=5 where estado='pendiente';
select cerrar_aviso(id,'fallo') from avisos where estado='pendiente';
select t_ok('se rinde tras 5 intentos', (select count(*)=2 from avisos where estado='error'));
delete from inscripciones where id=:'uno';
select t_ok('borrar la solicitud borra sus registros', (select count(*)=0 from inscripcion_documentos));
