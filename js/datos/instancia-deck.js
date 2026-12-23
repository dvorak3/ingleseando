/**
 * @module
 * @remarks Genera instancias efímeras de tarjetas de decks basados en plantillas.
 */

function expandirPlantilla(texto, variables) {
  return texto.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (coincidencia, ruta) => {
    let valor = variables;
    for (const parte of ruta.split(".")) valor = valor?.[parte];
    if (typeof valor !== "string" && typeof valor !== "number") {
      throw new Error(`La variable "${ruta}" no tiene un valor válido.`);
    }
    return String(valor);
  }).replace(/\s+/g, " ").trim();
}

function segmentosRespuesta(respuesta) {
  return respuesta.split("/").map((segmento) => segmento.replace(/\s+/g, " ").trim());
}

function contarHuecos(texto) {
  return (texto.match(/_{3,}/g) || []).length;
}

function validarReferenciasPlantilla(texto, tarjeta, pools, indice, campo) {
  const expresiones = texto.match(/\{\{\s*[\w.]+\s*\}\}/g) || [];
  for (const expresion of expresiones) {
    const ruta = expresion.slice(2, -2).trim().split(".");
    const [variable, ...propiedades] = ruta;
    const pool = pools[tarjeta.source_pools?.[variable]];
    if (!pool) {
      throw new Error(`La tarjeta ${indice + 1} usa la variable "${variable}" sin un pool válido en ${campo}.`);
    }
    if (propiedades.length && pool.some((valor) => (
      !valor || typeof valor !== "object"
      || propiedades.some((propiedad) => valor[propiedad] === undefined)
    ))) {
      throw new Error(`La tarjeta ${indice + 1} usa la propiedad "${ruta.join(".")}" sin valor en ${campo}.`);
    }
    if (!propiedades.length && pool.some((valor) => (
      typeof valor !== "string" && typeof valor !== "number"
    ))) {
      throw new Error(`La variable "${variable}" de la tarjeta ${indice + 1} debe contener texto en ${campo}.`);
    }
  }
}

/**
 * Valida la estructura de un deck de plantillas.
 * @param {Object} deck Datos del deck.
 * @returns {Object} El mismo deck validado.
 * @throws {Error} Si la estructura o las referencias no son válidas.
 */
export function validarDeckPlantillas(deck) {
  if (
    !deck
    || typeof deck.deck_id !== "string"
    || typeof deck.title !== "string"
    || !deck.pools
    || typeof deck.pools !== "object"
    || !Array.isArray(deck.cards)
    || !deck.cards.length
  ) {
    throw new Error("El archivo del deck de gramática no tiene un formato válido.");
  }

  const ruleIds = new Set();
  for (const [indice, tarjeta] of deck.cards.entries()) {
    if (
      !tarjeta
      || typeof tarjeta.rule_id !== "string"
      || !tarjeta.rule_id.trim()
      || ruleIds.has(tarjeta.rule_id)
      || typeof tarjeta.template !== "string"
      || typeof tarjeta.answer_template !== "string"
      || !tarjeta.answer_template.trim()
      || !tarjeta.source_pools
      || typeof tarjeta.source_pools !== "object"
    ) {
      throw new Error(`La tarjeta de gramática ${indice + 1} no contiene una regla, plantilla y respuesta válidas.`);
    }
    ruleIds.add(tarjeta.rule_id);

    for (const nombrePool of Object.values(tarjeta.source_pools)) {
      if (!Array.isArray(deck.pools[nombrePool]) || !deck.pools[nombrePool].length) {
        throw new Error(`La tarjeta "${tarjeta.rule_id}" referencia un pool vacío o inexistente.`);
      }
    }

    validarReferenciasPlantilla(tarjeta.template, tarjeta, deck.pools, indice, "template");
    validarReferenciasPlantilla(tarjeta.answer_template, tarjeta, deck.pools, indice, "answer_template");
    const huecos = contarHuecos(tarjeta.template);
    const cantidadSegmentos = segmentosRespuesta(tarjeta.answer_template).length;
    if (huecos > 0 && huecos !== 1 && huecos !== cantidadSegmentos) {
      throw new Error(`La tarjeta "${tarjeta.rule_id}" debe tener un hueco por cada segmento de respuesta.`);
    }
    if (tarjeta.accepted_alternatives !== undefined) {
      if (!Array.isArray(tarjeta.accepted_alternatives)) {
        throw new Error(`Las alternativas de "${tarjeta.rule_id}" deben ser una lista.`);
      }
      for (const alternativa of tarjeta.accepted_alternatives) {
        if (typeof alternativa !== "string" || !alternativa.trim()
          || segmentosRespuesta(alternativa).length !== cantidadSegmentos) {
          throw new Error(`La tarjeta "${tarjeta.rule_id}" tiene una alternativa de respuesta inválida.`);
        }
        validarReferenciasPlantilla(alternativa, tarjeta, deck.pools, indice, "accepted_alternatives");
      }
    }
  }
  return deck;
}

