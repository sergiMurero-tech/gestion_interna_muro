# Prueba piloto de inscripciones

Primero lo pruebas tú con un jugador inventado; después, un equipo. Mientras tanto, el menú *Inscripciones* de la web sigue llevando a Cluber.

Los nombres de los menús de Supabase pueden variar un poco según la versión.

## 1. Base de datos (Supabase)

- [ ] Copia de seguridad: *Database → Backups*. Si vuestro plan no la incluye, exporta al menos las tablas `profiles`, `equipos`, `jugadores`, `licencias` y `entrenador_equipos` a CSV desde *Table Editor*.
- [ ] *SQL Editor*: ejecuta `supabase/verificar.sql`. El bloque **A** debe salir en OK. Si algo dice FALTA, para aquí. Es normal que los demás digan FALTA.
- [ ] Ejecuta `supabase/migrations/0011_inscripciones.sql`.
- [ ] Ejecuta `supabase/migrations/0012_documentos_avisos.sql`.
- [ ] Repite `supabase/verificar.sql`: los bloques A, B y C deben salir en OK.
- [ ] Comprueba que la web actual y el acceso de un entrenador siguen funcionando.

## 2. Correo

Para la prueba basta una cuenta de Gmail del club: activa la verificación en dos pasos y crea una *contraseña de aplicación*. Si más adelante tenéis dominio propio, conviene pasar a un servicio de envío.

- [ ] *Authentication → SMTP Settings*: servidor `smtp.gmail.com`, puerto `465`, usuario = la cuenta, contraseña = la de aplicación, remitente = la misma cuenta, nombre `Muro CF`.
- [ ] *Authentication → Rate Limits*: revisa el máximo de correos por hora. Tiene que superar el número de familias que puedan entrar a la vez.
- [ ] *Authentication → URL Configuration → Redirect URLs*: añade `https://gestion-interna-muro.vercel.app/inscripciones/familias`.
- [ ] *Authentication → Sign In / Providers → Email*: **Confirm email** sigue desactivado, como hasta ahora.
- [ ] *Authentication → Email Templates → Magic Link*. Asunto: `Muro CF · Acceso / Accés / Accès / Access`. Supabase solo admite una plantilla, así que lleva los cuatro idiomas. Contenido:

```html
<h2>Muro CF</h2>
<p><strong>{{ .Token }}</strong></p>
<p><a href="{{ .ConfirmationURL }}">Entrar · Entrar · Entrer · Log in</a></p>
<p><strong>ES:</strong> Pulsa el enlace o escribe el código en la página de inscripciones. Si no lo has pedido tú, ignora este correo.</p>
<p><strong>VA:</strong> Polsa l’enllaç o escriu el codi en la pàgina d’inscripcions. Si no ho has demanat tu, ignora este correu.</p>
<p><strong>FR :</strong> Cliquez sur le lien ou saisissez le code sur la page d’inscription. Si vous n’avez rien demandé, ignorez cet e-mail.</p>
<p><strong>EN:</strong> Click the link or type the code on the registration page. If you did not request this, ignore this email.</p>
```

## 3. Avisos automáticos

- [ ] *Edge Functions*: crea `enviar-avisos` con el contenido de `supabase/functions/enviar-avisos/index.ts` y desactiva **Verify JWT**.
- [ ] *Edge Functions → Secrets*:

