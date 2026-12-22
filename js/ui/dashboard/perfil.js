/**
 * @module
 * @remarks Renderiza el perfil y navega entre sus estados mediante el hash de la página.
 */

import { formatearFechaEspanol } from '../comun/formato.js';

/**
 * Devuelve los espacios iniciales y los días del mes para un calendario que empieza en lunes.
 * @param {number} anio Año del mes.
 * @param {number} mes Mes basado en cero.
 * @returns {Array<number|null>}
 */
export function diasCalendarioMes(anio, mes) {
  const espaciosIniciales = (new Date(anio, mes, 1).getDay() + 6) % 7;
  const totalDias = new Date(anio, mes + 1, 0).getDate();
  return [
    ...Array(espaciosIniciales).fill(null),
    ...Array.from({ length: totalDias }, (_, indice) => indice + 1)
  ];
}

/**
 * @param {{
 *   obtenerUsuario: () => ({nombre?: string, email?: string}|null),
 *   obtenerResumenPerfil: () => {testsHechos: number|null, aprobadosPorcentaje: number|null, mediaFallos: number|null, rachaDias: number|null},
 *   obtenerColaRepasoHoy: () => {totalMazo: number},
 *   obtenerFechaExamen: () => string,
 *   guardarFechaExamen: (fecha: string) => Promise<void>,
 *   actualizarFechaPanel: () => void,
 *   abrirModalAnki: () => void,
 *   iniciarTransicionEntrada: (elemento: HTMLElement) => void,
 *   transicionarSalida: (elemento: HTMLElement, alCompletar: () => void) => () => void
 * }} dependencias
 */
