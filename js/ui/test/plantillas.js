import { escaparHTML } from '../comun/dom.js';
import { ETIQUETA_MADUREZ, ETIQUETA_NIVEL, ICONO_CHECK, letras } from './presentacion.js';

/**
 * Crea el HTML accesible del indicador de carga.
 * @param {string} texto Texto que se mostrará mientras carga.
 * @returns {string} Marcado del indicador de carga.
 */
export function crearMarkupCarga(texto) {
  return `<div class="repaso-carga" role="status" aria-live="polite"><div class="repaso-spinner" aria-hidden="true"></div><p>${escaparHTML(texto)}</p></div>`;
}

/**
 * Genera un botón de evaluación para un nivel de confianza.
 * @param {{nivel: string, tecla: string, etiqueta: string}} n Definición del nivel.
 * @param {string} textoIntervalo Etiqueta localizada del intervalo.
 * @param {string} fecha Fecha breve del próximo repaso, si existe.
 * @param {string} nivelSugerido Nivel sugerido.
 * @returns {string} Fragmento HTML del botón.
 */
export function botonHTML(n, textoIntervalo, fecha, nivelSugerido, mostrarTecla = true) {
  return `
        <button type="button" class="repaso-btn-confianza btn-${n.nivel} ${nivelSugerido === n.nivel ? 'sugerido' : ''}" data-nivel="${n.nivel}">
          <span class="repaso-btn-linea">${mostrarTecla ? `<span class="repaso-tecla">${n.tecla}</span> ` : ''}${n.etiqueta}</span>
          <span class="repaso-btn-dias">${textoIntervalo}</span>
          ${fecha ? `<span class="repaso-btn-fecha">${escaparHTML(fecha)}</span>` : ''}
        </button>`;
}

/**
 * Construye el marcado de una tarjeta de repaso.
 * @param {Object} datos Datos visibles de la tarjeta y sus opciones.
 * @returns {string} Marcado de la tarjeta.
 */
export function plantillaTarjeta({
  imagenSrc, repeticion, refTest, refPregunta, categoria, madurez,
  textoPregunta, opciones, ordenVisual, numOpciones
}) {
  const opcionesHTML = ordenVisual.map((idxOriginal, i) => `
        <button type="button" class="opcion opcion--tarjeta" data-op="${i}">
          <span class="repaso-tecla" aria-hidden="true">${i + 1}</span>
          <span class="repaso-opcion-texto"><span class="opcion-letra">${letras[i]})</span> ${escaparHTML(opciones[idxOriginal])}</span>
          <span class="repaso-opcion-icono" aria-hidden="true"></span>
        </button>
      `).join('');

  return `
        <article class="repaso-tarjeta ${imagenSrc ? 'con-imagen' : ''}" id="repasoTarjeta">
          <div class="repaso-contexto">
            <span class="repaso-contexto-izq">
              <span>Test ${escaparHTML(refTest)} · Pregunta ${escaparHTML(refPregunta)}</span>
              ${categoria ? `<span class="badge badge--neutro badge--sm">${escaparHTML(categoria)}</span>` : ''}
            </span>
            <span class="repaso-contexto-der">
              ${repeticion}
              <span class="badge badge--mayus madurez-${escaparHTML(madurez)} optical-right">${ETIQUETA_MADUREZ[madurez] || escaparHTML(madurez)}</span>
            </span>
          </div>
          <div class="repaso-cuerpo">
            <h2 class="repaso-enunciado">${escaparHTML(textoPregunta)}</h2>
            ${imagenSrc ? `<div class="repaso-media"><img src="${escaparHTML(imagenSrc)}" alt="Imagen de la pregunta"></div>` : ''}
            <div class="repaso-opciones" role="group" aria-label="Respuestas">${opcionesHTML}</div>
          </div>
        </article>
        <section class="repaso-confianza" id="repasoConfianza" aria-label="Calibrar confianza" hidden></section>
        <p class="repaso-ayuda" id="repasoAyuda">Pulsa <kbd>1</kbd> <kbd>2</kbd>${numOpciones > 2 ? ' <kbd>3</kbd>' : ''} para responder</p>
        <p class="repaso-aviso-nube" id="repasoAvisoNube" hidden>⚠ No se pudo sincronizar con la nube; el avance está guardado en este dispositivo.</p>
      `;
}

/**
 * Construye una tarjeta Oxford con anverso, respuesta y audios.
 * @param {Object} datos Datos léxicos de la tarjeta y su estado Anki.
 * @returns {string} Fragmento HTML de la tarjeta.
 */
