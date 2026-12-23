# Formato de los decks

## Tests de opción múltiple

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
opción. El modo de repaso inteligente limita la cola al test seleccionado,
muestra la corrección al responder y pide calificarla para programar la
siguiente revisión.

## Mazo de vocabulario Oxford 3000

Oxford usa un formato de tarjetas independiente de los tests de opción múltiple.
El archivo de publicación es `data/oxford3000.json`; la UI lo carga con
`deck=oxford3000` en el mismo modo de repaso Anki. Cada tarjeta incluye `word`,
`translation`, `definition`, `partOfSpeech`, `irregularForms`, `sentence`,
`level` (`A1`, `A2`, `B1` o `B2`) y las rutas de audio opcionales en `audio`.

El botón Oxford 3000 del inicio abre `test.html?modo=repaso&deck=oxford3000`.
el usuario empieza en A1. A2, B1 y B2 se habilitan sucesivamente cuando al menos
el 90 % del nivel anterior está marcado como maduro en FSRS. La tarjeta muestra
la palabra inglesa con un control de audio; antes de corregir, el usuario debe
escribir un significado español extraído de `definition`, incluyendo sinónimos
enumerados en sus distintos sentidos. La comparación ignora mayúsculas, acentos
y puntuación; «Corregir» muestra feedback positivo/negativo, revela la
solución y presenta los botones Anki para calificar el recuerdo. La categoría
gramatical se presenta con su nombre en español, y el audio de la frase aparece
junto a la frase de ejemplo.

El APKG de origen es el mazo propio aportado para esta integración. El nivel CEFR
se asigna a partir del `cefrj-vocabulary-profile-1.5.csv` proporcionado, buscando
headword y categoría gramatical; para coincidencias ambiguas se usa el nivel más
temprano y las palabras sin coincidencia se asignan a B2. El perfil CEFR-J
Vocabulary Profile v1.5 está bajo CC BY-SA 4.0
([licencia](https://creativecommons.org/licenses/by-sa/4.0/)); los datos de
atribución y licencia también se incluyen en el JSON generado.
El importador ordena las tarjetas por nivel A1→A2→B1→B2 y conserva el orden
original dentro de cada nivel.

Para regenerar el JSON y copiar los audios desde los archivos fuente ubicados en
la raíz del proyecto:

```sh
python3 scripts/import_oxford3000.py
```

Los audios se escriben en `public/audio/oxford3000/` para que Vite los sirva
como recursos estáticos. El mazo JSON y esos archivos son los datos de ejecución;
el APKG y el CSV son solo entradas del importador.

## Mazo English Irregular Verbs

El botón «Verbos» abre `test.html?modo=repaso&deck=English_Irregular_verbs`.
Este deck Anki incluye 140 verbos, sus formas de pasado y participio, definiciones,
frases de ejemplo y audios. Antes de calificar, el usuario escribe la definición
en español; las tarjetas usan el mismo flujo de respuesta y FSRS que Oxford.

Para regenerar los datos y audios desde el APKG de la raíz:

```sh
python3 scripts/import_irregular_verbs.py
```

El importador escribe `data/irregular-verbs.json` y copia los audios a
`public/audio/irregular-verbs/`.

## Mazo Present Simple vs Continuous

El deck `deck_survival_motores.json` usa plantillas y pools de sujetos, verbos y
expresiones temporales. Cada regla (`rule_id`) tiene una tarjeta FSRS fija; al
mostrarla se eligen valores aleatorios y se conserva `last_instance` solo en
memoria mientras se responde. No se persiste la frase generada, por lo que las
revisiones evalúan la regla gramatical y no la memorización de una frase.

`template` y `answer_template` pueden incluir referencias como
`{{subject.en}}` y `{{verb.ing}}`. Los huecos `______` se corresponden con los
segmentos de respuesta separados por `/`; las alternativas se definen en
`accepted_alternatives`. La comparación ignora mayúsculas y espacios repetidos.
El build publica el archivo en la raíz del sitio como
`deck_survival_motores.json`.
