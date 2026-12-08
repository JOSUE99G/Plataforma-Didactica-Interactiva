/* ============================================================
   UI: sliders J1-J4 (instantáneos, sin esperar modelo externo)
   + Pose del efector por Cinemática Directa en tiempo real.
   ============================================================ */

import {
  aplicarAngulos as aplicarAngulosDobot,
  obtenerPose as obtenerPoseDobot,
} from "./dobot-magician.js";

import { mostrarInfoArticulacion } from "./stl-estudiante.js";

import {
  LIMITES,
  POSTURA_INICIAL,
  clampAngulos,
} from "../kinematics.js";

// Rangos y postura inicial: los del Magician Lite real
// (ver kinematics.js). J2: 0=vertical · J3: 0=horizontal.
const DEFINICION = [
  { id: "base", nombre: "J1 · Base", min: LIMITES.base[0], max: LIMITES.base[1], def: POSTURA_INICIAL.base, step: 1 },
  { id: "hombro", nombre: "J2 · Hombro", min: LIMITES.hombro[0], max: LIMITES.hombro[1], def: POSTURA_INICIAL.hombro, step: 1 },
  { id: "codo", nombre: "J3 · Codo", min: LIMITES.codo[0], max: LIMITES.codo[1], def: POSTURA_INICIAL.codo, step: 1 },
  { id: "muneca", nombre: "J4 · Efector", min: LIMITES.muneca[0], max: LIMITES.muneca[1], def: POSTURA_INICIAL.muneca, step: 1 },
];

// Velocidades máximas del Lite (ficha oficial): J1–J3 300°/s, J4 200°/s
const VELOCIDAD_MAX = { base: 300, hombro: 300, codo: 300, muneca: 200 };

const valoresActuales = {};

let animacionId = null;

let resolverAnimacion = null;

function cancelarAnimacion() {
  if (animacionId !== null) {
    cancelAnimationFrame(animacionId);
    animacionId = null;
  }
  if (resolverAnimacion) {
    const resolver = resolverAnimacion;
    resolverAnimacion = null;
    resolver(false);
  }
}

/** Refleja valoresActuales en los sliders y sus etiquetas. */
function sincronizarSliders() {
  document.querySelectorAll("#slidersArt input[data-art]").forEach((slider) => {
    const id = slider.dataset.art;
    if (valoresActuales[id] === undefined) return;
    slider.value = valoresActuales[id];
    const salida = slider.parentElement.querySelector(".art-value");
    if (salida) salida.textContent = `${Math.round(valoresActuales[id])}°`;
  });
}

/**
 * Mueve el robot hacia una pose objetivo respetando las
 * velocidades máximas del Lite (300°/s en J1–J3, 200°/s en J4),
 * con arranque/frenado suave. Si llega una orden nueva a mitad
 * de camino, se replanifica desde la posición visual actual.
 */
function animarHacia(objetivo) {
  cancelarAnimacion();

  const promesa = new Promise((resolve) => {
    resolverAnimacion = resolve;
  });

  const desde = { ...valoresActuales };
  const hasta = clampAngulos(objetivo);

  let duracion = 0;
  for (const id of Object.keys(VELOCIDAD_MAX)) {
    const delta = Math.abs((hasta[id] ?? 0) - (desde[id] ?? 0));
    duracion = Math.max(duracion, (delta / VELOCIDAD_MAX[id]) * 1000);
  }
  duracion = Math.min(2500, Math.max(450, duracion));

  const inicio = performance.now();
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const paso = (ahora) => {
    const t = Math.min(1, (ahora - inicio) / duracion);
    const k = easeInOut(t);
    for (const id of Object.keys(hasta)) {
      valoresActuales[id] = (desde[id] ?? hasta[id]) + (hasta[id] - (desde[id] ?? hasta[id])) * k;
    }
    aplicarAngulosDobot(valoresActuales);
    sincronizarSliders();
    actualizarPose();

    if (t < 1) {
      animacionId = requestAnimationFrame(paso);
    } else {
      animacionId = null;
      sincronizarSliders();
      if (resolverAnimacion) {
        const resolver = resolverAnimacion;
        resolverAnimacion = null;
        resolver(true);
      }
    }
  };

  animacionId = requestAnimationFrame(paso);
  return promesa;
}

