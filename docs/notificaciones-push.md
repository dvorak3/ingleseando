# Notificaciones Push de racha

La app muestra el consentimiento en la portada y solo solicita permiso al pulsar «Sí, quiero recibir avisos». Las suscripciones y la última fecha de actividad se guardan en Cloudflare KV. Un Cron Trigger comprueba las suscripciones cada minuto y envía una notificación a las 12:00 de la zona horaria del dispositivo cuando la última actividad fue hace exactamente dos días. El Worker guarda la fecha del envío antes de enviarlo para evitar duplicados ese día.

## Configuración de despliegue

1. Genera un par de claves VAPID y guárdalo fuera del repositorio:

   ```sh
   npx web-push generate-vapid-keys
   ```

2. Crea el namespace KV:

   ```sh
   npx wrangler kv namespace create PUSH_SUBSCRIPTIONS
   ```

   Copia el ID devuelto en `wrangler.jsonc`, sustituyendo `REPLACE_WITH_KV_NAMESPACE_ID`.

3. Configura los secretos de producción. Usa el mismo origen público donde se sirve la PWA en `PUSH_ALLOWED_ORIGIN`:

   ```sh
   npx wrangler secret put PUSH_VAPID_PUBLIC_KEY
   npx wrangler secret put PUSH_VAPID_PRIVATE_KEY
   npx wrangler secret put PUSH_VAPID_SUBJECT
   npx wrangler secret put PUSH_ALLOWED_ORIGIN
   ```

   `PUSH_VAPID_SUBJECT` debe ser un contacto `mailto:` o una URL HTTPS. No guardes las claves privadas en el repositorio.

4. Construye y despliega la PWA y el Worker:

   ```sh
   npm run build
   npx wrangler deploy
   ```

El Cron Trigger de `wrangler.jsonc` queda activo al desplegar el Worker. Para desarrollo local, copia `.dev.vars.example` a `.dev.vars`, añade las claves VAPID de desarrollo y usa `npx wrangler dev`; `.dev.vars` está excluido de Git.

La entrega en segundo plano depende del soporte Push del navegador y del sistema operativo. Si el usuario deniega el permiso, el Worker no puede mostrar notificaciones. Una notificación se envía como máximo una vez para cada fecha de riesgo; al registrarse nueva actividad, una futura situación de riesgo podrá generar un nuevo aviso.