export function plantillaTarjetaOxford({
  tarjeta, madurez, repeticion, tituloMazo = "Oxford 3000"
}) {
  const esMazoVerbos = tarjeta.deckId === "English_Irregular_verbs";
  const audioPalabra = tarjeta.audio?.word?.[0];
  const audioEjemplo = tarjeta.audio?.sentence?.[0];
  const botonAudio = (ruta, etiqueta, pequeno = false) => ruta
    ? `<button type="button" class="oxford-audio${pequeno ? " oxford-audio--pequeno" : ""}" aria-label="${etiqueta}" data-oxford-audio="${escaparHTML(ruta)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg></button>`
    : "";
  const detalle = (etiqueta, valor) => valor
    ? `<div class="oxford-detalle"><dt>${etiqueta}</dt><dd>${escaparHTML(valor)}</dd></div>`
    : "";
  const formasIrregulares = tarjeta.irregularForms
    ? `<div class="oxford-detalle"><dt>Formas irregulares</dt><dd class="oxford-formas-irregulares"><span>${escaparHTML(tarjeta.irregularForms)}</span>${botonAudio(tarjeta.audio?.past?.[0], "Escuchar pasado")}${botonAudio(tarjeta.audio?.participle?.[0], "Escuchar participio")}</dd></div>`
    : "";

  return `
        <article class="repaso-tarjeta oxford-tarjeta" id="repasoTarjeta">
          <div class="repaso-contexto">
            <span class="repaso-contexto-izq"><span>${escaparHTML(tituloMazo)}</span>${tarjeta.level ? `<span class="badge badge--neutro badge--sm">${escaparHTML(tarjeta.level)}</span>` : ""}</span>
            <span class="repaso-contexto-der">
              ${repeticion}
              <span class="badge badge--mayus madurez-${escaparHTML(madurez)} optical-right">${ETIQUETA_MADUREZ[madurez] || escaparHTML(madurez)}</span>
            </span>
          </div>
          <div class="repaso-cuerpo">
            <div class="oxford-palabra">
              <h2 class="repaso-enunciado">${escaparHTML(tarjeta.word)}</h2>
              ${botonAudio(audioPalabra, "Escuchar palabra")}
            </div>
            <form class="oxford-traduccion-form" id="oxfordTraduccionForm">
              <label for="oxfordTraduccion">${esMazoVerbos ? "Tu forma irregular" : "Tu traducción"}</label>
              <div class="oxford-traduccion-control">
                <span class="oxford-traduccion-input-wrap">
                  <input id="oxfordTraduccion" name="traduccion" type="text" lang="${esMazoVerbos ? "en" : "es"}" autocomplete="off" placeholder="${esMazoVerbos ? "Escribe el pasado o participio en inglés..." : "Escribe la traducción en español..."}" autofocus>
                  <span class="oxford-traduccion-check" id="oxfordTraduccionCheck" aria-hidden="true" hidden>✓</span>
                </span>
                <button class="btn btn--primario oxford-corregir--vacio" id="oxfordCorregir" type="submit">Corregir</button>
                <button class="btn btn--secundario" id="oxfordMostrarRespuesta" type="button">Mostrar respuesta</button>
              </div>
            </form>
            <section class="oxford-respuesta" id="oxfordRespuesta" aria-live="polite" hidden>
              <p class="oxford-feedback" id="oxfordFeedback" role="status" hidden></p>
              <dl class="oxford-detalles">
                ${detalle("Definición", tarjeta.definition)}
                ${formasIrregulares}
                ${tarjeta.sentence
                  ? `<div class="oxford-detalle"><dt>Frase de ejemplo en inglés</dt><dd class="oxford-frase-ejemplo"><span>${escaparHTML(tarjeta.sentence)}</span>${botonAudio(audioEjemplo, "Escuchar frase de ejemplo", true)}</dd></div>`
                  : ""}
                ${detalle("Frase de ejemplo en español", tarjeta.translation)}
              </dl>
            </section>
            <p class="oxford-audio-estado" id="oxfordAudioEstado" role="status" aria-live="polite"></p>
          </div>
        </article>
        <section class="repaso-confianza" id="repasoConfianza" aria-label="Calificar recuerdo" hidden></section>
        <p class="repaso-ayuda" id="repasoAyuda"><kbd>Espacio</kbd> comprobar · <kbd>Enter</kbd> escuchar</p>
        <p class="repaso-aviso-nube" id="repasoAvisoNube" hidden>⚠ No se pudo sincronizar con la nube; el avance está guardado en este dispositivo.</p>
      `;
}

