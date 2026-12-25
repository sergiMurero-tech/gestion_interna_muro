# Gestión Interna Muro CF

Aplicación web (PWA, responsive) para la gestión interna del Muro Club de Fútbol.

- **Administradores** (desde ordenador): gestionan equipos, jugadores, licencias federativas y entrenadores.
- **Entrenadores** (desde el móvil): consultan sus equipos y, cuando un jugador se lesiona, obtienen en segundos el **parte de lesiones** + la **licencia federativa** para descargar o compartir.

Stack: React + TypeScript + Vite + Tailwind · Supabase (Auth, PostgreSQL, Storage) · pdf-lib · Vercel.

---

## 1. Configurar Supabase

1. En tu proyecto de Supabase, abre **SQL Editor** y ejecuta, **en orden**, los ficheros de `supabase/migrations/`:
   - `0001_init.sql` — tablas y alta automática de perfiles.
   - `0002_functions_rls.sql` — funciones de permisos y políticas RLS.
   - `0003_storage.sql` — bucket privado `licencias` y sus permisos.
   - `0004_seed_teams.sql` — *(opcional)* equipos de ejemplo del club.
   - `0006_coach_dni.sql` — acceso de entrenadores por DNI.
   - `0007_role_coordinador.sql` — rol coordinador.
   - `0008` a `0010` — web pública, permisos y menú.
   - `0011_inscripciones.sql` — portal de inscripciones (ver sección 5).
   - `0012_documentos_avisos.sql` — documentos y avisos por correo.
   - `0013_cuotas.sql` — cuotas, plazos y control de cobros.
   - `0014_renovaciones.sql` — historial de cada jugador por temporada.
2. **Desactiva la confirmación por email:** *Authentication → Providers → Email →* **Confirm email = OFF**. (Los entrenadores usan emails internos sintéticos que no reciben correo.)
3. **Crea tu usuario administrador** en *Authentication → Users → Add user* con tu email y contraseña reales (los que usarás en “Acceso administrador”).
4. Ejecuta `0005_make_admin.sql` (ajusta el email) para convertir esa cuenta en administrador.

> La seguridad de los datos la garantiza el **Row Level Security** definido en `0002`: cada usuario solo ve lo que le corresponde según su rol y los equipos asignados. La `anon key` es pública por diseño; no concede acceso por sí sola.

### Acceso de usuarios

- **Administrador (tú):** entra con email + contraseña (enlace *“Acceso administrador”* en la pantalla de login).
- **Entrenadores:** los das de alta tú desde *Entrenadores → + Nuevo entrenador* (DNI + nombre). Ellos entran escribiendo **solo su DNI**, sin contraseña.
  - Internamente, cada entrenador es un usuario de Supabase con email `<dni>@muro.local` y el DNI como contraseña; el alta la hace la app con la `anon key` (sin claves secretas).
  - **Aviso de seguridad:** al ser la contraseña el propio DNI, quien lo conozca puede acceder como ese entrenador. Es el comportamiento buscado para uso interno; tenlo en cuenta.

## 2. Variables de entorno

Copia `.env.example` a `.env.local` y rellena:

```
VITE_SUPABASE_URL=https://<tu-proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

(Project Settings → API → *Project URL* y *Project API keys → anon public*.)

## 3. Desarrollo local

```bash
npm install
npm run dev
```

## 4. Despliegue en Vercel

1. Entra en [vercel.com](https://vercel.com) con tu cuenta de GitHub e **importa este repositorio** (una sola vez).
2. En *Settings → Environment Variables* añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
3. Cada `git push` desplegará automáticamente (Preview en ramas, Production en la rama principal). Vite y `vercel.json` ya están configurados.

## 5. Inscripciones

Las familias entran en `/inscripciones/familias` con su correo (enlace o código, sin contraseña) y envían la solicitud. El administrador la revisa en *Gestión → Inscripciones*.

Guía completa para la primera prueba: [docs/PRUEBA_PILOTO.md](docs/PRUEBA_PILOTO.md). En resumen, y en este orden:

1. Haz una copia de seguridad y ejecuta `0011_inscripciones.sql` y `0012_documentos_avisos.sql` **antes** de publicar esta versión.
2. *Authentication → SMTP*: configura un servicio de correo propio. El que trae Supabase es solo para pruebas y no sirve para escribir a las familias.
3. *Authentication → URL Configuration → Redirect URLs*: añade `https://<dominio>/inscripciones/familias`.
4. *Authentication → Email Templates → Magic Link*: traduce el correo e incluye el enlace `{{ .ConfirmationURL }}` y el código `{{ .Token }}`.
5. Crea la temporada con los textos legales validados por el club. No se puede abrir mientras queden `[huecos]`. Una vez guardada, elige en *Editar temporada* qué documentos pide.
6. Prueba con un equipo pasando el enlace directo. Cuando funcione, activa el portal en *Gestión Web → Configuración*; hasta entonces, el menú *Inscripciones* sigue llevando a la URL externa.

### Avisos por correo

La base de datos anota los avisos (solicitud recibida, decisión del club, documento no válido y recordatorio) y la función `supabase/functions/enviar-avisos` los envía. Para activarla:

1. *Edge Functions → Deploy a new function*: nombre `enviar-avisos`, pega `index.ts` y **desactiva “Verify JWT”** (se protege con su propia clave).
2. *Edge Functions → Secrets*: añade `AVISOS_SECRET` (una clave larga inventada), `SITE_URL` (`https://<dominio>`), `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` y `SMTP_FROM` (`Muro CF <correo@dominio>`). Se usa el puerto 465; Supabase bloquea el 25 y el 587.
3. *Integrations → Cron → Create job*: cada 5 minutos (`*/5 * * * *`), tipo *Edge Function*, `enviar-avisos`, método POST, con la cabecera `x-avisos-secret` y el valor de `AVISOS_SECRET`.

Si un correo falla se reintenta hasta 5 veces. Los que llevan más de 3 días sin salir se descartan, y *Gestión → Inscripciones* avisa cuando hay correos atascados. Los correos solo llevan el nombre de pila, la temporada y la lista de documentos que faltan.

### Idiomas

La web pública, el portal de familias y los avisos por correo están en castellano, valenciano, francés e inglés. La gestión interna va solo en castellano. Requiere `0015_idiomas.sql` y volver a desplegar la función `enviar-avisos`.

- Al entrar se usa el idioma del navegador; el selector de la cabecera lo cambia y lo recuerda. Los avisos salen en el idioma que la familia usa en el portal.
- Los textos están en `src/lib/textos.ts` y los de los correos en `supabase/functions/enviar-avisos/index.ts`.
- Los textos legales se traducen en *Editar temporada*. Si falta una traducción, se muestra el original. Con la solicitud se guarda el texto castellano y, si la había, la traducción que vio la familia.
- Lo que escribe el club (noticias, páginas, mensajes, instrucciones de pago) se muestra tal como se escribió.

### Documentos

Se guardan en el bucket privado `inscripciones` y solo los ven la familia y los administradores. Se abren dentro de la propia página, sin crear enlaces que se puedan compartir. Las fotos se reducen y pierden la ubicación GPS antes de subirse. Cuando ya no haga falta la copia de un documento validado, usa *Borrar archivo*: queda anotado que se validó.

### Cuotas

En *Gestión → Cuotas → Configurar* se indican la cuota de cada categoría, los plazos (en porcentaje), el descuento por hermano y cómo se paga. *Generar recibos* crea los de las solicitudes aceptadas que aún no tienen; se puede repetir sin duplicar. La categoría es la del equipo asignado y, si no hay equipo, la que toca por edad.

La app **no cobra**: la familia ve los importes, las fechas y las instrucciones, y el club marca cada recibo como pagado. El pago con tarjeta o Bizum dentro de la web requiere contratar un TPV y no está hecho. Los recibos son un control interno, no facturas.

- Becas y reducciones: se marcan por jugador y temporada en *Becas y reducciones*. Al becado no se le crean recibos; con cuota reducida se reparte el importe acordado entre los plazos. No se guarda el motivo y los entrenadores no lo ven. No pasan solas a la temporada siguiente.
- Hermanos: cuentan los inscritos con el mismo correo. Si cada progenitor inscribe a uno, hay que ajustarlo a mano (anular y crear un recibo suelto).
- Si una solicitud deja de estar aceptada, se anulan sus recibos pendientes y se conservan los pagados.
- Una solicitud con pagos anotados no se puede eliminar.

### Renovaciones

Con una temporada abierta, la familia ve *Renovar* junto a cada jugador aceptado en otra temporada, con los datos ya rellenados y las autorizaciones sin marcar. Al pasarlo a la plantilla se propone el jugador que ya existía. *Gestión → Inscripciones* lista quién de la plantilla no tiene solicitud, y la ficha del jugador muestra sus temporadas en el club. El primer año no hay solicitudes anteriores, así que todas las familias rellenan el formulario completo.

Aceptar una solicitud **no** mueve al jugador: eso ocurre al pulsar *Pasar a la plantilla*, para no sacarlo de su equipo actual antes de que termine la temporada.

Seguridad: solo los administradores y la propia familia pueden leer una solicitud. La familia debe haber entrado con el enlace o código de su correo; una sesión con contraseña no sirve. Los jugadores dados de alta por esta vía solo aparecen en la web si la familia autorizó la publicación.

Pruebas de permisos en un PostgreSQL local (nunca en el proyecto real): `supabase/tests/run.sh`.

---

## Flujo del entrenador (objetivo < 30 s)

Equipo → Jugador → **Obtener documentación por lesión** → Descargar o compartir **Parte + Licencia**.

- Si el jugador no tiene licencia subida, el proceso se bloquea con el aviso correspondiente.
- En el parte oficial **solo se rellena la fecha** (por defecto hoy, editable). El resto lo completan familia y personal médico.
- En móvil, “Compartir” usa la *Web Share API* para adjuntar ambos PDF a WhatsApp, correo, etc.

## La plantilla del parte

Es `public/templates/parte-lesiones.pdf` (la oficial de la Mutualidad, con escudo, sello, club y firma ya incluidos). Las coordenadas donde se escribe la fecha están en `src/lib/pdf.ts`. Si cambias de plantilla, ajusta ahí `POS` y `LINE_Y`.

## Protección de datos (RGPD)

- Acceso con usuario y contraseña; HTTPS en Vercel; almacenamiento cifrado en Supabase.
- Permisos por rol vía RLS. **No se guardan datos médicos** (ni diagnósticos, ni lesiones).
- El historial registra quién generó cada documento y cuándo, sin información clínica.
- Para borrar temporadas antiguas, elimina equipos/jugadores/licencias desde el panel o por SQL.