/**
 * Genera una instancia temporal de una regla usando una selección aleatoria de cada pool.
 * @param {Object} tarjeta Regla que se presentará.
 * @param {Object} deck Deck con los pools compartidos.
 * @param {() => number} azar Fuente aleatoria que devuelve un valor en [0, 1).
 * @returns {Object} Tarjeta con una única instancia efímera.
 */
export function crearInstanciaDeck(tarjeta, deck, azar) {
  const variables = {};
  for (const [variable, nombrePool] of Object.entries(tarjeta.source_pools)) {
    const pool = deck.pools[nombrePool];
    const valorAzar = azar();
    if (!Number.isFinite(valorAzar) || valorAzar < 0 || valorAzar >= 1) {
      throw new Error("La fuente aleatoria del deck debe devolver un valor entre 0 y 1.");
    }
    variables[variable] = pool[Math.floor(valorAzar * pool.length)];
  }

  const respuesta = expandirPlantilla(tarjeta.answer_template, variables);
  const alternativas = (tarjeta.accepted_alternatives || [])
    .map((alternativa) => expandirPlantilla(alternativa, variables));
  return {
    ...tarjeta,
    deckId: deck.deck_id,
    deckName: deck.title,
    last_instance: {
      prompt: expandirPlantilla(tarjeta.template, variables),
      answer_template: respuesta,
      accepted_alternatives: alternativas
    }
  };
}

/**
 * Normaliza una respuesta de texto para comparar los segmentos de una tarjeta.
 * @param {*} valor Respuesta introducida.
 * @returns {string} Respuesta normalizada.
 */
