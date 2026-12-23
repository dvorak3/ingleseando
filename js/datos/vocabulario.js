function normalizarRespuestaVocabulario(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function respuestasDesdeDefinicion(definicion) {
  return String(definicion ?? "")
    .split(/\r?\n/)
    .flatMap((sentido) => sentido
      .replace(/^\s*\d+\.\s*/, "")
      .replace(/^\([^)]*\)\s*/, "")
      .replace(/\([^)]*\)/g, "")
      .split(/[,;/]/))
    .map((respuesta) => respuesta.trim().replace(/[.!?]+$/, "").trim())
    .filter(Boolean);
}

function coincideRespuestaVocabulario(respuesta, definicion) {
  const respuestaNormalizada = normalizarRespuestaVocabulario(respuesta);
  return Boolean(respuestaNormalizada) && respuestasDesdeDefinicion(definicion)
    .some((respuestaValida) => respuestaNormalizada === normalizarRespuestaVocabulario(respuestaValida));
}

export {
  normalizarRespuestaVocabulario,
  respuestasDesdeDefinicion,
  coincideRespuestaVocabulario
};
