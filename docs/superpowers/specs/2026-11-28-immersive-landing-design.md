# Landing inmersiva cyberpunk — diseño corto

## Intención
Convertir la landing en una entrada espectacular a un mundo cyberpunk en 3D, por diversión y para ver hasta dónde llega. No hay un objetivo comercial: se prioriza el impacto visual sobre el peso de la página.

## Objetivos
- Escena Three.js a pantalla completa detrás del contenido: ciudad neón procedural, lluvia, niebla, bloom y tráfico aéreo.
- Una mano holográfica 3D en alambre en el centro, construida con los 21 puntos y conexiones de MediaPipe (`src/lib/vision/handTopology.ts`). Va pasando en bucle por los gestos de la app: palma, pellizco, apuntar y "V".
- La cámara flota sola y responde al ratón, o a la inclinación del móvil si el navegador lo permite sin pedir permiso.
- El contenido sigue en HTML encima: título con revelado glitch y aberración cromática, rejilla de gestos, requisitos y CTA. Los paneles se inclinan en 3D con el cursor.
- Al pulsar **INITIALIZE**, la cámara se lanza hacia la mano y la ciudad (~1 s), un destello cian da paso al workspace y la landing se desmonta.

## No objetivos
- No cambia nada del workspace ni de la cámara, el rastreo, los gestos o el renderer del workspace.
- No se pide la cámara antes del clic; la landing sigue sin MediaPipe ni `<video>`.
- No hay sonido ni dependencias nuevas: Three.js y sus addons de postprocesado ya están instalados.

## Anti-objetivos (fracaso aunque "funcione")
- Que el CTA o los textos se lean mal sobre la escena.
- Que la escena vaya a tirones en un portátil normal.
- Que queden dos contextos WebGL vivos después de entrar.
- Que la animación retrase el arranque del workspace: el preload empieza al clic, como hoy.

## Restricciones
- La escena vive en su propio módulo, importado de forma diferida (`import()`) cuando la landing ya pintó. `App.tsx` no importa `three` directamente.
- El canvas se crea al montar en el cliente, no en el render inicial. El HTML del render del servidor sigue sin `<canvas>`.
- Al desmontar: `dispose()` idempotente de geometrías, materiales, texturas, composer y renderer, más `forceContextLoss()`, antes de que el workspace cree su renderer.
- Rendimiento:
  - DPR máximo 1.5.
  - La animación se pausa con la pestaña oculta.
  - Calidad adaptativa: si los FPS caen, menos lluvia y bloom más barato.
  - En móvil, menos edificios.
- Movimiento reducido: se dibuja un único fotograma quieto y la transición de entrada es instantánea.
- Sin WebGL2: se usa la landing actual (SVG y atmósfera CSS).
- Paleta de DESIGN.md: void, cian, azul eléctrico, magenta y chartreuse para el CTA.

## Enfoques considerados
- **A. Solo CSS 3D:** ligero e instantáneo, pero se nota que son planos girando y no un mundo. Descartado.
- **B. Escena Three.js en la landing:** **elegido.** Da un mundo de verdad, reutiliza Three.js y la topología de la mano que ya existen, y permite el vuelo de entrada.
- **C. Shader único a pantalla completa (raymarching):** muy vistoso, pero difícil de controlar, caro en GPU y complicado de integrar con la mano y la transición. Descartado.

## Lo que decidió el usuario
- Enfoque B.
- El coste y el peso no importan.
- El propósito es diversión y lucimiento.

## Decisiones mías (corregibles)
- Ambiente: "megaciudad de noche bajo lluvia", entre Blade Runner y Tron, con los colores del proyecto.
- La mano 3D sustituye al holograma SVG cuando hay WebGL. El SVG queda como respaldo.
- Se actualizan DESIGN.md (sección de landing y Do's/Don'ts) y los tests que prohibían canvas o bucles en la landing. Se conservan los tests de "no cargar el runtime antes del clic".
- Tests nuevos para la lógica pura: generación de la ciudad con semilla, interpolación de poses de la mano, amortiguado de la cámara e idempotencia del dispose.

## Para quien lo construya
Número exacto de edificios, densidad de lluvia, curvas de la cámara, duración fina de cada animación y cómo se reparte el CSS.
