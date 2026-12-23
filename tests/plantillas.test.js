import assert from 'node:assert/strict';
import test from 'node:test';
import { escaparHTML } from '../js/ui/comun/dom.js';
import { ETIQUETA_MADUREZ, ETIQUETA_NIVEL, ICONO_CHECK, letras } from '../js/ui/test/presentacion.js';
import {
  botonHTML,
  crearMarkupCarga,
  plantillaFinal,
  plantillaResultado,
  plantillaResumenBloque,
  plantillaTarjeta,
  plantillaTarjetaOxford,
  plantillaTarjetaDeckPlantillas
} from '../js/ui/test/plantillas.js';

function salidaAnteriorBoton(n, textoIntervalo, fecha, nivelSugerido) {
  return `
        <button type="button" class="repaso-btn-confianza btn-${n.nivel} ${nivelSugerido === n.nivel ? 'sugerido' : ''}" data-nivel="${n.nivel}">
          <span class="repaso-btn-linea"><span class="repaso-tecla">${n.tecla}</span> ${n.etiqueta}</span>
          <span class="repaso-btn-dias">${textoIntervalo}</span>
          ${fecha ? `<span class="repaso-btn-fecha">${escaparHTML(fecha)}</span>` : ''}
        </button>`;
}

function salidaAnteriorTarjeta({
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

function salidaAnteriorResultado({ acierto, nivelSugerido, textoSugerencia, botonesHTML }) {
  return `
        <div class="repaso-confianza-cab">
          <span class="repaso-confianza-titulo">Calibrar confianza</span>
          <span class="badge ${acierto ? 'badge--acierto' : 'badge--fallo'} optical-right">${acierto ? '¡Correcto!' : 'Incorrecta'}</span>
        </div>
        <p class="repaso-sugerencia nivel-${nivelSugerido}">
          <span class="repaso-sugerencia-tag optical-left">Sugerida: ${escaparHTML(ETIQUETA_NIVEL[nivelSugerido])}</span>
          <span class="repaso-sugerencia-texto">${escaparHTML(textoSugerencia)}</span>
        </p>
        <div class="repaso-confianza-botones">
          ${botonesHTML}
        </div>
      `;
}

function salidaAnteriorResumen({ numeroBloque, correctas, respondidas, titulo, textoBoton }) {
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

function salidaAnteriorFinal({
  modo, repasadas, temaTitulo, contadores, rachaMax, cola, tiempos, debiles,
  falloSincronizacionProgreso, falloSincronizacionFlags, hayMas
}) {
  const bloqueDebiles = debiles.length ? `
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
  let bloqueTiempos = '';
  if (tiempos) {
    bloqueTiempos = `
          <div class="repaso-tiempos">
            <div class="repaso-tiempos-fila">
              <div class="repaso-tiempo-item"><strong>${tiempos.mediana}</strong><span>Mediana de hoy</span></div>
              <div class="repaso-tiempo-item"><strong>${tiempos.media}</strong><span>Media por pregunta</span></div>
              <div class="repaso-tiempo-item limite"><strong>${tiempos.limite}s</strong><span>Límite DGT</span></div>
            </div>
            <div class="repaso-tiempos-barra" aria-hidden="true"><div class="repaso-tiempos-relleno" style="width:${tiempos.pct}%"></div></div>
            <p class="repaso-tiempos-mejora ${tiempos.nMejoradas > 0 ? 'hay-mejora' : ''}">${tiempos.textoMejora}</p>
            <p class="repaso-tiempos-nota">Usas de media el ${tiempos.pct} % del tiempo por pregunta del examen (${tiempos.cantidad} ${tiempos.cantidad === 1 ? 'respuesta' : 'respuestas'} cronometradas).</p>
          </div>`;
  }
  return `
        <div class="repaso-final">
          <div class="repaso-final-icono" aria-hidden="true">✓</div>
          <h2>${modo === 'tema'
    ? repasadas ? `¡Tema ${escaparHTML(temaTitulo)} completado!` : `No hay preguntas disponibles en ${escaparHTML(temaTitulo)}`
    : modo === 'falladas'
      ? repasadas ? '¡Repaso de falladas completado!' : 'No tienes preguntas falladas'
      : repasadas ? '¡Repaso de hoy completado!' : '¡Estás al día!'}</h2>
          <p class="repaso-final-sub">${repasadas
    ? `Has repasado ${repasadas} ${repasadas === 1 ? 'tarjeta' : 'tarjetas'} (${contadores.again} ${contadores.again === 1 ? 'repetición' : 'repeticiones'} por «Again»).`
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
          ${bloqueDebiles}
          ${falloSincronizacionProgreso ? '<p class="repaso-aviso-nube" role="status">⚠ No se pudo sincronizar todo el progreso; sigue guardado en este dispositivo.</p>' : ''}
          ${falloSincronizacionFlags ? '<p class="repaso-aviso-nube" role="status">⚠ No se pudieron enviar todas las correcciones; siguen guardadas en este dispositivo.</p>' : ''}
          <p class="repaso-final-sub">${cola.totalMazo} preguntas en seguimiento · examen en ${cola.diasRestantes} ${cola.diasRestantes === 1 ? 'día' : 'días'}</p>
          ${hayMas ? `<a class="btn btn--contorno btn--lg" href="test.html?modo=repaso">Seguir con ${cola.colaHoy.length} ${cola.colaHoy.length === 1 ? 'tarjeta más' : 'tarjetas más'}</a>` : ''}
          <a class="btn btn--primario btn--lg" href="index.html">Volver al panel <kbd>Enter</kbd></a>
        </div>
      `;
}

test('crearMarkupCarga mantiene el HTML anterior en ambos casos', () => {
  for (const texto of ['Cargando...', 'Carga <& "especial"']) {
    const esperado = `<div class="repaso-carga" role="status" aria-live="polite"><div class="repaso-spinner" aria-hidden="true"></div><p>${escaparHTML(texto)}</p></div>`;
    assert.equal(crearMarkupCarga(texto), esperado);
  }
});

test('botonHTML mantiene el HTML anterior en ambos casos', () => {
  const casos = [
    [{ nivel: 'hard', tecla: '1', etiqueta: 'Hard' }, '1 día', '', 'hard'],
    [{ nivel: 'easy', tecla: '3', etiqueta: 'Easy' }, '4 días', '<&"', 'medium']
  ];
  for (const args of casos) {
    assert.equal(botonHTML(...args), salidaAnteriorBoton(...args));
  }
});

test('plantillaTarjeta mantiene el HTML anterior en ambos casos', () => {
  const casos = [
    {
      imagenSrc: '', repeticion: '', refTest: '070', refPregunta: '01', categoria: 'Vía',
      madurez: 'nueva', textoPregunta: '¿Texto?', opciones: ['Sí', 'No'], ordenVisual: [0, 1], numOpciones: 2
    },
    {
      imagenSrc: '/img?a=1&b=2', repeticion: '<span class="badge badge--aviso badge--mayus badge--sm">Repetición</span>',
      refTest: '071<&"', refPregunta: '02', categoria: 'Señal <&"', madurez: 'especial <&"',
      textoPregunta: '¿Señal <&" peligrosa?', opciones: ['Opción 1', 'Opción 2 <&"'], ordenVisual: [1, 0], numOpciones: 3
    }
  ];
  for (const datos of casos) {
    assert.equal(plantillaTarjeta(datos), salidaAnteriorTarjeta(datos));
  }
});

test('plantillaTarjetaDeckPlantillas muestra un campo inline por segmento', () => {
  const html = plantillaTarjetaDeckPlantillas({
    tarjeta: {
      skill_tag: 'contrast',
      last_instance: {
        prompt: 'Tom usually ______ (play) football, but today ______ (not / play).',
        answer_template: "plays / isn't playing"
      }
    },
    madurez: 'nueva',
    repeticion: ''
  });

  assert.match(html, /Present Simple vs Continuous/);
  assert.match(html, /id="grammarRespuesta0"[^>]*autofocus/);
  assert.match(html, /id="grammarRespuesta1"/);
  assert.match(html, /id="grammarForm"/);
  assert.equal((html.match(/class="grammar-respuesta"/g) || []).length, 2);
});

test('plantillaTarjetaDeckPlantillas separa con una barra respuestas múltiples en un solo hueco', () => {
  const html = plantillaTarjetaDeckPlantillas({
    tarjeta: {
      last_instance: {
        prompt: 'Complete ______.',
        answer_template: 'plays / is playing'
      }
    },
    madurez: 'nueva',
    repeticion: ''
  });

  assert.equal((html.match(/class="grammar-respuesta"/g) || []).length, 2);
  assert.match(html, /grammar-respuesta-separador/);
});

test('plantillaTarjetaOxford pide significado, detalla categoría y alinea el audio con la frase', () => {
  const html = plantillaTarjetaOxford({
    tarjeta: {
      level: 'A1',
      word: 'apple <script>',
      translation: 'manzana & pera',
      partOfSpeech: 'Sustantivo',
      definition: '1. (Sustantivo) Fruta.',
      irregularForms: '',
      sentence: 'I ate an apple.',
      audio: {
        word: ['audio/oxford3000/apple.mp3'],
        sentence: ['audio/oxford3000/example.mp3']
      }
    },
    madurez: 'nueva',
    repeticion: ''
  });

  assert.match(html, /Oxford 3000/);
  assert.match(html, /apple &lt;script&gt;/);
  assert.match(html, /manzana &amp; pera/);
  assert.match(html, /id="oxfordTraduccion"[^>]*placeholder="Escribe la traducción en español\.\.\."[^>]*autofocus/);
  assert.match(html, /id="oxfordMostrarRespuesta" type="button">Mostrar respuesta/);
  assert.match(html, /Espacio<\/kbd> comprobar · <kbd>Enter<\/kbd> escuchar/);
  assert.match(html, /id="oxfordTraduccionCheck"[^>]*aria-hidden="true" hidden>✓<\/span>/);
  assert.match(html, /id="oxfordCorregir" type="submit">Corregir/);
  assert.match(html, /aria-label="Escuchar palabra"/);
  assert.match(html, /class="oxford-palabra"[\s\S]*class="oxford-audio"/);
  assert.match(html, /id="oxfordRespuesta" aria-live="polite" hidden/);
  assert.match(html, /<dt>Definición<\/dt><dd>1\. \(Sustantivo\) Fruta\.<\/dd>/);
  assert.match(html, /<dt>Frase de ejemplo en inglés<\/dt><dd class="oxford-frase-ejemplo"><span>I ate an apple\.<\/span><button[^>]*oxford-audio--pequeno/);
  assert.match(html, /<dt>Frase de ejemplo en español<\/dt>[\s\S]*<\/dl>/);
  assert.ok(html.indexOf('Frase de ejemplo en español') > html.indexOf('Frase de ejemplo en inglés'));
  assert.doesNotMatch(html, /<dt>Traducción<\/dt>/);
  assert.doesNotMatch(html, /Categoría gramatical/);
  assert.match(html, /data-oxford-audio="audio\/oxford3000\/apple\.mp3"/);
  assert.doesNotMatch(html, /<script>/);
});

test('plantillaTarjetaOxford permite presentar el mazo de verbos irregulares y sus audios', () => {
  const html = plantillaTarjetaOxford({
    tarjeta: {
      deckId: 'English_Irregular_verbs',
      word: 'fall',
      translation: 'Una manzana cayó.',
      definition: 'caer',
      irregularForms: 'fell (pasado) / fallen (participio)',
      sentence: 'An apple fell from the tree.',
      audio: {
        word: ['audio/irregular-verbs/word_fall.mp3'],
        past: ['audio/irregular-verbs/past_fall.mp3'],
        participle: ['audio/irregular-verbs/participle_fall.mp3'],
        sentence: ['audio/irregular-verbs/sentence_fall.mp3']
      }
    },
    madurez: 'nueva',
    repeticion: '',
    tituloMazo: 'English Irregular Verbs'
  });

  assert.match(html, /English Irregular Verbs/);
  assert.doesNotMatch(html, /badge badge--neutro badge--sm/);
  assert.match(html, /fell \(pasado\) \/ fallen \(participio\)/);
  assert.match(html, /aria-label="Escuchar pasado"/);
  assert.match(html, /aria-label="Escuchar participio"/);
  assert.match(html, /data-oxford-audio="audio\/irregular-verbs\/word_fall\.mp3"/);
});

test('plantillaTarjetaOxford pide una forma inglesa para el deck de verbos', () => {
  const html = plantillaTarjetaOxford({
    tarjeta: {
      deckId: 'English_Irregular_verbs',
      word: 'fall',
      definition: 'caer',
      irregularForms: 'fell (pasado) / fallen (participio)'
    },
    madurez: 'nueva',
    repeticion: '',
    tituloMazo: 'English Irregular Verbs'
  });

  assert.match(html, /Tu forma irregular/);
  assert.match(html, /lang="en"/);
  assert.match(html, /Escribe el pasado o participio en inglés/);
});

test('plantillaResultado mantiene el HTML anterior en ambos casos', () => {
  const casos = [
    { acierto: true, nivelSugerido: 'hard', textoSugerencia: 'Sigue así', botonesHTML: '<button>Hard</button>' },
    { acierto: false, nivelSugerido: 'medium', textoSugerencia: 'Texto <&" escapado', botonesHTML: '<button>Medium</button>' }
  ];
  for (const datos of casos) {
    assert.equal(plantillaResultado(datos), salidaAnteriorResultado(datos));
  }
});

test('plantillaResultado muestra la dificultad sugerida en el encabezado del modo vocabulario', () => {
  const html = plantillaResultado({
    acierto: true,
    nivelSugerido: 'medium',
    textoSugerencia: 'Elige la dificultad que mejor refleje cuánto recordabas.',
    botonesHTML: '<button>Medium</button>',
    esVocabulario: true
  });

  assert.match(html, /class="badge badge--neutro optical-right">Sugerida: Medium<\/span>/);
  assert.doesNotMatch(html, /Respuesta revelada/);
  assert.doesNotMatch(html, /repaso-sugerencia-tag/);
  assert.doesNotMatch(html, /Elige la dificultad que mejor refleje cuánto recordabas/);
  assert.doesNotMatch(html, /repaso-sugerencia-texto/);
});

test('plantillaResumenBloque mantiene el HTML anterior en ambos casos', () => {
  const casos = [
    { numeroBloque: 1, correctas: 7, respondidas: 10, titulo: '¡Muy bien!', textoBoton: 'Continuar' },
    { numeroBloque: 2, correctas: 4, respondidas: 10, titulo: 'Bloque <&" terminado', textoBoton: 'Ver <&" resumen' }
  ];
  for (const datos of casos) {
    assert.equal(plantillaResumenBloque(datos), salidaAnteriorResumen(datos));
  }
});

test('plantillaFinal mantiene el HTML anterior en ambos casos', () => {
  const casos = [
    {
      modo: 'tema', repasadas: 0, temaTitulo: 'Tema <&"', contadores: { again: 0 }, rachaMax: 0,
      cola: { nuevas: 1, aprendiendo: 2, jovenes: 3, maduras: 4, totalMazo: 10, diasRestantes: 1, colaHoy: [] },
      tiempos: null, debiles: [], falloSincronizacionProgreso: false, falloSincronizacionFlags: false, hayMas: false
    },
    {
      modo: 'falladas', repasadas: 2, temaTitulo: '', contadores: { again: 1 }, rachaMax: 3,
      cola: { nuevas: 2, aprendiendo: 1, jovenes: 0, maduras: 4, totalMazo: 8, diasRestantes: 2, colaHoy: ['a', 'b'] },
      tiempos: {
        nMejoradas: 1, textoMejora: 'Mejora <&"', mediana: '4.0s', media: '5.0s',
        pct: 8, cantidad: 2, limite: 60
      },
      debiles: [{ categoria: 'Vía <&"', tasaFallo: 0.25 }],
      falloSincronizacionProgreso: true, falloSincronizacionFlags: true, hayMas: true
    }
  ];
  for (const datos of casos) {
    assert.equal(plantillaFinal(datos), salidaAnteriorFinal(datos));
  }
});

test('plantillaFinal omite los datos DGT en los mazos de inglés', () => {
  const html = plantillaFinal({
    modo: 'repaso',
    testId: null,
    deckId: 'English_Irregular_verbs',
    repasadas: 10,
    temaTitulo: '',
    contadores: { again: 3 },
    rachaMax: 0,
    cola: {
      nuevas: 130,
      aprendiendo: 8,
      jovenes: 2,
      maduras: 0,
      totalMazo: 140,
      diasRestantes: 1,
      colaHoy: []
    },
    tiempos: {
      nMejoradas: 0,
      textoMejora: 'Aún no hay tiempos previos.',
      mediana: '2.8s',
      media: '4.7s',
      pct: 8,
      cantidad: 13,
      limite: 60
    },
    debiles: [{ categoria: 'Velocidad', tasaFallo: 0.65 }],
    falloSincronizacionProgreso: false,
    falloSincronizacionFlags: false,
    hayMas: false
  });

  assert.doesNotMatch(html, /Velocidad|Categorías a reforzar|Límite DGT|Usas de media|examen en/);
  assert.match(html, /repaso-tiempos-fila--compacta/);
  assert.match(html, /Mediana de hoy/);
  assert.match(html, /Media por pregunta/);
  assert.match(html, /140 tarjetas en seguimiento/);
});
