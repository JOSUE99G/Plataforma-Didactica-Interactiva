import { scene } from "./scene.js";
import { camera } from "./camera.js";
import { orbit } from "./controls.js";
import { transform } from "./transform.js";
import { encuadrarRobot } from "./tools.js";

// Helper seguro: los elementos de modo fueron retirados del panel,
// así que todos los accesos verifican existencia antes de usar.
function alHacerClic(id, manejador) {
  const el = document.getElementById(id);

  if (el) el.onclick = manejador;
}

//======================
// CAMARA
//======================

alHacerClic("cameraMode", () => {
  orbit.enabled = true;

  if (transform) {
    transform.detach();
    transform.visible = false;
  }
});

//======================
// MODELO
//======================

alHacerClic("modelMode", () => {
  // El robot ahora se busca por nombre (modo simple o multi)
  const robotActual =
    scene.getObjectByName("robotSimple") ||
    scene.getObjectByName("robotRig") ||
    scene.getObjectByName("rigMulti");

  if (!transform || !robotActual) return;

  orbit.enabled = false;
  transform.attach(robotActual);
  transform.visible = true;
});

//======================
// HERRAMIENTAS
//======================

alHacerClic("moveTool", () => {
  if (transform) transform.setMode("translate");
});

alHacerClic("rotateTool", () => {
  if (transform) transform.setMode("rotate");
});

alHacerClic("scaleTool", () => {
  if (transform) transform.setMode("scale");
});

//======================
// VISTAS
//======================

// Las vistas usan el mismo encuadre que el inicial: distancia
// calculada para que el robot completo quepa en el lienzo
// (antes las posiciones fijas lo recortaban).
function vista(direccion) {
  const robot = scene.getObjectByName("dobotMagicianLite");
  if (robot) encuadrarRobot(robot, direccion);
}

document.getElementById("frontView").onclick = () => {
  vista({ x: 1, y: 0.08, z: 0 });
};

document.getElementById("sideView").onclick = () => {
  vista({ x: 0, y: 0.08, z: 1 });
};

document.getElementById("topView").onclick = () => {
  vista({ x: 0.02, y: 1, z: 0.02 });
};

document.getElementById("isoView").onclick = () => {
  vista({ x: 1, y: 0.58, z: 1 });
};

document.getElementById("resetView").onclick = () => {
  vista({ x: 1, y: 0.58, z: 1 });
};