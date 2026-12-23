-- Pruebas de permisos y reglas de 0011_inscripciones.sql (ver run.sh).
\set ON_ERROR_STOP on
set client_min_messages = notice;

create function public.t_login(u uuid, metodo text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'amr', json_build_array(json_build_object('method', metodo)))::text, false) $$;
create function public.t_ok(nombre text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', nombre; end if; raise notice 'ok - %', nombre; end $$;
create function public.t_error(nombre text, q text, patron text) returns void language plpgsql as $$
begin
  begin execute q;
  exception when others then
    if sqlerrm !~* patron then raise exception 'FALLA: % (error inesperado: %)', nombre, sqlerrm; end if;
    raise notice 'ok - %', nombre; return;
  end;
  raise exception 'FALLA: % (no dio error)', nombre;
end $$;
create function public.t_datos(n text, nac text, doc text) returns jsonb language sql as $$
  select jsonb_build_object('nombre', n, 'apellidos', 'Ejemplo Prueba', 'fecha_nacimiento', nac, 'direccion', 'Calle Demo 1',
   'codigo_postal', '03830', 'localidad', 'Muro', 'contactos', jsonb_build_array(jsonb_build_object(
   'nombre', 'Tutor Demo', 'relacion', 'Tutor/a', 'documento', doc, 'telefono', '600 000 000', 'email', 'A@example.com', 'extra', 'x'))) $$;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@example.com', '{}'),
 ('00000000-0000-0000-0000-0000000000f1', 'f1@example.com', '{"dni":"X"}'),
 ('00000000-0000-0000-0000-0000000000f2', 'f2@example.com', '{"rol":"admin"}'),
 ('00000000-0000-0000-0000-0000000000e1', '1@muro.local', '{"dni":"00000000T"}');
update public.profiles set rol = 'admin' where email = 'admin@example.com';
select t_ok('correo normal = familia, sin DNI', (select rol = 'familia' and dni is null from profiles where email = 'f1@example.com'));
select t_ok('el rol no se puede elegir al registrarse', (select rol = 'familia' from profiles where email = 'f2@example.com'));
select t_ok('cuenta interna = entrenador con DNI', (select rol = 'entrenador' and dni = '00000000T' from profiles where email = '1@muro.local'));
insert into temporadas (id, nombre, abierta, texto_privacidad, texto_imagen) values
 ('10000000-0000-0000-0000-000000000001', '2026/2027', true, 'privacidad v1', 'imagen v1'),
 ('10000000-0000-0000-0000-000000000002', '2027/2028', false, '', '');
select t_error('no abre con textos vacíos', $$update temporadas set abierta=true where nombre='2027/2028'$$, 'textos_listos');
insert into equipos (id, nombre, categoria, temporada) values ('20000000-0000-0000-0000-000000000001', 'Equipo test', 'Alevín', '2026/2027');
insert into entrenador_equipos values ('00000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-000000000001');

set role anon;
select t_ok('anónimo no puede leer solicitudes', not has_table_privilege('public.inscripciones', 'select'));
select t_error('anónimo no puede enviar', $$select guardar_inscripcion(null, null, '{}', true, true)$$, 'permission denied');

set role authenticated;
-- Correo ajeno registrado con contraseña.
select t_login('00000000-0000-0000-0000-0000000000f1', 'password');
select t_error('sesión con contraseña no sirve para familias', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Uno','2016-03-01','1Z'),true,false)$$, 'enlace o código');

select t_login('00000000-0000-0000-0000-0000000000f1', 'otp');
select t_error('familia no se hace admin (insert)', $$insert into profiles(id,rol) values ('00000000-0000-0000-0000-0000000000ff','admin')$$, 'row-level security');
update profiles set rol = 'admin' where id = auth.uid();
select t_ok('familia no se hace admin (update)', not is_admin());
select t_error('exige privacidad', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Uno','2016-03-01','1Z'),false,false)$$, 'protección de datos');
select t_error('exige decidir sobre la imagen', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Uno','2016-03-01','1Z'),true,null)$$, 'imagen');
select t_error('menor exige DNI del tutor', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Uno','2016-03-01',''),true,false)$$, 'DNI');
select t_error('fecha inválida', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Uno','2016-02-31','1Z'),true,false)$$, 'fecha');
select t_error('temporada cerrada', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000002',t_datos('Uno','2016-03-01','1Z'),true,false)$$, 'no están abiertas');
select t_ok('envía', guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Uno','2016-03-01','1-z'),true,false) is not null);
select t_ok('adulto sin DNI de tutor', guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos('Adulto','1990-03-01',''),true,true) is not null);
select t_error('no duplica', $$select guardar_inscripcion(null,'10000000-0000-0000-0000-000000000001',t_datos(' UNO ','2016-03-01','1Z'),true,false)$$, 'Ya has enviado');
select t_ok('guarda texto y limpia contactos', (select privacidad_texto='privacidad v1' and not autoriza_imagen and contactos->0->>'documento'='1Z' and not contactos->0 ? 'extra' from inscripciones where nombre='Uno'));
select t_error('familia no edita directamente', $$update inscripciones set estado='aceptada'$$, 'permission denied');
select t_error('familia no resuelve', $$select resolver_inscripcion((select id from inscripciones limit 1), now(), 'aceptada','',null)$$, 'administrador');
select t_error('familia no da de alta', $$select alta_inscripcion((select id from inscripciones limit 1), null)$$, 'administrador');
delete from inscripciones;
select t_ok('familia no borra', (select count(*)=2 from inscripciones));

select id as uno from inscripciones where nombre='Uno' \gset
select t_login('00000000-0000-0000-0000-0000000000f2', 'otp');
select t_ok('otra familia no ve nada', (select count(*)=0 from inscripciones));
select t_error('otra familia no edita', format($$select guardar_inscripcion(%L,null,t_datos('Uno','2016-03-01','1Z'),true,false)$$, :'uno'), 'no encontrada');
select t_login('00000000-0000-0000-0000-0000000000f1', 'password');
select t_ok('sesión con contraseña no lee', (select count(*)=0 from inscripciones));
select t_login('00000000-0000-0000-0000-0000000000e1', 'password');
select t_ok('entrenador no ve solicitudes', (select count(*)=0 from inscripciones));

select t_login('00000000-0000-0000-0000-00000000000a', 'password');
select t_ok('admin ve todas', (select count(*)=2 from inscripciones));
select t_error('corrección exige mensaje', format($$select resolver_inscripcion(%L,(select updated_at from inscripciones where id=%L),'correccion','',null)$$, :'uno', :'uno'), 'Explica');
select t_error('detecta cambios simultáneos', format($$select resolver_inscripcion(%L,now(),'aceptada','',null)$$, :'uno'), 'ha cambiado');
select resolver_inscripcion(:'uno', (select updated_at from inscripciones where id=:'uno'), 'correccion', 'Falta algo', null);
select t_error('no da de alta sin aceptar', format('select alta_inscripcion(%L,null)', :'uno'), 'aceptar');

select t_login('00000000-0000-0000-0000-0000000000f1', 'otp');
select t_ok('familia corrige', guardar_inscripcion(:'uno',null,t_datos('Uno','2016-03-02','1Z'),true,false)=:'uno');
select t_ok('vuelve a enviada', (select estado='enviada' from inscripciones where id=:'uno'));

select t_login('00000000-0000-0000-0000-00000000000a', 'password');
select resolver_inscripcion(:'uno', (select updated_at from inscripciones where id=:'uno'), 'aceptada', '', '20000000-0000-0000-0000-000000000001');
select t_ok('aceptar no crea jugador', (select count(*)=0 from jugadores));
select t_ok('alta crea jugador', alta_inscripcion(:'uno', null) is not null);
select t_error('alta solo una vez', format('select alta_inscripcion(%L,null)', :'uno'), 'ya está');
select t_ok('jugador con equipo y temporada', (select nombre_completo='Uno Ejemplo Prueba' and temporada='2026/2027' and not publicar_web from jugadores));

select t_login('00000000-0000-0000-0000-0000000000f1', 'otp');
select t_error('aceptada ya no se edita', format($$select guardar_inscripcion(%L,null,t_datos('Uno','2016-03-01','1Z'),true,false)$$, :'uno'), 'ya ha tramitado');
select t_login('00000000-0000-0000-0000-0000000000e1', 'password');
select t_ok('su entrenador sí ve al jugador', (select count(*)=1 from jugadores));
set role anon;
select set_config('request.jwt.claims', '', false);
select t_ok('sin autorización no sale en la web', (select count(*)=0 from jugadores));
reset role;
insert into jugadores (nombre_completo) values ('Jugador Actual');
set role anon;
select t_ok('los jugadores actuales siguen públicos', (select count(*)=1 from jugadores));
reset role;
