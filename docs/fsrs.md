# Implementación de FSRS

Esta guía describe cómo Vadavia utiliza FSRS para programar las tarjetas del modo repaso. Los intervalos se guardan tal como los calcula FSRS, sin ajustarlos a una fecha de examen ni redistribuirlos según los días fáciles.

El diseño sigue las capas descritas en [`ARQUITECTURA.md`](../ARQUITECTURA.md): el dominio se calcula en `js/motor/`, el paquete externo se adapta en `js/infra/`, y los casos de uso los coordina `js/servicios/`.

## Módulos involucrados

| Módulo | Responsabilidad |
| --- | --- |
| [`js/datos/tarjeta.js`](../js/datos/tarjeta.js) | Normaliza las tarjetas guardadas, conserva campos FSRS y deduce el estado para datos de versiones anteriores. |
| [`js/datos/config-anki.js`](../js/datos/config-anki.js) | Normaliza la configuración Anki. La retención deseada base es `0.9` (90 %) y se valida en el rango `(0, 1]`. |
| [`js/motor/srs.js`](../js/motor/srs.js) | Calcula las transiciones de tarjetas y conserva los intervalos propuestos por FSRS. |
| [`js/infra/fsrs.js`](../js/infra/fsrs.js) | Adapta las tarjetas del dominio al formato de `ts-fsrs`, ejecuta el scheduler y convierte su resultado al modelo guardado por la aplicación. |
| [`js/servicios/revision.js`](../js/servicios/revision.js) | Coordina configuración, fecha del examen, mazo, previsualización, calificación y persistencia. |
| [`js/ui/test/repaso-vistas.js`](../js/ui/test/repaso-vistas.js) | Muestra los intervalos calculados para los botones Hard, Medium, Easy y Again. No implementa reglas de planificación. |

## Algoritmo y configuración del scheduler

La dependencia instalada es `ts-fsrs` 6.0.1. El adaptador selecciona explícitamente el modelo **FSRS-5** (`FSRS5Model`) y sus pesos predeterminados (`FSRS5_DEFAULT_WEIGHTS`); no selecciona el modelo FSRS-6 que también distribuye esa versión de la biblioteca.

El scheduler se compone, en este orden, de los middleware de:

1. retención deseada;
2. pasos de aprendizaje;
3. días programados;
4. fuzzing de la biblioteca;
5. intervalo máximo;
6. monotonía de intervalos;
7. estadísticas.

La configuración del scheduler fija:

| Parámetro | Valor | Efecto |
| --- | --- | --- |
| `enableShortTerm` | `true` | Habilita los pasos de aprendizaje de corto plazo. |
| `learningSteps` | `["1m", "10m"]` | Pasos configurados para tarjetas en aprendizaje. |
| `relearningSteps` | `["10m"]` | Paso configurado tras un olvido. |
| `graduatingInterval` | `1` | Umbral de graduación en días. |
| `enableFuzz` | `false` | Desactiva el fuzz aleatorio para conservar el intervalo exacto propuesto por FSRS. |
| `maximumInterval` | `36500` | Límite general de la biblioteca, independiente de la fecha de examen. |
| `fractionalDays` | `false` | Los intervalos se expresan en días enteros. |

Antes de cada llamada de revisión, `calcularSiguienteEstadoFsrs` configura la retención efectiva en los cuatro grados de FSRS. Si el contexto no proporciona una retención, se utiliza `0.9`.

Los vencimientos de pasos de aprendizaje y reaprendizaje se conservan como instantes ISO completos, no como fechas truncadas. Así se respetan los pasos de `1m` y `10m` tanto al construir la cola diaria como al filtrar un tema. Los vencimientos antiguos `AAAA-MM-DD` siguen interpretándose como disponibles durante ese día.

## Calificaciones y estados

Los botones del repaso se traducen a los grados de `ts-fsrs` así:

| Botón | Grado FSRS |
| --- | --- |
| Again | `Rating.Again` |
| Hard | `Rating.Hard` |
| Medium | `Rating.Good` |
| Easy | `Rating.Easy` |

El estado FSRS (`New`, `Learning`, `Review` o `Relearning`) y el estado de planificación `scheduleStatus` son campos distintos. `ts-fsrs` acepta para `scheduleStatus` los valores `new`, `learning` y `review`; por eso el adaptador representa `Relearning` como `learning` en ese campo, pero conserva `Relearning` como estado FSRS. Esta distinción evita enviar al scheduler un valor de estado de planificación que su esquema no admite.

Los campos de estabilidad, dificultad, lapses, repeticiones, pasos de aprendizaje, fechas y estado se convierten en [`tarjetaScheduler`](../js/infra/fsrs.js). Las tarjetas antiguas sin todos los campos se completan mediante [`tarjetaDesdeJSON`](../js/datos/tarjeta.js), que usa su historial y madurez para inferir valores compatibles.

## Retención configurada e intervalos FSRS

La retención deseada configurada por el usuario (por defecto `0.9`) se envía directamente al scheduler en cada calificación. No aumenta en función de la proximidad del examen. La fecha del examen no interviene en la programación de tarjetas.

Como `enableFuzz` está desactivado, `scheduled_days` conserva el intervalo exacto propuesto por FSRS. La aplicación no lo limita por la fecha del examen ni lo mueve a otro día. Para una revisión programada, `proximaRevision` se obtiene sumando ese intervalo a la fecha de revisión. Los pasos de aprendizaje y reaprendizaje de corto plazo siguen usando el instante `dueAt` exacto que devuelve FSRS.

## Disponibilidad en prácticas por tema

La práctica por tema incluye todas las tarjetas nuevas de esa categoría y las tarjetas ya vistas cuyo vencimiento haya llegado. Una tarjeta revisada con vencimiento futuro permanece fuera de la cola aunque tenga fallos anteriores; los fallos solo ordenan las tarjetas elegibles. Los pasos con vencimiento horario se habilitan al alcanzar su instante exacto.

En una práctica por tema, calificar `Again` guarda el nuevo vencimiento FSRS, pero no vuelve a insertar inmediatamente esa tarjeta en la sesión. Podrá aparecer de nuevo en una sesión posterior cuando venza. La cola diaria también compara los instantes horarios; las tarjetas guardadas con la fecha antigua mantienen su semántica diaria.

Las preferencias de días fáciles ya no alteran las fechas de revisión: el intervalo se mantiene como lo calcula FSRS.

## Flujo de una revisión

1. El servicio carga el progreso y la configuración Anki.
2. Para cada grado, pasa al scheduler la retención deseada configurada.
3. El motor normaliza la tarjeta y prepara `due`, `last_review`, días transcurridos y campos de memoria para el adaptador.
4. El adaptador convierte el grado, prepara la tarjeta de `ts-fsrs`, actualiza la retención deseada y ejecuta `scheduler.review`.
5. El motor conserva el intervalo y los valores de memoria que devuelve FSRS, sin aplicar ajustes de fecha.
6. La previsualización presenta el intervalo y su fecha; la calificación guarda el estado actualizado en el progreso local.

El servicio calcula la previsualización y la calificación a partir del mismo estado, día y configuración. Una revisión nueva puede cambiar el siguiente cálculo porque FSRS recibe entonces el estado de memoria actualizado.

## Pruebas relacionadas

- `tests/srs.test.js`: transiciones FSRS, retención configurada e intervalos y fechas naturales.
- `tests/progreso-puro.test.js`: cálculo puro de progreso y calificaciones.
- `e2e/05-modo-repaso-srs.spec.js`: integración del modo repaso, persistencia, botones y regresión del estado `Relearning`.

