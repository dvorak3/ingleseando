function normalizarRespuestaVocabulario(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function coincideRespuestaVocabulario(respuesta, traduccion) {
  const respuestaNormalizada = normalizarRespuestaVocabulario(respuesta);
  return Boolean(respuestaNormalizada)
    && respuestaNormalizada === normalizarRespuestaVocabulario(traduccion);
}

export { normalizarRespuestaVocabulario, coincideRespuestaVocabulario };