/**
 * Construye una tarjeta con respuesta escrita a partir de una instancia aleatoria.
 * @param {Object} datos Datos de la regla y de la instancia activa.
 * @returns {string} Marcado de la tarjeta.
 */
export function plantillaTarjetaDeckPlantillas({
  tarjeta, madurez, repeticion, tituloMazo = "Present Simple vs Continuous"
}) {
  const instancia = tarjeta.last_instance;
  const segmentos = instancia.answer_template.split("/");
  const partesPrompt = instancia.prompt.split(/_{3,}/g);
  const tieneHuecos = partesPrompt.length > 1;
  const campo = (indice) => `
                <span class="oxford-traduccion-input-wrap grammar-respuesta-wrap">
                  <input class="grammar-respuesta" id="grammarRespuesta${indice}" name="respuesta${indice + 1}" type="text" lang="en" autocomplete="off" aria-label="Respuesta ${indice + 1}" ${indice === 0 ? "autofocus" : ""}>
                  <span class="oxford-traduccion-check" id="grammarCheck${indice}" aria-hidden="true" hidden>✓</span>
                </span>`;
  const enunciado = tieneHuecos
    ? partesPrompt.map((parte, indice) => {
      if (indice >= partesPrompt.length - 1) return escaparHTML(parte);
      const entradas = partesPrompt.length === 2 && segmentos.length > 1
        ? segmentos.map((_, respuestaIdx) => campo(respuestaIdx))
          .join('<span class="grammar-respuesta-separador" aria-hidden="true">/</span>')
        : campo(indice);
      return `${escaparHTML(parte)}${entradas}`;
    }).join("")
    : escaparHTML(instancia.prompt);
  const camposSueltos = tieneHuecos
    ? ""
    : `<div class="grammar-respuestas">${segmentos.map((_, indice) => campo(indice)).join("")}</div>`;

  return `
        <article class="repaso-tarjeta grammar-tarjeta" id="repasoTarjeta">
          <div class="repaso-contexto">
            <span class="repaso-contexto-izq"><span>${escaparHTML(tituloMazo)}</span><span class="badge badge--neutro badge--sm">${escaparHTML(tarjeta.skill_tag || "Gramática")}</span></span>
            <span class="repaso-contexto-der">
              ${repeticion}
              <span class="badge badge--mayus madurez-${escaparHTML(madurez)} optical-right">${ETIQUETA_MADUREZ[madurez] || escaparHTML(madurez)}</span>
            </span>
          </div>
          <div class="repaso-cuerpo">
            <form class="oxford-traduccion-form grammar-form" id="grammarForm">
              <label for="grammarRespuesta0">${tieneHuecos ? "Completa la frase" : "Escribe la respuesta en inglés"}</label>
              <p class="repaso-enunciado grammar-enunciado">${enunciado}</p>
              ${camposSueltos}
              <div class="oxford-traduccion-control">
                <button class="btn btn--primario oxford-corregir--vacio" id="grammarCorregir" type="submit">Corregir</button>
                <button class="btn btn--secundario" id="grammarMostrarRespuesta" type="button">Mostrar respuesta</button>
              </div>
            </form>
            <section class="oxford-respuesta" id="grammarRespuesta" aria-live="polite" hidden>
              <p class="oxford-feedback" id="grammarFeedback" role="status" hidden></p>
              <p class="grammar-respuesta-correcta" id="grammarRespuestaCorrecta" hidden></p>
            </section>
          </div>
        </article>
        <section class="repaso-confianza" id="repasoConfianza" aria-label="Calificar recuerdo" hidden></section>
        <p class="repaso-ayuda" id="repasoAyuda"><kbd>Espacio</kbd> comprobar</p>
        <p class="repaso-aviso-nube" id="repasoAvisoNube" hidden>⚠ No se pudo sincronizar con la nube; el avance está guardado en este dispositivo.</p>
      `;
}

/**
 * Construye el panel de resultado y calibración de confianza.
 * @param {Object} datos Datos del resultado y los botones ya generados.
 * @returns {string} Marcado del resultado.
 */