| Nombre | Valor |
|---|---|
| `AVISOS_SECRET` | una clave larga inventada |
| `SITE_URL` | `https://gestion-interna-muro.vercel.app` |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_USER` | la cuenta de correo |
| `SMTP_PASS` | la contraseña de aplicación |
| `SMTP_FROM` | `Muro CF <la cuenta de correo>` |

- [ ] *Integrations → Cron*: tarea cada 5 minutos (`*/5 * * * *`), tipo *Edge Function*, `enviar-avisos`, POST, con la cabecera `x-avisos-secret` = `AVISOS_SECRET`.

No envíes estas claves por chat ni las guardes en GitHub: el repositorio es público.

## 4. Publicar la app

- [ ] **Solo con el paso 1 terminado**, une la rama `claude/stoic-bell-l4jf3f` a la principal. Vercel publica solo.

## 5. Ensayo tuyo, con datos inventados

- [ ] *Gestión → Inscripciones → + Temporada*. Completa los textos legales, guarda, elige los documentos y ábrela.
- [ ] Desde el móvil, con un correo personal que **no** sea el de administrador: `https://gestion-interna-muro.vercel.app/inscripciones/familias`. Usa una ventana privada si ya habías entrado en la gestión.
- [ ] Entra con el enlace. Sal y entra otra vez con el código.
- [ ] Inscribe a «Prueba Prueba» y marca *No autorizo* en imagen. Sube una foto hecha con la cámara y un PDF. No uses un DNI real.
- [ ] En unos 5 minutos llega «Hemos recibido tu solicitud». Mira también en spam.
- [ ] Como administrador: abre los archivos, marca uno como no válido y pide una corrección. Comprueba que llegan los correos.
- [ ] Como familia: corrige y repite el documento.
- [ ] Acepta la solicitud y asigna un equipo. **No** pulses *Pasar a la plantilla* todavía si el equipo es real.
- [ ] Exporta a Excel y comprueba que están todos los campos que usáis ahora.
- [ ] Repite el acceso con un iPhone y con un Android.
- [ ] Elimina la solicitud de prueba.

## 6. Un equipo

Elige uno cuyo entrenador pueda ayudar, mejor si hay hermanos. Avisa de que es una prueba y de que **la inscripción oficial sigue siendo la de Cluber**.

Mensaje para el grupo:

> Hola, familias. Estamos preparando el nuevo sistema de inscripciones del club y necesitamos vuestra ayuda para probarlo. Entrad aquí con vuestro correo y rellenad la solicitud:
> https://gestion-interna-muro.vercel.app/inscripciones/familias
> Es solo una prueba: no hay que pagar nada y vuestra inscripción actual no cambia. Si algo no se entiende o falla, mandadnos una captura (sin datos personales). ¡Gracias!

Para el piloto pide como mucho la foto. Deja los DNI para cuando el asesor haya validado los textos.

Damos la prueba por buena si:

- [ ] Al menos 8 de cada 10 familias terminan sin ayuda.
- [ ] Todos los correos llegan, y no a spam.
- [ ] No falta ningún dato que el club necesite.
- [ ] Nadie ve datos de otra familia.

## 7. Cuotas y renovaciones

Está programado, pero **no publicado**. Orden obligatorio: primero la base de datos y después la web.

- [ ] *SQL Editor*: ejecuta `supabase/migrations/0013_cuotas.sql` y después `supabase/migrations/0014_renovaciones.sql`.
- [ ] Repite `supabase/verificar.sql`: los bloques D y E también deben salir en OK.
- [ ] Si `enviar-avisos` ya estaba creada, sustituye su código por el nuevo: incluye los correos de cuotas.
- [ ] Publica la app uniendo la rama a la principal.
- [ ] *Gestión → Cuotas → Configurar*: importes por categoría, plazos, descuento por hermano y cómo se paga.
- [ ] Con el jugador inventado: genera sus recibos, marca uno como pagado y mira cómo lo ve la familia. Para eliminar después la solicitud, pulsa antes *Deshacer pago*.

## Si algo va mal

- **Parar las inscripciones:** *Editar temporada* → desmarca *Inscripciones abiertas*.
- **Volver a la versión anterior:** en Vercel, *Deployments* → la anterior → *Instant Rollback*. La base de datos nueva es compatible con la app anterior.
- **No borres tablas** para deshacer: contienen datos de las familias.
- **No llegan los avisos:** mira *Edge Functions → enviar-avisos → Logs*. «No autorizado» significa que la clave de la tarea no coincide.