export function normalizarRespuestaDeck(valor) {
  return String(valor ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Comprueba una respuesta segmentada contra la plantilla y sus alternativas.
 * @param {string[]} respuestas Segmentos escritos por el alumno.
 * @param {Object} instancia Instancia efímera de la tarjeta.
 * @returns {boolean} Si coincide con alguna respuesta válida.
 */
export function coincideRespuestaDeck(respuestas, instancia) {
  const introducidas = respuestas.map(normalizarRespuestaDeck);
  const candidatas = [
    instancia.answer_template,
    ...(instancia.accepted_alternatives || [])
  ];
  return candidatas.some((candidata) => {
    const segmentos = segmentosRespuesta(candidata).map(normalizarRespuestaDeck);
    return segmentos.length === introducidas.length
      && segmentos.every((segmento, indice) => segmento === introducidas[indice]);
  });
}

function palabrasDeFrase(texto) {
  return normalizarRespuestaDeck(texto)
    .replace(/[’]/g, "'")
    .match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) || [];
}

function distanciaEdicionUno(a, b) {
  const izquierda = [...a];
  const derecha = [...b];
  if (Math.abs(izquierda.length - derecha.length) > 1) return false;

  const matriz = Array.from({ length: izquierda.length + 1 }, () => (
    Array(derecha.length + 1).fill(0)
  ));
  for (let i = 0; i <= izquierda.length; i += 1) matriz[i][0] = i;
  for (let j = 0; j <= derecha.length; j += 1) matriz[0][j] = j;
  for (let i = 1; i <= izquierda.length; i += 1) {
    for (let j = 1; j <= derecha.length; j += 1) {
      const coste = izquierda[i - 1] === derecha[j - 1] ? 0 : 1;
      matriz[i][j] = Math.min(
        matriz[i - 1][j] + 1,
        matriz[i][j - 1] + 1,
        matriz[i - 1][j - 1] + coste
      );
      if (
        i > 1 && j > 1
        && izquierda[i - 1] === derecha[j - 2]
        && izquierda[i - 2] === derecha[j - 1]
      ) {
        matriz[i][j] = Math.min(matriz[i][j], matriz[i - 2][j - 2] + 1);
      }
    }
  }
  return matriz[izquierda.length][derecha.length] <= 1;
}

function diferenciasPalabras(escrita, esperada, numeroSegmento) {
  const palabrasEscritas = palabrasDeFrase(escrita);
  const palabrasEsperadas = palabrasDeFrase(esperada);
  const filas = palabrasEscritas.length + 1;
  const columnas = palabrasEsperadas.length + 1;
  const matriz = Array.from({ length: filas }, () => Array(columnas).fill(0));
  for (let i = 0; i < filas; i += 1) matriz[i][0] = i;
  for (let j = 0; j < columnas; j += 1) matriz[0][j] = j;
  for (let i = 1; i < filas; i += 1) {
    for (let j = 1; j < columnas; j += 1) {
      const coste = palabrasEscritas[i - 1] === palabrasEsperadas[j - 1] ? 0 : 1;
      matriz[i][j] = Math.min(
        matriz[i - 1][j] + 1,
        matriz[i][j - 1] + 1,
        matriz[i - 1][j - 1] + coste
      );
    }
  }

  const diferencias = [];
  let i = palabrasEscritas.length;
  let j = palabrasEsperadas.length;
  while (i > 0 || j > 0) {
    if (
      i > 0 && j > 0
      && palabrasEscritas[i - 1] === palabrasEsperadas[j - 1]
      && matriz[i][j] === matriz[i - 1][j - 1]
    ) {
      i -= 1;
      j -= 1;
    } else if (i > 0 && matriz[i][j] === matriz[i - 1][j] + 1) {
      diferencias.push({
        segmento: numeroSegmento,
        palabra: j + 1,
        escrita: palabrasEscritas[i - 1],
        esperada: null,
        tipo: "sobrante"
      });
      i -= 1;
    } else if (j > 0 && matriz[i][j] === matriz[i][j - 1] + 1) {
      diferencias.push({
        segmento: numeroSegmento,
        palabra: j,
        escrita: null,
        esperada: palabrasEsperadas[j - 1],
        tipo: "ausente"
      });
      j -= 1;
    } else {
      diferencias.push({
        segmento: numeroSegmento,
        palabra: j,
        escrita: palabrasEscritas[i - 1],
        esperada: palabrasEsperadas[j - 1],
        tipo: "errata"
      });
      i -= 1;
      j -= 1;
    }
  }
  return diferencias.reverse();
}

/**
 * Evalúa una frase traducida por palabras y tolera una única errata de un carácter.
 * @param {string[]} respuestas Frases escritas por el alumno.
 * @param {Object} instancia Instancia efímera de la tarjeta.
 * @returns {{correcta: boolean, tipo: string, diferencias: Object[]}} Resultado detallado.
 */
export function evaluarTraduccionDeck(respuestas, instancia) {
  const candidatas = [instancia.answer_template, ...(instancia.accepted_alternatives || [])]
    .map(segmentosRespuesta);
  const resultados = candidatas.map((segmentos) => {
    const diferencias = [];
    if (segmentos.length !== respuestas.length) {
      return {
        correcta: false,
        tipo: "incorrecta",
        diferencias: [{
          segmento: Math.min(respuestas.length, segmentos.length) + 1,
          palabra: 1,
          escrita: null,
          esperada: segmentos[respuestas.length] || null,
          tipo: "segmento"
        }]
      };
    }
    respuestas.forEach((respuesta, indice) => {
      diferencias.push(...diferenciasPalabras(respuesta, segmentos[indice], indice + 1));
    });
    return { correcta: diferencias.length === 0, tipo: "incorrecta", diferencias };
  });
  const exacta = resultados.find((resultado) => resultado.correcta);
  if (exacta) return { ...exacta, tipo: "exacta" };

  const masCercana = resultados.reduce((mejor, resultado) => (
    resultado.diferencias.length < mejor.diferencias.length ? resultado : mejor
  ));
  const esErrataUnica = masCercana.diferencias.length === 1
    && masCercana.diferencias[0].tipo === "errata"
    && Math.min(
      masCercana.diferencias[0].escrita.length,
      masCercana.diferencias[0].esperada.length
    ) >= 4
    && distanciaEdicionUno(
      masCercana.diferencias[0].escrita,
      masCercana.diferencias[0].esperada
    );
  return {
    correcta: esErrataUnica,
    tipo: esErrataUnica ? "errata" : "incorrecta",
    diferencias: masCercana.diferencias
  };
}

export { contarHuecos, segmentosRespuesta };
