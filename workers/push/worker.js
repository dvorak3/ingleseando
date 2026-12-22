import webpush from "web-push";
import { debeEnviarAvisoRacha, obtenerHoraLocal } from "./rules.js";

const PREFIJO_SUSCRIPCION = "subscription:";
const RUTA_API = "/api/push/";
const MAX_BYTES_CUERPO = 20_000;

function respuestaJson(cuerpo, status, origin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(cuerpo), { status, headers });
}

function obtenerOrigenPermitido(request, env) {
  return env.PUSH_ALLOWED_ORIGIN || new URL(request.url).origin;
}

function origenValido(request, origenPermitido) {
  const origin = request.headers.get("Origin");
  return (!origin || origin === origenPermitido)
    && (request.method !== "POST" || Boolean(origin));
}

function validarZonaHoraria(zonaHoraria) {
  if (typeof zonaHoraria !== "string" || zonaHoraria.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zonaHoraria });
    return true;
  } catch {
    return false;
  }
}

function validarFecha(fecha) {
  if (fecha === null) return true;
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const valida = new Date(Date.UTC(anio, mes - 1, dia));
  return valida.getUTCFullYear() === anio
    && valida.getUTCMonth() === mes - 1
    && valida.getUTCDate() === dia;
}

function validarSuscripcion(suscripcion) {
  if (!suscripcion || typeof suscripcion !== "object"
    || typeof suscripcion.endpoint !== "string" || suscripcion.endpoint.length > 4096
    || !suscripcion.keys || typeof suscripcion.keys.p256dh !== "string"
    || typeof suscripcion.keys.auth !== "string") return false;
  let endpoint;
  try {
    endpoint = new URL(suscripcion.endpoint);
  } catch {
    return false;
  }
  const host = endpoint.hostname.toLowerCase();
  const proveedorPush = [
    "fcm.googleapis.com",
    "updates.push.services.mozilla.com",
    "push.services.mozilla.com",
    "web.push.apple.com"
  ].includes(host) || host.endsWith(".notify.windows.com");
  return endpoint.protocol === "https:" && endpoint.port === "" && proveedorPush;
}

async function leerCuerpoJson(request) {
  const texto = await request.text();
  if (texto.length > MAX_BYTES_CUERPO) throw new RangeError("El cuerpo de la solicitud es demasiado grande.");
  try {
    return JSON.parse(texto);
  } catch {
    throw new SyntaxError("El cuerpo de la solicitud debe ser JSON válido.");
  }
}