export function plantillaResultado({
  acierto, nivelSugerido, textoSugerencia, botonesHTML: botones, esVocabulario = false
}) {
  const titulo = esVocabulario ? "Califica cuánto recordabas" : "Calibrar confianza";
  const estado = esVocabulario
    ? `Sugerida: ${ETIQUETA_NIVEL[nivelSugerido]}`
    : acierto ? "¡Correcto!" : "Incorrecta";
  const claseEstado = esVocabulario
    ? "badge--neutro"
    : acierto ? "badge--acierto" : "badge--fallo";
  return `
        <div class="repaso-confianza-cab">
          <span class="repaso-confianza-titulo">${titulo}</span>
          <span class="badge ${claseEstado} optical-right">${estado}</span>
        </div>${esVocabulario ? '' : `
        <p class="repaso-sugerencia nivel-${nivelSugerido}">
          <span class="repaso-sugerencia-tag optical-left">Sugerida: ${escaparHTML(ETIQUETA_NIVEL[nivelSugerido])}</span>
          <span class="repaso-sugerencia-texto">${escaparHTML(textoSugerencia)}</span>
        </p>`}
        <div class="repaso-confianza-botones">
          ${botones}
        </div>
      `;
}

/**
 * Construye el resumen del bloque de preguntas.
 * @param {Object} datos Métricas y textos del bloque.
 * @returns {string} Marcado del resumen.
 */
export function plantillaResumenBloque({ numeroBloque, correctas, respondidas, titulo, textoBoton }) {
  return `
        <section class="repaso-final repaso-bloque-resumen" role="status" aria-live="polite" aria-labelledby="repasoBloqueTitulo">
          <div class="repaso-bloque-encabezado">
            <div class="repaso-final-icono">${ICONO_CHECK}</div>
            <p class="badge badge--acierto badge--mayus">Bloque ${numeroBloque}</p>
            <h2 id="repasoBloqueTitulo">${titulo}</h2>
          </div>
          <div class="repaso-bloque-puntuacion" aria-label="${correctas} correctas de ${respondidas}">
            <strong>${correctas}<span>/${respondidas}</span></strong>
            <span>correctas</span>
          </div>
          <div class="repaso-bloque-acciones">
            <button type="button" class="btn btn--primario btn--lg" id="btnContinuarBloque">${textoBoton}</button>
            <a class="repaso-bloque-salir" href="index.html">Ir al panel</a>
          </div>
        </section>`;
}

function markupCategoriasDebiles(debiles) {
  return debiles.length ? `
        <div class="repaso-debiles">
          <h3 class="repaso-debiles-titulo">Categorías a reforzar</h3>
          <ul class="repaso-debiles-lista">
            ${debiles.map((c) => {
    const pct = Math.round(c.tasaFallo * 100);
    return `
              <li class="repaso-debil-item">
                <span class="repaso-debil-nombre">${escaparHTML(c.categoria)}</span>
                <span class="repaso-debil-barra" aria-hidden="true"><span style="width:${pct}%"></span></span>
                <span class="repaso-debil-pct">${pct} % de fallos</span>
              </li>`;
  }).join('')}
          </ul>
        </div>` : '';
}

function markupTiempos(tiempos, esDeckIngles = false) {
  if (!tiempos) return '';
  return `
          <div class="repaso-tiempos">
            <div class="repaso-tiempos-fila${esDeckIngles ? ' repaso-tiempos-fila--compacta' : ''}">
              <div class="repaso-tiempo-item"><strong>${tiempos.mediana}</strong><span>Mediana de hoy</span></div>
              <div class="repaso-tiempo-item"><strong>${tiempos.media}</strong><span>Media por pregunta</span></div>
              ${esDeckIngles ? '' : `<div class="repaso-tiempo-item limite"><strong>${tiempos.limite}s</strong><span>Límite DGT</span></div>`}
            </div>
            ${esDeckIngles ? '' : `<div class="repaso-tiempos-barra" aria-hidden="true"><div class="repaso-tiempos-relleno" style="width:${tiempos.pct}%"></div></div>`}
            <p class="repaso-tiempos-mejora ${tiempos.nMejoradas > 0 ? 'hay-mejora' : ''}">${tiempos.textoMejora}</p>
            ${esDeckIngles ? '' : `<p class="repaso-tiempos-nota">Usas de media el ${tiempos.pct} % del tiempo por pregunta del examen (${tiempos.cantidad} ${tiempos.cantidad === 1 ? 'respuesta' : 'respuestas'} cronometradas).</p>`}
          </div>`;
}

/**
 * Construye el resumen final de la sesión.
 * @param {Object} datos Estadísticas y mensajes de la sesión.
 * @returns {string} Marcado final.
 */
