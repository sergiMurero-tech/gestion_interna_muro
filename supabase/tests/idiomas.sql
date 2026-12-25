-- Continúa con los datos de las pruebas anteriores.
\set F1 '''00000000-0000-0000-0000-0000000000f1'''
\set AD '''00000000-0000-0000-0000-00000000000a'''
reset role;
insert into temporadas (id, nombre, texto_privacidad, texto_imagen) values ('10000000-0000-0000-0000-0000000000ee','2040/2041','PRIV ES','IMG ES');
update temporadas set abierta=false where abierta;
set role authenticated;
select t_login(:AD, 'password');
update temporadas set abierta=true, traducciones='{"fr":{"privacidad":"PRIV FR","imagen":""}}' where nombre='2040/2041';
select t_error('no abre con huecos en una traducción', $$update temporadas set traducciones='{"en":{"privacidad":"[x]"}}' where nombre='2040/2041'$$, 'traducciones_listas');
select t_error('un administrador no usa el idioma de familia', $$select guardar_idioma('fr')$$, 'enlace o código');
select t_login(:F1, 'password');
select t_error('exige sesión verificada', $$select guardar_idioma('fr')$$, 'enlace o código');
select t_error('la vía con idioma no se salta la verificación', $$select guardar_inscripcion_idioma(null,'10000000-0000-0000-0000-0000000000ee',t_datos('Lang','2016-03-02','1Z'),true,false,'fr')$$, 'enlace o código');
select t_login(:F1, 'otp');
select t_error('idioma desconocido', $$select guardar_idioma('xx')$$, 'idioma');
select guardar_idioma('fr');
select t_error('mantiene las validaciones', $$select guardar_inscripcion_idioma(null,'10000000-0000-0000-0000-0000000000ee',t_datos('Lang','2016-03-02','1Z'),false,false,'fr')$$, 'protección de datos');
select guardar_inscripcion_idioma(null,'10000000-0000-0000-0000-0000000000ee',t_datos('Lang','2016-03-02','1Z'),true,false,'fr') as l \gset
select t_ok('guarda original y traducción vista', (select privacidad_texto=E'PRIV ES\n\n(fr)\nPRIV FR' and imagen_texto='IMG ES' from inscripciones where id=:'l'));
select guardar_inscripcion_idioma(:'l',null,t_datos('Lang','2016-03-02','1Z'),true,false,'es') as l2 \gset
select t_ok('al corregir en castellano, solo el original', (select privacidad_texto='PRIV ES' from inscripciones where id=:'l'));
select t_error('la familia no consulta idiomas de avisos', $$select idioma_aviso(gen_random_uuid())$$, 'permission denied');
reset role;
select t_ok('no cambia el rol al guardar idioma', (select idioma='fr' and rol='familia' from profiles where id=:F1));
set role service_role;
select t_ok('el servidor sabe el idioma del correo', (select idioma_aviso(id)='fr' from avisos where inscripcion_id=:'l' limit 1));
reset role;
update profiles set idioma=null where id=:F1;
select t_ok('sin elegir, castellano', (select idioma_aviso(id)='es' from avisos where inscripcion_id=:'l' limit 1));