export function crearPerfil({
  obtenerUsuario,
  obtenerResumenPerfil,
  obtenerColaRepasoHoy,
  obtenerFechaExamen,
  guardarFechaExamen,
  actualizarFechaPanel,
  abrirModalAnki,
  iniciarTransicionEntrada,
  transicionarSalida
}) {
  const dashboardPrincipal = document.getElementById('dashboardPrincipal');
  const vistaTemas = document.getElementById('vista-temas');
  const vistaPerfil = document.getElementById('vistaPerfil');
  const btnPerfil = document.getElementById('btnPerfil');
  const btnVolver = document.getElementById('btnPerfilVolver');
  const btnConfigurarAnki = document.getElementById('btnPerfilConfigurarAnki');
  const identidad = document.getElementById('perfilIdentidad');
  const guardarProgreso = document.getElementById('perfilGuardarProgreso');
  const accionesCuenta = document.getElementById('perfilAccionesCuenta');
  const cuentaSinSesion = document.getElementById('perfilCuentaSinSesion');
  const avisoLocal = document.getElementById('perfilAvisoLocal');
  const iconoPerfil = document.getElementById('perfilIcono');
  const inicialPerfil = document.getElementById('perfilInicial');
  const avatar = document.getElementById('perfilAvatar');
  const nombre = document.getElementById('perfilNombre');
  const email = document.getElementById('perfilEmail');
  const estadoAccion = document.getElementById('perfilEstadoAccion');
  const fechaActual = document.getElementById('perfilFechaActual');
  const modalFecha = document.getElementById('modalFechaExamen');
  const estadoFecha = document.getElementById('perfilEstadoFecha');
  const fechaEstado = document.getElementById('perfilFechaEstado');
  const btnCambiarFecha = document.getElementById('btnPerfilCambiarFecha');
  const btnCerrarModalFecha = document.getElementById('btnCerrarModalFecha');
  const empezarTest = document.getElementById('perfilEmpezarTest');
  const mesCalendario = document.getElementById('perfilCalendarioMes');
  const diasCalendario = document.getElementById('perfilCalendarioDias');
  const fechaSeleccionadaTexto = document.getElementById('perfilFechaSeleccionada');
  const btnMesAnterior = document.getElementById('btnPerfilMesAnterior');
  const btnMesSiguiente = document.getElementById('btnPerfilMesSiguiente');

  let secuenciaTransicion = 0;
  let cancelarFinTransicion = null;
  let fechaSeleccionada = obtenerFechaExamen();
  let mesVisible = fechaDesdeISO(fechaSeleccionada);

  function fechaDesdeISO(fechaISO) {
    const [anio, mes, dia] = fechaISO.split('-').map(Number);
    if (!anio || mes < 1 || mes > 12 || dia < 1 || dia > new Date(anio, mes, 0).getDate()) {
      const hoy = new Date();
      return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    }
    return new Date(anio, mes - 1, dia);
  }

  function fechaAISO(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }

  function inicialDe(usuario) {
    const texto = String(usuario.nombre || usuario.email || '').trim();
    return texto ? Array.from(texto)[0].toLocaleUpperCase('es-ES') : '?';
  }

  function renderMetricas() {
    const resumen = obtenerResumenPerfil();
    const totalMazo = obtenerColaRepasoHoy().totalMazo;
    const tests = document.getElementById('perfilTestsCompletados');
    const barraProgreso = document.getElementById('perfilBarraProgreso');
    const aprobados = document.getElementById('perfilAprobados');
    const mediaFallos = document.getElementById('perfilMediaFallos');
    const tarjetas = document.getElementById('perfilTarjetasSeguimiento');
    const racha = document.getElementById('perfilRacha');
    const sufijoAprobados = document.getElementById('perfilSufijoAprobados');
    const sufijoRacha = document.getElementById('perfilSufijoRacha');

    tests.textContent = resumen.testsHechos === null ? '—' : String(resumen.testsHechos);
    barraProgreso.value = resumen.testsHechos || 0;
    aprobados.textContent = resumen.aprobadosPorcentaje === null
      ? '—'
      : String(resumen.aprobadosPorcentaje);
    sufijoAprobados.hidden = resumen.aprobadosPorcentaje === null;
    mediaFallos.textContent = resumen.mediaFallos === null
      ? '—'
      : new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(resumen.mediaFallos);
    tarjetas.textContent = totalMazo > 0
      ? new Intl.NumberFormat('es-ES').format(totalMazo)
      : '—';
    racha.textContent = resumen.rachaDias === null ? '—' : String(resumen.rachaDias);
    sufijoRacha.hidden = resumen.rachaDias === null;
    empezarTest.hidden = resumen.rachaDias !== null && resumen.rachaDias > 0;
  }

  function estadoFechaDeExamen(fechaISO) {
    const [anio, mes, dia] = fechaISO.split('-').map(Number);
    if (!anio || !mes || !dia) return '';
    const fechaExamen = new Date(anio, mes - 1, dia);
    const hoy = new Date();
    fechaExamen.setHours(0, 0, 0, 0);
    hoy.setHours(0, 0, 0, 0);
    const diferencia = Math.round((fechaExamen - hoy) / 86400000);
    if (diferencia < 0) return ' · finalizado';
    if (diferencia === 0) return ' · hoy';
    return ` · ${diferencia} ${diferencia === 1 ? 'día restante' : 'días restantes'}`;
  }

  function renderCalendario() {
    const anio = mesVisible.getFullYear();
    const mes = mesVisible.getMonth();
    const fechaHoy = fechaAISO(new Date());
    const formatoMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });

    mesCalendario.textContent = formatoMes.format(mesVisible);
    diasCalendario.replaceChildren();

    diasCalendarioMes(anio, mes).forEach((dia) => {
      if (dia === null) {
        const celdaVacia = document.createElement('span');
        celdaVacia.className = 'perfil-calendario-vacio';
        celdaVacia.setAttribute('aria-hidden', 'true');
        diasCalendario.append(celdaVacia);
        return;
      }
      const fecha = new Date(anio, mes, dia);
      const fechaISO = fechaAISO(fecha);
      const botonDia = document.createElement('button');
      botonDia.type = 'button';
      botonDia.className = 'perfil-calendario-dia';
      botonDia.textContent = String(dia);
      botonDia.dataset.fecha = fechaISO;
      botonDia.setAttribute('aria-pressed', String(fechaISO === fechaSeleccionada));
      botonDia.setAttribute(
        'aria-label',
        new Intl.DateTimeFormat('es-ES', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(fecha)
      );
      botonDia.classList.toggle('es-hoy', fechaISO === fechaHoy);
      diasCalendario.append(botonDia);
    });

    fechaSeleccionadaTexto.textContent = formatearFechaEspanol(fechaSeleccionada);
  }

  function render() {
    const usuario = obtenerUsuario();
    const tieneSesion = Boolean(usuario);
    const inicial = tieneSesion ? inicialDe(usuario) : '';

    iconoPerfil.hidden = tieneSesion;
    inicialPerfil.hidden = !tieneSesion;
    inicialPerfil.textContent = inicial;
    identidad.hidden = !tieneSesion;
    guardarProgreso.hidden = tieneSesion;
    accionesCuenta.hidden = !tieneSesion;
    cuentaSinSesion.hidden = tieneSesion;
    avisoLocal.hidden = tieneSesion;
    if (tieneSesion) {
      nombre.textContent = String(usuario.nombre || 'Tu perfil');
      email.textContent = String(usuario.email || '');
      avatar.textContent = inicial;
    }

    const fecha = obtenerFechaExamen();
    fechaSeleccionada = fecha;
    fechaActual.textContent = formatearFechaEspanol(fecha);
    fechaEstado.textContent = estadoFechaDeExamen(fecha);
    renderMetricas();
  }

  function vistaPanelVisible() {
    return [vistaTemas, dashboardPrincipal].find((vista) =>
      !vista.hidden && vista.getAttribute('aria-hidden') === 'false'
    ) || dashboardPrincipal;
  }

  function cambiarVista(saliente, entrante, enfocar) {
    if (!saliente || !entrante) return;
    if (!entrante.hidden && saliente.hidden) return;

    cancelarFinTransicion?.();
    cancelarFinTransicion = null;
    const secuencia = ++secuenciaTransicion;

    entrante.hidden = false;
    entrante.classList.add('transicion-vista');
    entrante.setAttribute('aria-hidden', 'false');
    saliente.classList.add('transicion-vista');
    saliente.setAttribute('aria-hidden', 'true');
    void entrante.offsetWidth;

    requestAnimationFrame(() => {
      if (secuencia !== secuenciaTransicion) return;
      iniciarTransicionEntrada(entrante);
      enfocar?.focus();
      cancelarFinTransicion = transicionarSalida(saliente, () => {
        if (secuencia !== secuenciaTransicion) return;
        cancelarFinTransicion = null;
        saliente.classList.remove('es-saliendo');
        saliente.hidden = true;
      });
    });
  }

  function aplicarRuta() {
    if (window.location.hash === '#perfil') {
      render();
      cambiarVista(vistaPanelVisible(), vistaPerfil, btnVolver);
      return;
    }
    if (!vistaPerfil.hidden) {
      cambiarVista(vistaPerfil, dashboardPrincipal, btnPerfil);
    }
  }

  function cerrarEditorFecha() {
    modalFecha.classList.remove('activo');
    btnCambiarFecha.setAttribute('aria-expanded', 'false');
    btnCambiarFecha.focus();
  }

  async function guardarFecha() {
    if (!fechaSeleccionada) {
      estadoFecha.textContent = 'Selecciona una fecha válida.';
      return;
    }
    try {
      await guardarFechaExamen(fechaSeleccionada);
      actualizarFechaPanel();
      fechaActual.textContent = formatearFechaEspanol(fechaSeleccionada);
      fechaEstado.textContent = estadoFechaDeExamen(fechaSeleccionada);
      estadoFecha.textContent = 'Fecha actualizada.';
      cerrarEditorFecha();
    } catch (error) {
      console.error('No se pudo guardar la fecha de examen desde el perfil:', error);
      estadoFecha.textContent = 'No se pudo guardar la fecha. Inténtalo de nuevo.';
    }
  }

  btnVolver.addEventListener('click', () => {
    if (window.location.hash === '#perfil') {
      window.location.hash = '';
    } else {
      cambiarVista(vistaPerfil, dashboardPrincipal, btnPerfil);
    }
  });
  btnCambiarFecha.addEventListener('click', () => {
    fechaSeleccionada = obtenerFechaExamen();
    mesVisible = fechaDesdeISO(fechaSeleccionada);
    estadoFecha.textContent = '';
    renderCalendario();
    modalFecha.classList.add('activo');
    btnCambiarFecha.setAttribute('aria-expanded', 'true');
    const diaSeleccionado = [...diasCalendario.querySelectorAll('button[data-fecha]')]
      .find((boton) => boton.dataset.fecha === fechaSeleccionada);
    (diaSeleccionado || diasCalendario.querySelector('button'))?.focus();
  });
  btnCerrarModalFecha.addEventListener('click', cerrarEditorFecha);
  btnMesAnterior.addEventListener('click', () => {
    mesVisible = new Date(mesVisible.getFullYear(), mesVisible.getMonth() - 1, 1);
    renderCalendario();
  });
  btnMesSiguiente.addEventListener('click', () => {
    mesVisible = new Date(mesVisible.getFullYear(), mesVisible.getMonth() + 1, 1);
    renderCalendario();
  });
  diasCalendario.addEventListener('click', (evento) => {
    if (!(evento.target instanceof Element)) return;
    const boton = evento.target.closest('button[data-fecha]');
    if (!boton) return;
    const fecha = boton.dataset.fecha;
    if (!fecha) return;
    fechaSeleccionada = fecha;
    estadoFecha.textContent = '';
    renderCalendario();
    diasCalendario.querySelector(`[data-fecha="${fechaSeleccionada}"]`)?.focus();
  });
  modalFecha.addEventListener('click', (evento) => {
    if (evento.target === modalFecha) cerrarEditorFecha();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && modalFecha.classList.contains('activo')) {
      cerrarEditorFecha();
    }
  });
  document.getElementById('btnPerfilGuardarFecha').addEventListener('click', guardarFecha);
  document.getElementById('btnPerfilCancelarFecha').addEventListener('click', cerrarEditorFecha);
  btnConfigurarAnki.addEventListener('click', abrirModalAnki);
  document.querySelectorAll('[data-accion-cuenta]').forEach((boton) => {
    boton.addEventListener('click', () => {
      estadoAccion.textContent = 'Próximamente.';
    });
  });
  window.addEventListener('hashchange', aplicarRuta);

  render();
  aplicarRuta();

  return { render };
}
