/**
 * @module
 * @remarks Suscripción y sincronización con el servicio Web Push del proyecto.
 */

const API_BASE = "/api/push";

function decodificarClavePublica(clave) {
  const base64 = clave.replace(/-/g, "+").replace(/_/g, "/");
  const relleno = "=".repeat((4 - base64.length % 4) % 4);
  const binario = globalThis.atob(`${base64}${relleno}`);
  return Uint8Array.from(binario, (caracter) => caracter.charCodeAt(0));
}

/**
 * @param {{getFetch?: () => typeof fetch, getNavigator?: () => Navigator, getWindow?: () => Window, getNotification?: () => typeof Notification}} [deps]
 * @returns {{activar: (datos: {ultimaActividad: string|null, zonaHoraria: string}) => Promise<void>, sincronizarActividad: (datos: {ultimaActividad: string|null, zonaHoraria: string, keepalive?: boolean}) => Promise<boolean>, tieneSuscripcion: () => Promise<boolean>}}
 */
export function crearClienteNotificacionesPush({
  getFetch = () => globalThis.fetch,
  getNavigator = () => globalThis.navigator,
  getWindow = () => globalThis.window,
  getNotification = () => globalThis.Notification
} = {}) {
  async function leerRespuesta(respuesta) {
    const texto = await respuesta.text();
    let cuerpo = {};
    if (texto) {
      try {
        cuerpo = JSON.parse(texto);
      } catch {
        if (respuesta.ok) throw new Error("El servicio de notificaciones devolvió una respuesta no válida.");
      }
    }
    if (!respuesta.ok) {
      throw new Error(cuerpo.error || `El servicio de notificaciones respondió ${respuesta.status}.`);
    }
    return cuerpo;
  }

  async function solicitarConfiguracion() {
    const respuesta = await getFetch()(`${API_BASE}/config`, { headers: { Accept: "application/json" } });
    const configuracion = await leerRespuesta(respuesta);
    if (typeof configuracion.vapidPublicKey !== "string" || !configuracion.vapidPublicKey) {
      throw new Error("Las notificaciones Push todavía no están configuradas en el servidor.");
    }
    return configuracion;
  }

  async function guardarSuscripcion(suscripcion, ultimaActividad, zonaHoraria) {
    const respuesta = await getFetch()(`${API_BASE}/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        subscription: suscripcion.toJSON(),
        lastActivity: ultimaActividad,
        timeZone: zonaHoraria
      })
    });
    await leerRespuesta(respuesta);
  }

  async function activar({ ultimaActividad, zonaHoraria }) {
    const navegador = getNavigator();
    const ventana = getWindow();
    const NotificationAPI = getNotification();
    if (!NotificationAPI || !navegador || !navegador.serviceWorker || !ventana || !("PushManager" in ventana)) {
      throw new Error("Este navegador no admite notificaciones Push.");
    }
    if (!ventana.isSecureContext) {
      throw new Error("Las notificaciones Push requieren HTTPS o localhost.");
    }

    let permiso = NotificationAPI.permission;
    if (permiso !== "granted") permiso = await NotificationAPI.requestPermission();
    if (permiso !== "granted") {
      throw new Error(permiso === "denied"
        ? "El permiso está bloqueado. Cámbialo en los ajustes del navegador."
        : "No se concedió permiso para enviar notificaciones.");
    }

    const { vapidPublicKey } = await solicitarConfiguracion();
    const registro = await navegador.serviceWorker.register("./sw.js");
    if (!registro.pushManager) throw new Error("El navegador no ofrece PushManager para este service worker.");
    let suscripcion = await registro.pushManager.getSubscription();
    if (!suscripcion) {
      suscripcion = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodificarClavePublica(vapidPublicKey)
      });
    }
    await guardarSuscripcion(suscripcion, ultimaActividad, zonaHoraria);
  }

  async function tieneSuscripcion() {
    const navegador = getNavigator();
    if (!navegador || !navegador.serviceWorker || getNotification()?.permission !== "granted") return false;
    const registro = await navegador.serviceWorker.getRegistration();
    if (!registro || !registro.pushManager) return false;
    return Boolean(await registro.pushManager.getSubscription());
  }

  async function sincronizarActividad({ ultimaActividad, zonaHoraria, keepalive = false }) {
    if (!ultimaActividad || !await tieneSuscripcion()) return false;
    const navegador = getNavigator();
    const registro = await navegador.serviceWorker.getRegistration();
    const suscripcion = await registro.pushManager.getSubscription();
    const opciones = {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        endpoint: suscripcion.endpoint,
        lastActivity: ultimaActividad,
        timeZone: zonaHoraria
      }),
      keepalive
    };
    const respuesta = await getFetch()(`${API_BASE}/activity`, opciones);
    if (respuesta.status === 404) {
      await guardarSuscripcion(suscripcion, ultimaActividad, zonaHoraria);
      return true;
    }
    await leerRespuesta(respuesta);
    return true;
  }

  return {
    activar,
    sincronizarActividad,
    tieneSuscripcion
  };
}
