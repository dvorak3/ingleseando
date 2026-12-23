/**
 * @module
 * @remarks
 * Vistas DOM de la experiencia de repaso Anki.
 */

import { el, escaparHTML, prefiereMovimientoReducido } from '../comun/dom.js';
import { etiquetaIntervalo, fechaCortaISO, fmtSeg } from '../comun/formato.js';
import { ICONO_BANDERA, ICONO_CHECK, ICONO_ASPA, NIVELES } from './presentacion.js';
import {
  botonHTML,
  crearMarkupCarga,
  plantillaResultado,
  plantillaTarjeta,
  plantillaTarjetaOxford,
  plantillaTarjetaDeckPlantillas
} from './plantillas.js';
import { crearControlNota } from './notas.js';
import { guardarNotaTarjeta } from '../../servicios/notas.js';
import {
  coincideRespuestaVocabulario,
  respuestasDesdeDefinicion
} from '../../datos/vocabulario.js';
import {
  coincideRespuestaDeck,
  evaluarTraduccionDeck
} from '../../datos/instancia-deck.js';

function textoFeedbackTraduccion(evaluacion) {
  if (evaluacion.tipo === 'exacta') return '¡Correcto!';
  return evaluacion.tipo === 'errata' ? 'Casi correcta' : 'Revisa las palabras marcadas';
}

function markupSegmentoTraduccion(texto, diferencias) {
  const partes = texto.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\p{L}\p{N}]+/gu) || [];
  const totalPalabras = (texto.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || []).length;
  const marcadas = [];
  const colaPuntuacion = [];
  let palabra = 0;
  for (const parte of partes) {
    if (!/^[\p{L}\p{N}]/u.test(parte)) {
      const faltanAlFinal = diferencias.some((item) => (
        item.tipo === 'ausente' && item.palabra > totalPalabras
      ));
      (faltanAlFinal && palabra === totalPalabras ? colaPuntuacion : marcadas)
        .push(escaparHTML(parte));
      continue;
    }
    palabra += 1;
    for (const diferencia of diferencias.filter((item) => (
      item.tipo === 'ausente' && item.palabra === palabra
    ))) {
      marcadas.push(`<span class="grammar-palabra-corregida"><ins>${escaparHTML(diferencia.esperada)}</ins></span> `);
    }
    const diferencia = diferencias.find((item) => (
      item.escrita && item.palabra === palabra
    ));
    if (!diferencia) {
      marcadas.push(escaparHTML(parte));
      continue;
    }
    const escrita = diferencia.escrita ? `<del>${escaparHTML(parte)}</del>` : '';
    const esperada = diferencia.esperada ? `<ins>${escaparHTML(diferencia.esperada)}</ins>` : '';
    const separador = escrita && esperada
      ? '<span class="grammar-cambio-flecha" aria-label="se corrige a">→</span>'
      : '';
    marcadas.push(`<span class="grammar-palabra-corregida">${escrita}${separador}${esperada}</span>`);
  }
  for (const diferencia of diferencias.filter((item) => (
    item.tipo === 'ausente' && item.palabra > palabra
  ))) {
    marcadas.push(` <span class="grammar-palabra-corregida"><ins>${escaparHTML(diferencia.esperada)}</ins></span>`);
  }
  marcadas.push(...colaPuntuacion);
  return marcadas.join('');
}

function markupCorreccionTraduccion(respuestas, evaluacion) {
  return respuestas.map((respuesta, indice) => {
    const segmento = indice + 1;
    const diferencias = evaluacion.diferencias.filter((item) => item.segmento === segmento);
    return markupSegmentoTraduccion(respuesta, diferencias);
  }).join(' <span class="grammar-separador">/</span> ');
}

/**
 * Crea las funciones de representación del repaso.
 * @param {Object} deps Dependencias de presentación y estado compartido.
 * @returns {Object} Funciones de renderizado.
 */
