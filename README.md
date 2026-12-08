# Plataforma Didáctica Interactiva — Laboratorio de Robótica

Herramienta didáctica web para el **laboratorio de robótica**: digitaliza el
brazo **Dobot Magician Lite** en un entorno virtual para cubrir los
conocimientos básicos (fundamentos, cinemática, programación tipo MATLAB,
evaluaciones) **antes** de manipular el brazo físico. El robot real se usa
después con su propio software de Dobot; esta plataforma es el paso previo
seguro y progresivo para el estudiante.

**Despliegue principal: servidor local del laboratorio** (sin internet,
datos en la PC del aula). GitHub Pages queda como espejo demostrativo
opcional. HTML/CSS/JS puros, sin build. Forma parte del proyecto de tesis
de Pedagogía Técnica de la Mecatrónica (UCE) y se entrega al laboratorio
de robótica junto con el Dobot Magician Lite (ver
`GUIA-DOCENTE-LABORATORIO.md`).

## Recorrido didáctico

| Página | Contenido |
|---|---|
| `index.html` | Acceso / registro de cuenta |
| `dashboard.html` | Inicio; continúa donde quedaste |
| `modulos.html` | Módulos teóricos |
| `practicas.html` | Prácticas guiadas |
| `leccion-cinematica.html` | Cinemática directa/inversa |
| `matlab.html` | Laboratorio de programación (intérprete `.m` propio) |
| `visualizador.html` | Gemelo 3D del Dobot Magician Lite (Three.js): articulaciones J1–J4, poses, cubos, accesorios (marcador/ventosa/garra), tu STL |
| `evaluaciones.html`, `quiz1–3.html`, `evaluacion-final.html` | Evaluaciones con nota y registro |
| `progreso.html` / `docente.html` | Progreso del estudiante / panel del docente |
| `dobot-lab.html` | Laboratorio Python (puente hacia el flujo DobotLab) |
| `recursos.html` | Materiales de apoyo y manual |

El editor MATLAB de `matlab.html` integra el visor 3D embebido: cada comando
`magician.ptp(x,y,z,r)`, `magician.home()`, `magician.gripper(pct)` mueve el
robot virtual (puente por `postMessage`).

## Ejecutar en local

Los módulos ES exigen servir por HTTP (no abrir con `file://`).

**Opción laboratorio (recomendada, sin internet):**

```bash
node servidor-laboratorio.js
# Web: http://localhost:8080   ·   API: http://localhost:3000/api
```

**Opción solo-web (cualquier servidor estático):**

```bash
python -m http.server 8080
# o: npx serve .
```

## Modos de operación (dual)

`assets/js/firebase-config.js` detecta automáticamente el modo:

- **Nube** (GitHub Pages): Firebase Auth + Firestore (`robotica-lab-mecatronica`).
- **Laboratorio** (sin internet): si `http://localhost:3000/api/ping` responde,
  `assets/js/modo-local.js` sustituye Firebase por el backend propio
  (`servidor-laboratorio.js`, datos en `datos-laboratorio.json`, gitignorado).

La guardia de acceso de todas las páginas es
`assets/js/guardia-acceso.js` (espera al evento `almacenamientoListo`).

## Tests

```bash
npm test
# node tests/calcularnota.test.js   → nota de quizzes (0–100)
# node tests/test-interprete.mjs    → parser/intérprete MATLAB + robot virtual
```

## Estructura

```
*.html                  Páginas (estáticas, una por sección)
assets/css/             styles.css (general), viewer.css, matlab.css, dobot-lab.css
assets/js/
  viewer/               Visor 3D modular (main.js orquesta):
                        scene/camera/renderer/lights/controls,
                        dobot-magician.js (cinemática procedural +
                        herramientas marcador/ventosa/garra),
                        demo-cubos.js (rutina automática derecha→izquierda),
                        panel-articulaciones.js (sliders J1–J4 + puente MATLAB),
                        entorno-fisico.js, stl-estudiante.js, tools.js, ui.js
  matlab/               Intérprete didáctico: parser, interprete,
                        robot-api (RobotVirtual), archivos, app
  quiz-comun.js         Lógica compartida de quizzes (testeada)
  firebase-config.js    Selector de modo nube/laboratorio
  modo-local.js         Shim Firebase → API local
  guardia-acceso.js     Protección de rutas con sesión
assets/models/          Piezas STL del brazo (referencia de modelo)
assets/three/           three.module.min.js + three.core.min.js +
                        OrbitControls, TransformControls y STLLoader
                        (recortado a propósito: NO commitear
                        examples/ completo — ver .gitignore)
servidor-laboratorio.js Backend local del laboratorio (Node, cero dependencias)
tests/                  Pruebas básicas en Node
scripts/                Login/registro y toggle de la portada
```

## Despliegue

**Principal — laboratorio (sin internet):** doble clic en
`iniciar-laboratorio.bat` o `node servidor-laboratorio.js`. Sirve la
plataforma en `:8080` (también por la IP de la red del aula) y guarda los
datos en `datos-laboratorio.json`. Respaldo: `node respaldar-datos.js`.
Guía completa en `DESPLEGE-LABORATORIO.md`.

**Espejo demostrativo — GitHub Pages:** subir a la rama configurada en
*Settings → Pages* (este repo sirve la raíz). `.nojekyll` desactiva el
procesamiento Jekyll. El repo debe mantenerse ligero: Three.js va
recortado (ver arriba) y las librerías van vendorizadas en
`assets/vendor/` — la plataforma **no depende de ningún CDN** para
funcionar. Dirección visual gobernada por `DESIGN.md`.

## Notas de diseño

- Convención de coordenadas Dobot en la UI: **X frente, Y lateral, Z altura**
  (en Three.js la altura es Y y `three.z = −Dobot.Y`).
- La cinemática vive en **`assets/js/kinematics.js`** (única fuente):
  eslabones L1 = L2 = 150 mm, hombro a 107 mm, topes oficiales del Lite
  (J1 ±135°, J2 −5°…80°, J3 −10°…85°, J4 ±145°). J2 se mide desde la
  **vertical** y J3 desde la **horizontal** (convención DobotLab); el
  paralelogramo mantiene el cabezal nivelado y la herramienta vertical.
  `tests/cinematica.test.mjs` verifica FK/IK de ida y vuelta.
- Archivos en pausa (sin conectar al visor principal):
  `assets/js/viewer/calibracion.js` y `secuencias.js`.
