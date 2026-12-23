# Correcciones automáticas de preguntas

## Preparación de Supabase

1. En **Authentication → Sign In / Providers**, habilita **Allow anonymous sign-ins**. Se usa para conservar el progreso local existente mientras una persona crea su cuenta.
2. En **Authentication → Sign In / Providers → Email**, habilita el acceso por correo y contraseña y exige la confirmación del correo.
3. En **Authentication → URL Configuration**, configura como URL de redirección permitida:
   - `http://localhost:5173/index.html` (desarrollo).
   - `http://localhost:4173/index.html` (preview de producción).
   - `https://dvorak3.github.io/ingleseando/index.html` (publicación actual).
   La página de registro envía el enlace de confirmación a `index.html`; actualiza la URL de producción si cambia el hosting.
4. Ejecuta `supabase/progreso.sql` en **SQL Editor**. Crea `public.progreso`, con una fila por `user_id` y políticas RLS que permiten leer y modificar solo el progreso de la identidad actual.
5. Ejecuta `supabase/flags_preguntas.sql` en **SQL Editor** cuando quieras habilitar las correcciones enviadas por usuarios. Crea `flags_preguntas`, `flags_sesiones`, sus políticas RLS y un trigger que envía un único dispatch al insertar el marcador de una sesión.
6. En **Project Settings → Vault** (o **Integrations → Vault**), crea estos secretos:
   - Nombre `github_dispatch_url`, valor `https://api.github.com/repos/<USUARIO>/<REPO>/dispatches` (sustituye ambos marcadores).
   - Nombre `github_dispatch_pat`, valor de un fine-grained Personal Access Token limitado al repositorio, con permiso **Contents: Read and write**. GitHub requiere este permiso para `repository_dispatch`.
   No incluyas el PAT en el SQL, el frontend, el repositorio ni los logs.
7. Verifica que la extensión `pg_net` esté habilitada. El SQL la crea si no existe; Supabase Vault debe estar habilitado en el proyecto.

La página `login.html` permite iniciar sesión o crear una cuenta genérica. Tras el registro, el usuario debe confirmar su correo; después podrá iniciar sesión y acceder al panel y a los tests. Si el navegador ya tenía una sesión anónima, el registro la convierte para conservar el mismo `auth.uid()` y el progreso asociado. La aplicación usa solo la clave publishable en el cliente; no requiere una clave `service_role`.

La aplicación obtiene `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` desde `.env.local` en desarrollo. Copia `.env.example` como plantilla; `.env.local` está excluido de Git. La clave publishable es apta para el frontend cuando RLS está habilitado; las claves secretas nunca deben configurarse como variables `VITE_*`.

## Publicación en GitHub Pages

El workflow `.github/workflows/deploy-pages.yml` construye la aplicación con Node.js 24 y publica `dist` en `https://dvorak3.github.io/ingleseando/`. En **Settings → Secrets and variables → Actions → Variables**, configura:

- `VITE_SUPABASE_URL`: URL del proyecto Supabase.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: clave publishable del proyecto.

En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions** como fuente. Después de subir el workflow a `main`, cada push a esa rama publica el sitio. El workflow falla claramente si faltan las variables. No configures `service_role` como variable del frontend.

GitHub Pages solo sirve contenido estático; no ejecuta el endpoint `/api/push`. Las notificaciones Push requieren que ese endpoint siga desplegado en un Worker compatible.

## Webhook de Supabase → GitHub

El envío usa un trigger SQL con `pg_net` y Vault, no un Database Webhook estándar del Dashboard. El webhook estándar envía su propio evento `record` y no permite configurar el cuerpo fijo requerido por GitHub; además, si escucha `flags_preguntas`, dispararía una ejecución por fila.

El trigger escucha únicamente `INSERT` en `public.flags_sesiones`, cuya clave UUID hace idempotente el envío por sesión. La petición resultante es:

- **Método:** `POST`
- **URL:** `https://api.github.com/repos/<USUARIO>/<REPO>/dispatches`
- **Headers:**
  - `Authorization: Bearer <GITHUB_PAT>` (se obtiene de Vault; nunca se configura en el cliente)
  - `Content-Type: application/json`
  - `Accept: application/vnd.github+json`
  - `X-GitHub-Api-Version: 2022-11-28`
- **Body:** `{"event_type":"aplicar-flags"}`

El frontend sube todos los flags pendientes de la sesión a `flags_preguntas` en un `.upsert()` y después inserta un único marcador en `flags_sesiones`. El trigger crea el dispatch solo al insertar ese marcador; reintentar la misma sesión no crea otro marcador.

La función SQL también crea el bucket público `preguntas-pendientes` (JPG, PNG o WebP; máximo 5 MB) y la política que permite a cada usuario autenticado subir solo a una carpeta cuyo primer segmento sea su `auth.uid()`. El navegador no recibe ninguna clave privilegiada. Ejecuta de nuevo el SQL para aplicar de forma idempotente las columnas `es_nueva` y `imagen_storage_path`, los permisos y la política del bucket.

## Añadir preguntas e imágenes

En un test tradicional, **REPORTAR ERROR** abre el mismo formulario de corrección y permite añadir una pregunta al final del cuestionario, sin mover los índices que ya usa el progreso Anki. La imagen es opcional; al guardarla se carga al bucket de Supabase Storage y el flag guarda su ruta. GitHub Actions descarga esa imagen, la copia a `img/`, añade la pregunta al `data/test_XXX.json` y publica ambos en un solo commit. Los objetos de Storage se conservan como respaldo; no se borran al completar el despliegue.

Si una corrección ya fue desplegada pero el paso final de marcado falló, el script reconoce la pregunta nueva por su `id` y la actualiza en lugar de duplicarla.

> **Aviso de acceso:** Anonymous Sign-Ins identifica sesiones, pero no verifica a la persona. Como el workflow aplica correcciones automáticamente, cualquier visitante que pueda usar la app puede proponer contenido. Antes de habilitarlo en producción, limita el envío (por ejemplo, autenticación verificada, CAPTCHA o una etapa de moderación).

## Secretos de GitHub Actions

En **Settings → Secrets and variables → Actions** del repositorio, crea:

- `SUPABASE_URL`: URL del proyecto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: clave `service_role` del proyecto. Solo se usa en Actions; nunca la publiques ni la pongas en archivos.

El workflow `.github/workflows/aplicar-flags.yml` se inicia con el dispatch o manualmente. Aplica los JSON y las imágenes, hace push si hay cambios y solo entonces marca las filas de Supabase como aplicadas. Si falla el push, los flags permanecen pendientes.

## Ejecución manual local (Node.js 24+)

```sh
SUPABASE_URL="https://<PROJECT>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<SERVICE_ROLE_KEY>" \
node scripts/aplicar_flags.js --dry-run
```

Sin `--dry-run`, el script modifica `data/test_XXX.json` y marca las filas que aplicó. Para automatización, el workflow usa `--defer-mark` y `--mark-applied` en fases separadas para no perder correcciones si el push no llega a completarse.