export function crearRepasoVistas(deps) {
  const {
    BANDERA_VISIBLE, cont, getSesion, setFase, estadoTarjeta,
    obtenerTarjetas, normalizarImagen, categoriaDePregunta,
    obtenerParchePregunta, getSeleccionarOpcion, getCalificar,
    calcularReferencia, previsualizarIntervalosTarjeta
  } = deps;
  const esMazoVerbosIrregulares = (tarjeta) => (
    tarjeta?.deckId === 'English_Irregular_verbs'
  );
  const obtenerRespuestasEsperadas = (tarjeta) => (
    esMazoVerbosIrregulares(tarjeta) ? tarjeta.irregularForms : tarjeta.definition
  );
  let audioActivo = null;

  /**
   * Sugiere un nivel de confianza a partir de acierto y duración, sin calificar automáticamente.
   * @param {boolean} acierto Si la respuesta fue correcta.
   * @param {number} tiempo Tiempo empleado en segundos.
   * @param {number[]} tiemposPrevios Tiempos anteriores de la sesión.
   * @param {number} tiempoMedioTarjeta Media histórica de la tarjeta.
   * @returns {{nivel: 'hard'|'medium'|'easy'|'again', texto: string}} Nivel sugerido y explicación.
   */
  function sugerirConfianza(acierto, tiempo, tiemposPrevios, tiempoMedioTarjeta) {
    const r = calcularReferencia(tiemposPrevios, tiempoMedioTarjeta);
    const esp = fmtSeg(r.esperado);
    const t = fmtSeg(tiempo);

    if (!acierto) return { nivel: 'again', texto: `Incorrecta (${t})` };

    if (tiempo <= r.esperado * 0.85) {
      let texto;
      if (r.hist) {
        const pct = Math.round((tiempo / r.esperado - 1) * 100);
        texto = `¡Más rápida! ${t} vs esperado ${esp} (${pct > 0 ? '+' : ''}${pct}%)`;
      } else {
        texto = r.real ? `Rápida hoy (${t} vs ${esp})` : `Rápida (${t} vs referencia ${esp})`;
      }
      return { nivel: 'easy', texto };
    }
    if (tiempo <= r.esperado * 1.30) return { nivel: 'medium', texto: `Ritmo esperado (${t} vs ${esp})` };
    return { nivel: 'hard', texto: `Más lenta de lo esperado (${t} vs ${esp})` };
  }

  /**
   * Presenta el estado de carga del repaso.
   * @param {string} texto Mensaje de progreso.
   * @returns {void}
   */
  function pintarCarga(texto) {
    setFase('carga');
    cont.innerHTML = crearMarkupCarga(texto);
  }

  /**
   * Sustituye el escenario por un aviso final con enlace de retorno.
   * @param {string} html Contenido HTML del aviso.
   * @returns {void}
   */
  function pintarAviso(html) {
    setFase('final');
    cont.innerHTML = `<div class="repaso-final"><p class="repaso-final-sub">${html}</p><a class="btn btn--primario btn--lg" href="index.html">Volver al panel</a></div>`;
  }

  /* ---------- Barra superior (persistente entre tarjetas) ---------- */
  /**
   * Renderiza la cabecera persistente y el escenario de tarjetas del repaso.
   * @returns {void}
   */
  function montarShell() {
    cont.innerHTML = `
        <header class="repaso-topbar barra-sticky-translucida">
          <div class="repaso-topbar-inner">
            <a href="index.html" class="repaso-cerrar" id="repasoSalir" aria-label="Salir del repaso" title="Salir"><span class="repaso-cerrar-icono" aria-hidden="true">✕</span></a>
            <div class="repaso-progreso-wrap">
              <div class="repaso-progreso" id="repasoProgreso" role="progressbar" aria-label="Progreso del repaso" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <div class="repaso-progreso-barra" id="repasoBarra"></div>
              </div>
              <div class="repaso-contador" id="repasoContador">0 / 0</div>
            </div>
            <div class="repaso-topbar-acciones">
              ${BANDERA_VISIBLE ? `<button type="button" class="btn-bandera" id="btnBandera" title="Corregir esta pregunta" aria-label="Corregir esta pregunta">${ICONO_BANDERA}</button>` : ''}
              <div class="repaso-combo optical-right" id="repasoCombo" title="Racha de aciertos seguidos" aria-live="polite">
                <span class="repaso-combo-fuego" aria-hidden="true">🔥</span>
                <span id="repasoComboNum">0</span>
              </div>
            </div>
          </div>
        </header>
        <main class="repaso-stage" id="repasoStage"></main>
      `;
  }

  /**
   * Actualiza la barra y el contador de avance de la sesión.
   * @returns {void}
   */
  function actualizarProgreso() {
    const sesion = getSesion();
    const pct = sesion.total ? Math.min(100, Math.round((sesion.hechas / sesion.total) * 100)) : 0;
    const barra = el('repasoBarra');
    if (barra) barra.style.width = `${pct}%`;
    const pb = el('repasoProgreso');
    if (pb) pb.setAttribute('aria-valuenow', String(pct));
    const c = el('repasoContador');
    if (c) c.textContent = `${Math.min(sesion.hechas + 1, sesion.total)} / ${sesion.total}`;
  }

  // anim: 'pop' (acierto seguido) | 'cae' (racha reiniciada) | null (solo pintar)
  /**
   * Pinta la racha actual y, si corresponde, dispara su animación.
   * @param {'pop'|'cae'|null} anim Animación de acierto o reinicio; null solo actualiza.
   * @returns {void}
   */
  function pintarCombo(anim) {
    const sesion = getSesion();
    const combo = el('repasoCombo');
    const num = el('repasoComboNum');
    if (!combo || !num) return;
    num.textContent = String(sesion.racha);
    combo.classList.toggle('activo', sesion.racha > 0);
    if (anim) {
      combo.classList.remove('pop', 'cae');
      void combo.offsetWidth; // reinicia la animación aunque se repita seguida
      combo.classList.add(anim);
    }
  }

  /* ---------- Pantalla de tarjeta ---------- */
  /**
   * Renderiza la tarjeta actual con enunciado, opciones, contexto y controles.
   * @returns {void}
   */
  function pintarTarjeta() {
    if (audioActivo) {
      audioActivo.pause();
      audioActivo = null;
    }
    const sesion = getSesion();
    const stage = el('repasoStage');
    const tarjeta = obtenerTarjetas()[estadoTarjeta.claveActual];
    const imagenSrc = normalizarImagen(estadoTarjeta.pregActual.imagen);
    const repeticion = sesion.repetidas.has(estadoTarjeta.claveActual) ? '<span class="badge badge--aviso badge--mayus badge--sm">Repetición</span>' : '';
    const refTest = String(tarjeta.testId).padStart(3, '0');
    const refPregunta = String((Number(tarjeta.preguntaIdx) || 0) + 1).padStart(2, '0');
    // Categoría DGT: la guardada en la tarjeta o, si aún no se ha migrado, la calculada al vuelo
    const categoria = estadoTarjeta.pregActual.deckId === 'survival_motores_a1_a2'
      ? ''
      : tarjeta.categoria
        || (typeof categoriaDePregunta === 'function' ? categoriaDePregunta(estadoTarjeta.pregActual) : '');

    if (estadoTarjeta.pregActual.deckId === 'survival_motores_a1_a2') {
      stage.innerHTML = plantillaTarjetaDeckPlantillas({
        tarjeta: estadoTarjeta.pregActual,
        madurez: tarjeta.madurez,
        repeticion,
        tituloMazo: estadoTarjeta.pregActual.deckName
      });
      const formulario = stage.querySelector('#grammarForm');
      const campos = [...stage.querySelectorAll('.grammar-respuesta')];
      const botonCorregir = stage.querySelector('#grammarCorregir');
      const mostrarRespuesta = () => getSeleccionarOpcion()(0, false);
      campos.forEach((campo) => {
        campo.addEventListener('input', () => {
          botonCorregir.classList.toggle(
            'oxford-corregir--vacio',
            !campos.some((respuesta) => respuesta.value.trim())
          );
        });
        campo.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          event.stopPropagation();
          formulario.requestSubmit();
        });
      });
      formulario.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!campos.some((campo) => campo.value.trim())) {
          mostrarRespuesta();
          return;
        }
        const instancia = estadoTarjeta.pregActual.last_instance;
        const evaluacion = estadoTarjeta.pregActual.type === 'translation_es_en'
          ? evaluarTraduccionDeck(campos.map((campo) => campo.value), instancia)
          : {
            correcta: coincideRespuestaDeck(
              campos.map((campo) => campo.value),
              instancia
            )
          };
        getSeleccionarOpcion()(
          0,
          evaluacion.correcta
        );
      });
      stage.querySelector('#grammarMostrarRespuesta').addEventListener('click', mostrarRespuesta);
      campos[0]?.focus();
    } else if (['oxford3000', 'English_Irregular_verbs'].includes(estadoTarjeta.pregActual.deckId)) {
      stage.innerHTML = plantillaTarjetaOxford({
        tarjeta: estadoTarjeta.pregActual,
        madurez: tarjeta.madurez,
        repeticion,
        tituloMazo: estadoTarjeta.pregActual.deckName
      });
      const formulario = stage.querySelector('#oxfordTraduccionForm');
      const campoTraduccion = stage.querySelector('#oxfordTraduccion');
      const botonCorregir = stage.querySelector('#oxfordCorregir');
      const mostrarRespuesta = () => {
        campoTraduccion.setCustomValidity('');
        getSeleccionarOpcion()(0, false);
      };
      campoTraduccion.addEventListener('input', () => {
        campoTraduccion.setCustomValidity('');
        botonCorregir.classList.toggle('oxford-corregir--vacio', !campoTraduccion.value.trim());
      });
      campoTraduccion.addEventListener('keydown', (event) => {
        if (event.key === ' ' && !campoTraduccion.value.trim()) {
          event.preventDefault();
          event.stopPropagation();
          mostrarRespuesta();
          return;
        }
        if (event.key !== 'Enter') return;
        event.preventDefault();
        event.stopPropagation();
        if (campoTraduccion.value.trim()) {
          formulario.requestSubmit();
          return;
        }
        const botonAudio = stage.querySelector('.oxford-audio:not(.oxford-audio--pequeno)')
          || stage.querySelector('.oxford-audio');
        if (botonAudio) reproducirAudioOxford(botonAudio);
      });
      formulario.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!campoTraduccion.value.trim()) {
          mostrarRespuesta();
          return;
        }
        campoTraduccion.setCustomValidity('');
        const esCorrecta = coincideRespuestaVocabulario(
          campoTraduccion.value,
          obtenerRespuestasEsperadas(estadoTarjeta.pregActual)
        );
        getSeleccionarOpcion()(0, esCorrecta);
      });
      stage.querySelector('#oxfordMostrarRespuesta').addEventListener('click', mostrarRespuesta);
      stage.querySelectorAll('.oxford-audio').forEach((boton) => {
        boton.addEventListener('click', () => reproducirAudioOxford(boton));
      });
      campoTraduccion.focus();
    } else {
      stage.innerHTML = plantillaTarjeta({
        imagenSrc,
        repeticion,
        refTest,
        refPregunta,
        categoria,
        madurez: tarjeta.madurez,
        textoPregunta: estadoTarjeta.pregActual.texto,
        opciones: estadoTarjeta.pregActual.opciones,
        ordenVisual: estadoTarjeta.ordenVisual,
        numOpciones: estadoTarjeta.numOpciones
      });

      stage.querySelectorAll('.opcion--tarjeta').forEach((btn) => {
        btn.addEventListener('click', () => getSeleccionarOpcion()(Number(btn.dataset.op)));
      });
    }
  }

  function reproducirAudioOxford(boton) {
    const estadoAudio = el('oxfordAudioEstado');
    if (estadoAudio) estadoAudio.textContent = '';
    if (audioActivo) {
      audioActivo.pause();
      audioActivo.currentTime = 0;
    }
    const audio = new Audio(new URL(boton.dataset.oxfordAudio, window.location.href));
    audioActivo = audio;
    audio.addEventListener('error', () => {
      const error = audio.error;
      console.error('No se pudo cargar un audio de Oxford 3000:', error);
      if (estadoAudio) estadoAudio.textContent = 'No se pudo cargar este audio.';
    }, { once: true });
    const reproduccion = audio.play();
    if (reproduccion && typeof reproduccion.catch === 'function') {
      reproduccion.catch((error) => {
        console.error('No se pudo reproducir un audio de Oxford 3000:', error);
        if (estadoAudio) estadoAudio.textContent = 'No se pudo reproducir este audio.';
      });
    }
  }

  /**
   * Refleja en el botón de bandera si la pregunta ya tiene una corrección local.
   * @returns {void}
   */
  function actualizarEstadoBandera() {
    const btn = el('btnBandera');
    if (!btn || !estadoTarjeta.claveActual) return;
    const tarjeta = obtenerTarjetas()[estadoTarjeta.claveActual];
    const hayParche = Boolean(tarjeta && typeof obtenerParchePregunta === 'function'
      && obtenerParchePregunta(tarjeta.testId, tarjeta.preguntaIdx));
    btn.classList.toggle('corregida', hayParche);
    btn.title = hayParche ? 'Pregunta ya corregida · editar de nuevo' : 'Corregir esta pregunta';
  }

  /**
   * Revela la respuesta correcta y muestra los niveles de confianza disponibles.
   * @param {boolean} primera Si se muestra por primera vez tras responder.
   * @returns {void}
   */
  function mostrarResultado(primera) {
    const i = estadoTarjeta.seleccionVisual;
    const correcta = estadoTarjeta.correctaVisual;
    const acierto = estadoTarjeta.aciertoActual;
    const tarjetaAntes = obtenerTarjetas()[estadoTarjeta.claveActual] || {};
    const esDeckPlantillas = estadoTarjeta.pregActual.deckId === 'survival_motores_a1_a2';
    const esMazoVocabulario = ['oxford3000', 'English_Irregular_verbs', 'survival_motores_a1_a2']
      .includes(estadoTarjeta.pregActual.deckId);
    const sug = esMazoVocabulario
      ? acierto
        ? { nivel: 'medium', texto: 'Elige la dificultad que mejor refleje cuánto recordabas.' }
        : { nivel: 'again', texto: 'Respuesta no recordada · Again sugerida.' }
      : sugerirConfianza(acierto, estadoTarjeta.tiempoActual, estadoTarjeta.tiemposPrevios, tarjetaAntes.tiempoMedioSeg);
    estadoTarjeta.nivelSugerido = sug.nivel;
    if (esDeckPlantillas) {
      const respuesta = el('grammarRespuesta');
      const feedback = el('grammarFeedback');
      const respuestaCorrecta = el('grammarRespuestaCorrecta');
      const correccion = el('grammarCorreccion');
      const campos = [...cont.querySelectorAll('.grammar-respuesta')];
      const esTraduccion = estadoTarjeta.pregActual.type === 'translation_es_en';
      const evaluacionTraduccion = esTraduccion
        ? evaluarTraduccionDeck(
          campos.map((campo) => campo.value),
          estadoTarjeta.pregActual.last_instance
        )
        : null;
      const casiCorrecta = evaluacionTraduccion?.tipo === 'errata';
      if (respuesta) respuesta.hidden = false;
      campos.forEach((campo, indice) => {
        campo.readOnly = true;
        campo.classList.toggle('oxford-traduccion--correcta', acierto && !casiCorrecta);
        campo.classList.toggle('oxford-traduccion--incorrecta', !acierto);
        campo.classList.toggle('grammar-respuesta--casi', casiCorrecta);
        campo.setAttribute('aria-invalid', String(!acierto));
        const check = el(`grammarCheck${indice}`);
        if (check) {
          check.hidden = false;
          check.textContent = casiCorrecta ? '!' : acierto ? '✓' : '×';
          check.classList.toggle('oxford-traduccion-check--incorrecta', !acierto);
          check.classList.toggle('grammar-check--casi', casiCorrecta);
        }
      });
      el('grammarCorregir').hidden = true;
      el('grammarMostrarRespuesta').hidden = true;
      if (feedback) {
        feedback.classList.toggle('oxford-feedback--sr-only', acierto);
        feedback.classList.toggle('oxford-feedback--incorrecto', !acierto);
        feedback.classList.toggle('grammar-feedback--casi', casiCorrecta);
        feedback.textContent = evaluacionTraduccion
          ? textoFeedbackTraduccion(evaluacionTraduccion)
          : acierto ? '¡Correcto!' : 'No es correcto.';
        if (casiCorrecta) feedback.classList.remove('oxford-feedback--sr-only');
        feedback.hidden = false;
      }
      if (correccion && evaluacionTraduccion) {
        correccion.innerHTML = `
          <span class="grammar-correccion-etiqueta">Tu respuesta</span>
          <p class="grammar-correccion-frase">${markupCorreccionTraduccion(
            campos.map((campo) => campo.value),
            evaluacionTraduccion
          )}</p>`;
        correccion.hidden = false;
        correccion.classList.toggle('grammar-correccion--exacta', evaluacionTraduccion.tipo === 'exacta');
      }
      if (respuestaCorrecta) {
        respuestaCorrecta.textContent = `Respuesta: ${estadoTarjeta.pregActual.last_instance.answer_template}`;
        respuestaCorrecta.hidden = false;
      }
    } else if (esMazoVocabulario) {
      const respuesta = el('oxfordRespuesta');
      const campoTraduccion = el('oxfordTraduccion');
      const esMazoVerbos = esMazoVerbosIrregulares(estadoTarjeta.pregActual);
      const etiquetaTraduccion = cont.querySelector('label[for="oxfordTraduccion"]');
      const botonCorregir = el('oxfordCorregir');
      const botonMostrarRespuesta = el('oxfordMostrarRespuesta');
      const feedback = el('oxfordFeedback');
      const checkTraduccion = el('oxfordTraduccionCheck');
      const respuestasValidas = respuestasDesdeDefinicion(
        obtenerRespuestasEsperadas(estadoTarjeta.pregActual)
      );
      if (respuesta) respuesta.hidden = false;
      if (campoTraduccion) {
        campoTraduccion.readOnly = true;
        campoTraduccion.classList.toggle('oxford-traduccion--correcta', acierto);
        campoTraduccion.classList.toggle('oxford-traduccion--incorrecta', !acierto);
        campoTraduccion.setAttribute('aria-invalid', String(!acierto));
      }
      if (etiquetaTraduccion) {
        etiquetaTraduccion.textContent = esMazoVerbos
          ? 'Tu forma irregular'
          : 'Tu respuesta en español';
      }
      if (botonCorregir) botonCorregir.hidden = true;
      if (botonMostrarRespuesta) botonMostrarRespuesta.hidden = true;
      if (checkTraduccion) {
        checkTraduccion.hidden = false;
        checkTraduccion.textContent = acierto ? '✓' : '×';
        checkTraduccion.classList.toggle('oxford-traduccion-check--incorrecta', !acierto);
      }
      if (feedback) {
        feedback.classList.toggle('oxford-feedback--sr-only', acierto);
        feedback.classList.toggle('oxford-feedback--incorrecto', !acierto);
        feedback.textContent = acierto
          ? '¡Correcto!'
          : esMazoVerbos
            ? `No es correcto. ${respuestasValidas.length > 1 ? 'Formas válidas' : 'Forma válida'}: ${respuestasValidas.join(', ')}.`
            : `No es correcto. ${respuestasValidas.length > 1 ? 'Respuestas válidas' : 'Respuesta válida'} según la definición: ${respuestasValidas.join(', ')}.`;
        feedback.hidden = false;
      }
    }

    cont.querySelectorAll('.opcion--tarjeta').forEach((btn, idx) => {
      btn.classList.add('opcion--bloqueada');
      btn.disabled = true;
      const icono = btn.querySelector('.repaso-opcion-icono');
      if (idx === correcta) {
        btn.classList.add('opcion--correcta');
        if (!acierto) btn.classList.add('opcion--revelada');
        if (icono) icono.innerHTML = ICONO_CHECK;
      } else if (idx === i) {
        btn.classList.add('opcion--fallo');
        if (icono) icono.innerHTML = ICONO_ASPA;
      }
    });

    let intervalos = {};
    let falloPrevisualizacion = false;
    try {
      intervalos = previsualizarIntervalosTarjeta(estadoTarjeta.claveActual) || {};
    } catch (err) {
      console.error('Error previsualizando los intervalos de la tarjeta:', err);
      falloPrevisualizacion = true;
    }
    const panel = el('repasoConfianza');
    const generarBotonHTML = (n) => {
      const intervalo = intervalos[n.nivel];
      const dias = intervalo?.intervaloDias;
      const vencimiento = intervalo?.proximaRevision;
      const esVencimientoIntradia = typeof vencimiento === 'string' && vencimiento.includes('T');
      const fechaVencimiento = esVencimientoIntradia
        ? new Date(vencimiento)
        : null;
      const fecha = !falloPrevisualizacion && fechaVencimiento
        && Number.isFinite(fechaVencimiento.getTime())
        ? `hoy · ${fechaVencimiento.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`
        : !falloPrevisualizacion && typeof vencimiento === 'string' && dias > 0
          ? fechaCortaISO(vencimiento.slice(0, 10))
        : '';
      const textoIntervalo = falloPrevisualizacion
        ? 'No disponible'
        : etiquetaIntervalo(n.nivel, dias, vencimiento);
      return botonHTML(n, textoIntervalo, esMazoVocabulario ? '' : fecha, sug.nivel, !esMazoVocabulario);
    };
    const botones = NIVELES.filter((n) => n.nivel !== 'again').map(generarBotonHTML).join('')
      + '\n          <span class="repaso-confianza-sep" aria-hidden="true"></span>\n          '
      + generarBotonHTML(NIVELES.find((n) => n.nivel === 'again'));
    panel.innerHTML = plantillaResultado({
      acierto,
      nivelSugerido: sug.nivel,
      textoSugerencia: sug.texto,
      botonesHTML: botones,
      esVocabulario: esMazoVocabulario
    });
    if (falloPrevisualizacion) {
      const aviso = document.createElement('p');
      aviso.className = 'repaso-aviso-intervalos';
      aviso.setAttribute('role', 'status');
      aviso.textContent = 'No se pudieron calcular los intervalos; puedes seguir calificando la tarjeta.';
      panel.appendChild(aviso);
    }
    panel.hidden = false;
    panel.querySelectorAll('.repaso-btn-confianza').forEach((btn) => {
      btn.addEventListener('click', () => getCalificar()(btn.dataset.nivel));
    });
    const stage = el('repasoStage');
    const controlNotaAnterior = stage.querySelector('.nota-tarjeta');
    if (controlNotaAnterior) controlNotaAnterior.remove();
    const tarjeta = obtenerTarjetas()[estadoTarjeta.claveActual];
    if (tarjeta && !esMazoVocabulario) {
      panel.appendChild(crearControlNota({
        tarjeta,
        claveTarjeta: estadoTarjeta.claveActual,
        guardarNotaTarjeta
      }));
    }

    const ayuda = el('repasoAyuda');
    if (ayuda) {
      ayuda.innerHTML = esMazoVocabulario
        ? '<kbd>Espacio</kbd> continuar'
        : '<kbd>Espacio</kbd>/<kbd>Enter</kbd> acepta la sugerida y pasa a la siguiente';
    }

    // En pantallas pequeñas asegura que el panel de confianza quede a la vista
    if (primera) {
      requestAnimationFrame(() => {
        panel.scrollIntoView({ behavior: prefiereMovimientoReducido() ? 'auto' : 'smooth', block: 'nearest' });
      });
    }
  }

  return {
    pintarCarga,
    pintarAviso,
    montarShell,
    actualizarProgreso,
    pintarCombo,
    pintarTarjeta,
    actualizarEstadoBandera,
    mostrarResultado
  };
}