export function plantillaFinal({
  modo, testId, deckId, progresoOxford, repasadas, temaTitulo, contadores, rachaMax, cola, tiempos, debiles,
  falloSincronizacionProgreso, falloSincronizacionFlags, hayMas
}) {
  const decksIngles = ["oxford3000", "English_Irregular_verbs", "survival_motores_a1_a2"];
  const esDeckIngles = decksIngles.includes(deckId);
  const bloqueDebiles = markupCategoriasDebiles(esDeckIngles ? [] : debiles);
  const bloqueTiempos = markupTiempos(tiempos, esDeckIngles);
  const urlContinuar = decksIngles.includes(deckId)
    ? `test.html?modo=repaso&amp;deck=${encodeURIComponent(deckId)}`
    : Number.isInteger(testId) && testId > 0
      ? `test.html?id=${testId}&amp;modo=repaso`
      : 'test.html?modo=repaso';
  const progresoOxfordHTML = progresoOxford
    ? progresoOxford.siguienteNivel
      ? `<p class="repaso-final-sub">Niveles desbloqueados: ${escaparHTML(progresoOxford.nivelesDesbloqueados.join(", "))}. Para desbloquear ${escaparHTML(progresoOxford.siguienteNivel)}, alcanza el ${Math.round(progresoOxford.umbral * 100)} % de madurez en ${escaparHTML(progresoOxford.nivelRequerido)}: ${progresoOxford.maduras}/${progresoOxford.total} tarjetas (${progresoOxford.porcentaje} %).</p>`
      : '<p class="repaso-final-sub">Has desbloqueado todos los niveles CEFR del mazo Oxford 3000.</p>'
    : "";
  const detalleAgain = modo === 'tema'
    ? `${contadores.again} respuestas «Again»`
    : `${contadores.again} ${contadores.again === 1 ? 'repetición' : 'repeticiones'} por «Again»`;
  return `
        <div class="repaso-final">
          <div class="repaso-final-icono" aria-hidden="true">✓</div>
          <h2>${modo === 'tema'
    ? repasadas ? `¡Tema ${escaparHTML(temaTitulo)} completado!` : `No hay preguntas disponibles en ${escaparHTML(temaTitulo)}`
    : modo === 'falladas'
      ? repasadas ? '¡Repaso de falladas completado!' : 'No tienes preguntas falladas'
      : repasadas ? '¡Repaso de hoy completado!' : '¡Estás al día!'}</h2>
          <p class="repaso-final-sub">${repasadas
    ? `Has repasado ${repasadas} ${repasadas === 1 ? 'tarjeta' : 'tarjetas'} (${detalleAgain}).`
    : modo === 'tema' ? `No hay tarjetas nuevas ni revisiones vencidas en el tema ${escaparHTML(temaTitulo)}. Vuelve cuando toque revisarlas.`
      : modo === 'falladas' ? 'No hay preguntas con fallos anteriores en tu mazo.' : 'No tienes tarjetas pendientes para hoy.'}</p>
          ${rachaMax > 0 ? `<div class="badge badge--aviso badge--lg repaso-racha-final">🔥 Mejor racha: ${rachaMax}</div>` : ''}
          <div class="repaso-resumen">
            <div class="repaso-resumen-item madurez-nueva"><strong>${cola.nuevas}</strong><span>Nuevas</span></div>
            <div class="repaso-resumen-item madurez-aprendiendo"><strong>${cola.aprendiendo}</strong><span>Aprendiendo</span></div>
            <div class="repaso-resumen-item madurez-joven"><strong>${cola.jovenes}</strong><span>Jóvenes</span></div>
            <div class="repaso-resumen-item madurez-madura"><strong>${cola.maduras}</strong><span>Maduras</span></div>
          </div>
          ${bloqueTiempos}
          ${bloqueDebiles}${progresoOxfordHTML ? `\n          ${progresoOxfordHTML}` : ""}
          ${falloSincronizacionProgreso ? '<p class="repaso-aviso-nube" role="status">⚠ No se pudo sincronizar todo el progreso; sigue guardado en este dispositivo.</p>' : ''}
          ${falloSincronizacionFlags ? '<p class="repaso-aviso-nube" role="status">⚠ No se pudieron enviar todas las correcciones; siguen guardadas en este dispositivo.</p>' : ''}
          <p class="repaso-final-sub">${cola.totalMazo} ${esDeckIngles ? 'tarjetas' : 'preguntas'} en seguimiento${esDeckIngles ? '' : ` · examen en ${cola.diasRestantes} ${cola.diasRestantes === 1 ? 'día' : 'días'}`}</p>
          ${hayMas ? `<a class="btn btn--contorno btn--lg" href="${urlContinuar}">Seguir con ${cola.colaHoy.length} ${cola.colaHoy.length === 1 ? 'tarjeta más' : 'tarjetas más'}</a>` : ''}
          <a class="btn btn--primario btn--lg" href="index.html">Volver al panel <kbd>Enter</kbd></a>
        </div>
      `;
}
