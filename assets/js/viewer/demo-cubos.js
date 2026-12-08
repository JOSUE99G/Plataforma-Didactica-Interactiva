/* ============================================================
   DEMOSTRACIÓN AUTOMÁTICA — Ordenar cubos derecha → izquierda

   Práctica guiada paso a paso con la cinemática real:
   1. Los cubos arrancan organizados en una rejilla al frente,
      lado DERECHO del robot (Y Dobot negativa).
   2. Por cada cubo, la IK (kinematics.js) calcula J1–J4 para:
      hover → bajar → agarrar → subir → cruzar al lado
      IZQUIERDO (espejo en +Y) → bajar → soltar → subir.
   3. El agarre usa la herramienta seleccionada: ventosa
      (succión) o garra (tenazas). Si está el marcador, la
      rutina cambia a la ventosa, que es la didáctica para esto.

   Todo el movimiento es interpolado con los límites de
   velocidad del Lite (panel-articulaciones.moverPoseAnimada).
   ============================================================ */

import { cartesianoAAngulos } from "../kinematics.js";
import { aplicarAccesorio } from "./dobot-magician.js";
import { moverPoseAnimada } from "./panel-articulaciones.js";
import { scene } from "./scene.js";
import {
  obtenerCubos,
  organizarCubosDerecha,
  agarrar,
  soltar,
  tieneCubo,
  animarTenazas,
} from "./entorno-fisico.js";

const ALTURA_SEGURA = 140; // Z del punto J4 al trasladar (mm)
const ALTURA_AGARRE = 48; // Z del punto J4 al agarrar/soltar (mm)

let ejecutando = false;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function efector() {
  return scene.getObjectByName("pivotJ4");
}

/** Cambia la herramienta visible y sincroniza los botones del panel. */
function seleccionarHerramienta(tipo) {
  aplicarAccesorio(tipo);
  document.querySelectorAll(".acc-btn").forEach((btn) => {
    btn.classList.toggle("activo", btn.dataset.acc === tipo);
  });
  window.dispatchEvent(
    new CustomEvent("accesorioCambiado", { detail: { tipo } }),
  );
}

/** Mueve el robot a un punto cartesiano vía IK + animación. */
async function irA(x, y, z) {
  const solucion = cartesianoAAngulos(x, y, z, 0);
  if (!solucion.ok) {
    throw new Error(
      `Punto inalcanzable (${Math.round(x)}, ${Math.round(y)}, ${Math.round(z)}): ${solucion.error}`,
    );
  }
  await moverPoseAnimada(solucion.angulos);
}

/** Centro del cubo en coordenadas Dobot. */
function centroDobot(cubo) {
  return {
    x: cubo.position.x,
    y: -cubo.position.z, // three.z = −Dobot.Y
  };
}

export async function ejecutarDemoOrdenar(loguear) {
  if (ejecutando) return;
  const cubos = obtenerCubos();
  if (!cubos.length || !efector()) {
    loguear("⚠ Todavía no hay cubos ni robot en escena.");
    return;
  }

  ejecutando = true;
  const boton = document.getElementById("btnDemoCubos");
  if (boton) boton.disabled = true;

  try {
    // Herramienta didáctica: garra si está elegida; si no, ventosa.
    let modo =
      document.querySelector(".acc-btn.activo")?.dataset.acc ||
      window.accesorioActivo?.() ||
      "ventosa";
    if (modo === "marcador") {
      modo = "ventosa";
      seleccionarHerramienta(modo);
      loguear("🔧 Herramienta: ventosa (succión) para ordenar los cubos.");
    } else {
      loguear(
        modo === "garra"
          ? "🔧 Herramienta: garra (tenazas)."
          : "🔧 Herramienta: ventosa (succión).",
      );
    }

    // Si los cubos no están a la derecha, se rearma la práctica.
    const aLaDerecha = cubos.every((c) => centroDobot(c).y < -20);
    if (!aLaDerecha) {
      organizarCubosDerecha();
      loguear("🎲 Cubos organizados al frente-derecha. Empezamos…");
      await esperar(500);
    } else {
      loguear("🎲 Cubos listos a la derecha. Empezamos…");
    }

    const origenes = cubos.map((c) => centroDobot(c));

    for (let i = 0; i < cubos.length; i++) {
      const { x, y } = origenes[i];
      const destino = { x, y: -y }; // espejo al lado izquierdo

      loguear(
        `▶ Cubo ${i + 1}/${cubos.length}: derecha (${Math.round(x)}, ${Math.round(y)}) → izquierda (${Math.round(destino.x)}, ${Math.round(destino.y)})`,
      );

      if (tieneCubo()) soltar(efector());

      if (modo === "garra") {
        animarTenazas(1); // abrir antes de bajar
        await esperar(350);
      }

      await irA(x, y, ALTURA_SEGURA); // hover sobre el cubo
      await irA(x, y, ALTURA_AGARRE); // bajar a agarrar

      if (modo === "garra") {
        animarTenazas(0); // cerrar tenazas
        await esperar(400);
      }

      const agarro = agarrar(efector());
      if (!agarro) {
        loguear(`⚠ Cubo ${i + 1}: nada al alcance, se salta.`);
        await irA(x, y, ALTURA_SEGURA);
        continue;
      }
      loguear(
        modo === "garra"
          ? "✊ Garra cerrada: cubo agarrado."
          : "🧲 Succión activada: cubo sujeto.",
      );

      await irA(x, y, ALTURA_SEGURA); // subir con el cubo
      await irA(destino.x, destino.y, ALTURA_SEGURA); // cruzar a la izquierda
      await irA(destino.x, destino.y, ALTURA_AGARRE); // bajar a soltar

      if (modo === "garra") {
        soltar(efector());
        animarTenazas(1); // abrir para liberar
      } else {
        soltar(efector()); // apagar succión soltando
      }
      await esperar(350);

      await irA(destino.x, destino.y, ALTURA_SEGURA); // retirarse
      loguear(`✅ Cubo ${i + 1} colocado a la izquierda.`);
    }

    loguear("🏁 Rutina completa: los cubos pasaron de derecha a izquierda.");
  } catch (error) {
    loguear(`❌ Rutina detenida: ${error.message}`);
  } finally {
    ejecutando = false;
    if (boton) boton.disabled = false;
  }
}

/** Conecta el botón de la demostración con su registro en pantalla. */
export function iniciarDemoCubos() {
  const boton = document.getElementById("btnDemoCubos");
  const logEl = document.getElementById("demoLog");
  if (!boton) return;

  const loguear = (mensaje) => {
    if (logEl) logEl.textContent = "> " + mensaje;
    console.log("[Demo cubos] " + mensaje);
  };

  boton.addEventListener("click", () => ejecutarDemoOrdenar(loguear));
}