/** Versión pública y esperable de animarHacia (rutina automática). */
export function moverPoseAnimada(objetivo) {
  return animarHacia(objetivo);
}

/**
 * Genera e inyecta los 4 sliders al instante.
 */
export function generarSlidersDesdeConfig() {
  const cont = document.getElementById("slidersArt");

  if (!cont) return;

  cont.innerHTML = "";

  DEFINICION.forEach((a) => {
    valoresActuales[a.id] = a.def;

    const fila = document.createElement("div");

    fila.className = "art-slider";

    fila.innerHTML = `
      <label title="Rango mecánico del Lite: ${a.min}° … ${a.max}°">${a.nombre}</label>
      <input type="range" min="${a.min}" max="${a.max}" value="${a.def}" step="${a.step}" data-art="${a.id}">
      <span class="art-value">${a.def}°</span>
      <small class="art-rango">${a.min}° … ${a.max}°</small>
    `;

    cont.appendChild(fila);
  });

  aplicarAngulosDobot(valoresActuales);

  actualizarPose();
}

/**
 * Listener delegado: mueve el robot y actualiza la pose (CD).
 */
export function iniciarSlidersArt() {
  const cont = document.getElementById("slidersArt");

  if (!cont) return;

  cont.addEventListener("input", (e) => {
    const slider = e.target.closest("input[data-art]");

    if (!slider) return;

    // Arrastrar un slider manda: se cancela cualquier animación
    cancelarAnimacion();

    const id = slider.dataset.art;

    const v = Number(slider.value);

    valoresActuales[id] = v;

    const salida = slider.parentElement.querySelector(".art-value");

    if (salida) salida.textContent = v + "°";

    aplicarAngulosDobot(valoresActuales);

    mostrarInfoArticulacion(id);

    actualizarPose();
  });
}

/**
 * Pose del efector final por Cinemática Directa (mundo).
 */
export function actualizarPose() {
  const el = document.getElementById("poseEfector");

  if (!el) return;

  const pose = obtenerPoseDobot();

  if (!pose) {
    el.textContent = "—";

    return;
  }

  el.textContent = `X: ${pose.x} · Y: ${pose.y} · Z: ${pose.z} mm`;
}

/**
 * Compatibilidad con eventos robotCargado.
 */
export function conectarRigAlModelo() {
  actualizarPose();
}

/**
 * PUENTE MATLAB → VISOR (modo embebido en matlab.html).
 * El laboratorio MATLAB envía por postMessage {tipo:"robotPose",
 * pose:{base,hombro,codo,muneca,garra}} (ángulos en grados);
 * aquí se aplican al robot procedural y se sincronizan los
 * sliders y la pose mostrada. Antes esta escucha vivía en
 * articulaciones.js, que ya no se importa en main.js: el puente
 * estaba roto y los scripts .m no movían el robot en pantalla.
 */
export function iniciarEscuchaMatlab() {
  window.addEventListener("message", (event) => {
    // Mismo origen (o "null" si se abre con file://)
    if (event.origin !== window.location.origin && window.location.origin !== "null") return;

    const data = event.data;

    if (!data || data.tipo !== "robotPose" || !data.pose) return;

    const pose = data.pose;

    // Objetivo limitado a los topes mecánicos del Lite, y
    // movimiento interpolado con las velocidades máximas reales
    // (nada de saltos instantáneos de una pose a otra).
    const objetivo = { ...valoresActuales };
    for (const id of Object.keys(objetivo)) {
      if (typeof pose[id] === "number") objetivo[id] = pose[id];
    }

    animarHacia(clampAngulos(objetivo));
  });
}
