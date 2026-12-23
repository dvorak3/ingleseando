# Formato de los decks de preguntas

## Formato que admite actualmente la aplicación

El cargador usa archivos JSON `data/test_NNN.json`. Cada archivo puede ser un
array de preguntas o un objeto que contenga una propiedad `preguntas` con ese
array. La aplicación admite actualmente preguntas con estas propiedades:

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `texto` | string | sí | Enunciado que se muestra. |
| `opciones` | array de string | sí | Respuestas de selección múltiple. |
| `correcta` | number | sí para practicar/corregir | Índice base cero de la opción correcta. |
| `categoria` | string | no | Categoría usada para agrupar la pregunta. |
| `imagen` | string | no | Ruta de una imagen asociada. |
| `explicacion` | string | no | Campo opcional admitido por el modelo de pregunta. |

Ejemplo mínimo:

```json
{
  "test_id": 91,
  "respuestas_verificadas": true,
  "preguntas": [
    {
      "texto": "She ___ to work every day.",
      "opciones": ["go", "goes", "is go"],
      "correcta": 1,
      "categoria": "Gramática"
    }
  ]
}
```

`correcta` empieza en `0`: en el ejemplo la respuesta válida es la segunda
opción. Para iniciar el deck de gramática incluido, la tarjeta del inicio abre
`test.html?id=91&modo=repaso`. El modo de repaso inteligente limita la cola a ese
deck, muestra la corrección al seleccionar una respuesta y pide calificarla para
programar la siguiente revisión.

Los decks 1–90 siguen siendo los tests publicados del proyecto anterior. El
deck 91 es el primer contenido de inglés y reutiliza su formato y el motor de
preguntas existente; todavía no hay un catálogo genérico de decks independientes
del sistema de tests.
