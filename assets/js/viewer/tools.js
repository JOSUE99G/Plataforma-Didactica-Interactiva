/* ============================================================
   Controles estilo editor de STL (slicer/impresión 3D)
   Requiere los IDs presentes en visualizador.html
   ============================================================ */

import * as THREE from "../../three/build/three.module.min.js";

import { scene } from "./scene.js";

import { camera } from "./camera.js";

import { orbit } from "./controls.js";

/**
 * Robot activo en escena. El procedural se llama
 * "dobotMagicianLite"; los nombres antiguos eran del rig STL.
 */
function obtenerRobotActual() {
  return (
    scene.getObjectByName("dobotMagicianLite") ||
    scene.getObjectByName("robotSimple") ||
    scene.getObjectByName("robotRig") ||
    scene.getObjectByName("rigMulti")
  );
}

/**
 * Encuadra la cámara al robot completo en cualquier tamaño de
 * lienzo (pantalla completa o iframe de MATLAB): usa la esfera
 * envolvente del modelo y el FOV menor (vertical/horizontal
 * según el aspecto), para que nunca se recorte la cabeza.
 * @param {THREE.Object3D} objeto
 * @param {THREE.Vector3} [direccion] dirección de vista (desde el centro)
 */
export function encuadrarRobot(objeto, direccion) {
  if (!objeto) return;

  const box = new THREE.Box3().setFromObject(objeto);
  if (box.isEmpty()) return;

  // Incluir también los cubos de la práctica en el encuadre,
  // para que la rejilla inicial no quede fuera de la vista.
  // Excepción: en el visor embebido de MATLAB el marco es bajo y
  // los cubos achican al robot; ahí se encuadra solo el robot.
  const esEmbebido = document.documentElement.classList.contains("embebido");
  if (!esEmbebido) {
    scene.traverse((obj) => {
      if (obj.isMesh && obj.name.startsWith("cubo_")) {
        box.union(new THREE.Box3().setFromObject(obj));
      }
    });
  }

  const esfera = box.getBoundingSphere(new THREE.Sphere());
  const centro = esfera.center;
  const radio = Math.max(esfera.radius, 1);

  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const fovUtil = Math.min(vFov, hFov);

  const distancia = (radio / Math.sin(fovUtil / 2)) * 1.04;
  const d = direccion || new THREE.Vector3(1, 0.58, 1);
  const dir = new THREE.Vector3(d.x, d.y, d.z).normalize();

  camera.position.copy(centro).addScaledVector(dir, distancia);
  orbit.target.copy(centro);
  orbit.update();
}

/* ============================================================
   GRID / EJES / SUELO ESTILO SLICER
   ============================================================ */

// Cuadrícula tipo "plataforma de impresión" (más sutil que la actual)
export function configurarEscena() {
  scene.background = new THREE.Color(0xeef1f6);
}

/* ============================================================
   ZOOM / ESCALA DEL MODELO (didáctico)
   ============================================================ */

let escalaActual = 1;

const escalaMin = 0.25;

const escalaMax = 3;

let escalaBase = null; // bounding box original del modelo sin escalar

/**
 * Aplica la escala del modelo a partir del slider (%) conservando
 * la posición sobre el suelo.
 * @param {number} porcentaje - 25 a 300 (%)
 */
export function aplicarEscala(porcentaje) {
  escalaActual = THREE.MathUtils.clamp(porcentaje / 100, escalaMin, escalaMax);

  const robot = obtenerRobotActual();

  if (robot) {
    robot.scale.setScalar(escalaActual);
  }
}

/**
 * Devuelve la escala actual en %.
 */
export function obtenerEscala() {
  return Math.round(escalaActual * 100);
}

/* ============================================================
   PANEL DE INFORMACIÓN DEL MODELO (dimensiones reales)
   ============================================================ */

/**
 * Calcula dimensiones del modelo SIN escalar y las muestra en el
 * panel de información del visor.
 * @param {THREE.Mesh} mesh
 */
export function actualizarInfoModelo(mesh) {
  if (!mesh) return;

  const box = new THREE.Box3().setFromObject(mesh);

  const size = box.getSize(new THREE.Vector3());

  // El STL suele venir en mm; mostramos en mm con 1 decimal
  const dims = [size.x, size.y, size.z].map((v) => v.toFixed(1));

  const el = document.getElementById("infoDimensiones");

  if (el) {
    el.textContent = `X: ${dims[0]} mm · Y: ${dims[1]} mm · Z: ${dims[2]} mm`;
  }

  // Guardamos escala base (1.0) y bbox para uso posterior
  escalaBase = 1;
}

