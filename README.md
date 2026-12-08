# Radar Empleo Panamá

Herramienta personal (PWA) para encontrar vacantes en Penonomé, Coclé y el resto de Panamá, y reenviarlas por WhatsApp.
Un solo usuario, sin servidor: todos los datos viven en el teléfono.

**PanaMentorLabs · @Barrigon by Teacher White** — «Las oportunidades están ahí. Nosotros te ayudamos a encontrarlas».

## Qué hace (fase 1)

| Módulo | Función |
| --- | --- |
| Selector de provincia | Provincia y distrito activos en el encabezado; filtran Ronda, Vacantes, Empresas e Inicio. Se recuerdan al reabrir. |
| Inicio | «Oportunidades que no debes dejar pasar»: nuevas de 7 días, cierres en 5 días y aperturas anunciadas. |
| Ronda diaria | Arma un enlace de búsqueda por fuente según familia, palabra y lugar. Registra la revisión y los días sin resultados. |
| Captura | Formulario de vacante. Se abre también desde el menú **Compartir** de Android (Share Target). |
| Vacantes | Buscador con sinónimos por familia, filtros combinables, estados y modo resumen (máx. 8). |
| Empresas en el radar | Fichas con canales oficiales, aperturas anunciadas y vacantes vinculadas. |
| Compartir | Mensaje con formato de WhatsApp (individual o resumen), copiar o compartir, y registro de envíos. |
| Respaldo | Exportar e importar JSON; exportar vacantes en CSV; aviso si pasan 7 días sin respaldo. |
| Ajustes | Plantillas de mensaje, familias, fuentes y ubicaciones editables sin tocar el código. |

## Reglas

- Solo se comparten vacantes **VERIFICADAS** o **PUBLICADAS**.
- Sin «Cómo postular», la vacante se guarda como **PENDIENTE**.
- Con la fecha de cierre vencida, pasa sola a **VENCIDA**.
- A los 14 días sin verificar aparece «Posiblemente vencida».
- Aviso de posible duplicado (misma empresa, puesto y provincia) y de anuncio con más de 30 días.
- Las notas personales nunca entran en los mensajes.

## Fuentes y restricciones

La app **no consulta ningún portal de forma automática**: solo abre enlaces. Las plantillas están en `data/fuentes.json` y se editan en Ajustes.

| Fuente | Búsqueda | Estado |
| --- | --- | --- |
| LinkedIn Jobs | Palabra y lugar | Confirmada |
| Indeed Panamá | Palabra y lugar | Confirmada |
| Empleos Coclé | Lugar (Coclé, Penonomé, Aguadulce) | Con limitaciones |
| Computrabajo | Lugar (provincia o distrito) | Con limitaciones |
| Opción Empleo | Lugar | Con limitaciones |
| Mipleo | Provincia | Con limitaciones |
| Konzerta | Palabra | Con limitaciones |
| Empleos Panamá (MITRADEL) | Portada: la búsqueda del portal usa una dirección cifrada | Por validar |
| Encuentra24, Konzerta Selecta, Un Mejor Empleo, Estás Contratado, BuscoJobs, Acción Trabajo, MITRADEL | Portada | Por validar |

Facebook, Instagram, WhatsApp y publicaciones de reclutadores se registran a mano con Compartir.

## Estructura

```
index.html        app principal
captura.html      destino del Share Target (redirige a index.html)
manifest.json     PWA + share_target
sw.js             modo sin conexión
css/styles.css
js/               app, estado, db, util, inicio, ronda, vacantes, captura, empresas, compartir, respaldo, ajustes
data/             familias, ubicaciones, fuentes, empresas iniciales
assets/icons/
```

Vanilla HTML, CSS y JavaScript (módulos ES). Sin dependencias ni compilación. Despliegue: GitHub → Vercel (sitio estático).

## Pruebas

Probado en Chromium sin interfaz (ancho de teléfono): selector de provincia, enlaces de la Ronda, captura por parámetros del Share Target, reglas de estado, mensajes, envíos, resumen, empresas, respaldo JSON/CSV, importación y funcionamiento sin conexión.

**Sin probar todavía:** el menú Compartir de Android real. Solo funciona con la PWA instalada desde Chrome en el teléfono.