async function claveSuscripcion(endpoint) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return `${PREFIJO_SUSCRIPCION}${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function guardarSuscripcion(request, env) {
  const datos = await leerCuerpoJson(request);
  const { subscription, lastActivity, timeZone } = datos;
  if (!validarSuscripcion(subscription) || !validarFecha(lastActivity) || !validarZonaHoraria(timeZone)) {
    return respuestaJson({ error: "La suscripción o sus datos de actividad no son válidos." }, 400, obtenerOrigenPermitido(request, env));
  }

  const key = await claveSuscripcion(subscription.endpoint);
  const anterior = await env.PUSH_SUBSCRIPTIONS.get(key, "json");
  await env.PUSH_SUBSCRIPTIONS.put(key, JSON.stringify({
    subscription,
    lastActivity,
    timeZone,
    lastNotifiedDate: anterior && anterior.lastNotifiedDate ? anterior.lastNotifiedDate : null
  }));
  return respuestaJson({ ok: true }, 201, obtenerOrigenPermitido(request, env));
}

async function actualizarActividad(request, env) {
  const datos = await leerCuerpoJson(request);
  const { endpoint, lastActivity, timeZone } = datos;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")
    || !validarFecha(lastActivity) || !validarZonaHoraria(timeZone)) {
    return respuestaJson({ error: "Los datos de actividad no son válidos." }, 400, obtenerOrigenPermitido(request, env));
  }

  const key = await claveSuscripcion(endpoint);
  const suscripcion = await env.PUSH_SUBSCRIPTIONS.get(key, "json");
  if (!suscripcion) return respuestaJson({ error: "La suscripción Push ya no está registrada." }, 404, obtenerOrigenPermitido(request, env));
  suscripcion.lastActivity = lastActivity;
  suscripcion.timeZone = timeZone;
  await env.PUSH_SUBSCRIPTIONS.put(key, JSON.stringify(suscripcion));
  return respuestaJson({ ok: true }, 200, obtenerOrigenPermitido(request, env));
}

async function manejarApi(request, env) {
  const url = new URL(request.url);
  const origenPermitido = obtenerOrigenPermitido(request, env);
  if (!origenValido(request, origenPermitido)) {
    return respuestaJson({ error: "Origen no autorizado." }, 403, null);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origenPermitido,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Accept",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
      }
    });
  }

  if (url.pathname === `${RUTA_API}config` && request.method === "GET") {
    if (!env.PUSH_VAPID_PUBLIC_KEY || !env.PUSH_VAPID_PRIVATE_KEY || !env.PUSH_VAPID_SUBJECT) {
      return respuestaJson({ error: "Las notificaciones Push no están configuradas." }, 503, origenPermitido);
    }
    return respuestaJson({ vapidPublicKey: env.PUSH_VAPID_PUBLIC_KEY }, 200, origenPermitido);
  }

  if (url.pathname === `${RUTA_API}subscribe` && request.method === "POST") {
    return guardarSuscripcion(request, env);
  }

  if (url.pathname === `${RUTA_API}activity` && request.method === "POST") {
    return actualizarActividad(request, env);
  }

  return respuestaJson({ error: "Ruta de notificaciones no encontrada." }, 404, origenPermitido);
}

async function listarSuscripciones(kv) {
  const resultados = [];
  let cursor;
  do {
    const pagina = await kv.list({ prefix: PREFIJO_SUSCRIPCION, cursor, limit: 1000 });
    resultados.push(...pagina.keys);
    cursor = pagina.list_complete ? undefined : pagina.cursor;
  } while (cursor);
  return resultados;
}

async function enviarAvisosProgramados(env, ahora) {
  if (!env.PUSH_VAPID_PUBLIC_KEY || !env.PUSH_VAPID_PRIVATE_KEY || !env.PUSH_VAPID_SUBJECT) {
    console.error("Faltan secretos VAPID; no se enviaron notificaciones.");
    return;
  }
  webpush.setVapidDetails(env.PUSH_VAPID_SUBJECT, env.PUSH_VAPID_PUBLIC_KEY, env.PUSH_VAPID_PRIVATE_KEY);
  const claves = await listarSuscripciones(env.PUSH_SUBSCRIPTIONS);

  await Promise.all(claves.map(async ({ name }) => {
    const suscripcion = await env.PUSH_SUBSCRIPTIONS.get(name, "json");
    if (!suscripcion || !validarZonaHoraria(suscripcion.timeZone)) return;
    const horaLocal = obtenerHoraLocal(ahora, suscripcion.timeZone);
    if (!debeEnviarAvisoRacha(suscripcion, horaLocal)) return;

    suscripcion.lastNotifiedDate = horaLocal.fecha;
    await env.PUSH_SUBSCRIPTIONS.put(name, JSON.stringify(suscripcion));
    try {
      await webpush.sendNotification(suscripcion.subscription, JSON.stringify({
        title: "Tu racha está en riesgo",
        body: "Hoy es el segundo día seguido sin actividad. Haz un repaso para mantenerla.",
        tag: `racha-en-riesgo-${horaLocal.fecha}`,
        url: "/"
      }), { TTL: 3600 });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await env.PUSH_SUBSCRIPTIONS.delete(name);
      } else {
        console.error(`No se pudo enviar el aviso de racha para ${name}:`, error);
      }
    }
  }));
}

export default {
  async fetch(request, env, context) {
    if (new URL(request.url).pathname.startsWith(RUTA_API)) {
      try {
        return await manejarApi(request, env);
      } catch (error) {
        console.error("Error en el API de notificaciones Push:", error);
        const status = error instanceof RangeError || error instanceof SyntaxError ? 400 : 500;
        return respuestaJson({ error: status === 400 ? error.message : "No se pudo procesar la solicitud." }, status, obtenerOrigenPermitido(request, env));
      }
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, context) {
    context.waitUntil(enviarAvisosProgramados(env, new Date(event.scheduledTime)));
  }
};