/* ============================================================
   CHECKBOXES DE VISUALIZACIÓN (arregla los huérfanos)
   ============================================================ */

export function iniciarCheckboxes(plate, axes) {
  const gridCheck = document.getElementById("gridCheck");

  const axisCheck = document.getElementById("axisCheck");

  const shadowCheck = document.getElementById("shadowCheck");

  const wireframeCheck = document.getElementById("wireframeCheck");

  const transparentCheck = document.getElementById("transparentCheck");

  if (gridCheck && plate) {
    gridCheck.addEventListener("change", (e) => {
      plate.visible = e.target.checked;
    });
  }

  if (axisCheck && axes) {
    axisCheck.addEventListener("change", (e) => {
      axes.visible = e.target.checked;
    });
  }

  if (shadowCheck) {
    shadowCheck.addEventListener("change", (e) => {
      // Aplica a todos los meshes del robot (modo simple o multi)
      const blancos = [obtenerRobotActual()].filter(Boolean);

      blancos.forEach((raiz) => {
        raiz.traverse((obj) => {
          if (obj.isMesh) obj.castShadow = e.target.checked;
        });
      });
    });
  }

  if (wireframeCheck) {
    wireframeCheck.addEventListener("change", (e) => {
      // Aplica a todos los materiales del robot activo
      const blancos = [obtenerRobotActual()].filter(Boolean);

      blancos.forEach((raiz) => {
        raiz.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            obj.material.wireframe = e.target.checked;
          }
        });
      });
    });
  }

  if (transparentCheck) {
    transparentCheck.addEventListener("change", (e) => {
      const blancos = [obtenerRobotActual()].filter(Boolean);

      blancos.forEach((raiz) => {
        raiz.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            obj.material.transparent = e.target.checked;
            obj.material.opacity = e.target.checked ? 0.35 : 1;
            obj.material.needsUpdate = true;
          }
        });
      });
    });
  }
}

/* ============================================================
   SLIDER DE ESCALA UI
   ============================================================ */

export function iniciarSliderEscala() {
  const slider = document.getElementById("scaleSlider");

  const salida = document.getElementById("scaleValue");

  const btn100 = document.getElementById("scaleReset");

  if (!slider) return;

  slider.addEventListener("input", () => {
    const v = Number(slider.value);

    aplicarEscala(v);

    if (salida) salida.textContent = v + "%";
  });

  if (btn100) {
    btn100.addEventListener("click", () => {
      slider.value = 100;

      aplicarEscala(100);

      if (salida) salida.textContent = "100%";
    });
  }
}

/* ============================================================
   ZOOM DE CÁMARA (rueda ya funciona con OrbitControls)
   Botones +/- y reset de zoom
   ============================================================ */

export function iniciarZoomCamara() {
  const btnIn = document.getElementById("zoomIn");

  const btnOut = document.getElementById("zoomOut");

  const btnFit = document.getElementById("fitView");

  function dolly(signo) {
    // Zoom proporcional a la distancia actual (como el scroll de
    // cualquier editor 3D): multiplicar la distancia target↔cámara.
    // La ruenda de OrbitControls usa dollyIn/dollyOut sobre este mismo
    // factor, así los botones y el scroll quedan coherentes.
    const offset = camera.position.clone().sub(orbit.target);

    let nuevaDist = offset.length() * (signo > 0 ? 1.2 : 0.8);

    // Respetar los límites min/max del OrbitControls
    nuevaDist = THREE.MathUtils.clamp(
      nuevaDist,
      orbit.minDistance || 20,
      orbit.maxDistance || 3000,
    );

    offset.setLength(nuevaDist);

    camera.position.copy(orbit.target).add(offset);

    orbit.update();
  }

  if (btnIn) {
    btnIn.addEventListener("click", () => dolly(-1));
  }

  if (btnOut) {
    btnOut.addEventListener("click", () => dolly(1));
  }

  if (btnFit) {
    btnFit.addEventListener("click", () => {
      encuadrarRobot(obtenerRobotActual());
    });
  }
}
