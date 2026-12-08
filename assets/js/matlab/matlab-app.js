/* ============================================================
   Orquestador del entorno MATLAB didáctico
   Conecta: ribbon, editor, consola, workspace y robot virtual
   ============================================================ */

import { Interprete } from "./matlab-interprete.js";

import { RobotVirtual } from "./matlab-robot-api.js";

import {
  esperarSesion,
  listarArchivos,
  crearArchivo,
  guardarArchivo,
  abrirArchivo,
  nombreArchivoActual,
  importarArchivo,
  eliminarArchivo,
} from "./matlab-archivos.js";

import {
  leerRutaMatlab,
  guardarRutaMatlab,
  registrarInsigniaMatlab,
} from "../logros.js";

import { angulosACartesiano } from "../kinematics.js";

/* ============================================================
   REFERENCIAS DOM
   ============================================================ */

const editor = document.getElementById("matlabEditor");

const consola = document.getElementById("matlabConsole");

const workspaceTabla = document.getElementById("workspaceTable");

const btnEjecutar = document.getElementById("btnEjecutar");

const btnDetener = document.getElementById("btnDetener");

const lineasEl = document.getElementById("editorLineas");

const pasoActualEl = document.getElementById("pasoActual");

/** Actualiza el gutter de números de línea del editor. */
function actualizarLineas() {
  if (!editor || !lineasEl) return;
  const n = editor.value.split("\n").length;
  let texto = "";
  for (let i = 1; i <= n; i++) texto += i + "\n";
  lineasEl.textContent = texto;
  lineasEl.scrollTop = editor.scrollTop;
}

/** Carga código en el editor (y refresca el gutter). */
function establecerCodigo(codigo) {
  if (!editor) return;
  editor.value = codigo;
  actualizarLineas();
}

if (editor) {
  editor.addEventListener("input", actualizarLineas);
  editor.addEventListener("scroll", () => {
    if (lineasEl) lineasEl.scrollTop = editor.scrollTop;
  });
}

/* ============================================================
   ESTADO
   ============================================================ */

const robot = new RobotVirtual();

// Puente hacia el visor 3D embebido (iframe):
// cada pose calculada por el RobotVirtual se reenvía al iframe
// y se muestra en coordenadas Dobot junto al visor, para que
// el estudiante relacione comando ↔ pose al instante.
robot.onPose = (pose) => {

  const frame = document.getElementById("robot3DFrame");

  if (frame && frame.contentWindow) {

    frame.contentWindow.postMessage(
      { tipo: "robotPose", pose },
      // Con file:// el origen es opaco ("null") y postMessage lo rechaza
      window.location.origin === "null" ? "*" : window.location.origin
    );

  }

  const poseEl = document.getElementById("poseMatlab");
  if (poseEl) {
    const p = angulosACartesiano(pose);
    poseEl.textContent = `X: ${Math.round(p.x)} · Y: ${Math.round(p.y)} · Z: ${Math.round(p.z)} mm`;
  }

};

// Mostrar la pose HOME desde que abre el laboratorio
robot.onPose(robot.pos);

let interprete = null;

let modoPaso = false;

let resolvePaso = null;

/* Ruta de prácticas guiadas: la 1 siempre abierta; cada una
   desbloquea la siguiente al ejecutarse sin errores. El
   docente puede desbloquear todo desde su panel. */
let miUid = null;

let practicaActual = null;

let rutaCompletadas = new Set(); // la práctica 1 siempre está abierta, pero se "completa" al ejecutarla

/* ============================================================
   CONSOLA DIDÁCTICA
   ============================================================ */

function log(mensaje) {
  if (!consola) return;

  const linea = document.createElement("div");

  linea.className = "console-line";

  linea.textContent = mensaje;

  consola.appendChild(linea);

  consola.scrollTop = consola.scrollHeight;
}

function limpiarConsola() {
  if (consola) consola.innerHTML = "";
  if (pasoActualEl) pasoActualEl.textContent = "";

  log(">> Entorno listo. Escribe tu script y presiona ▶ Ejecutar.");
}

/* ============================================================
   WORKSPACE (tabla de variables)
   ============================================================ */

function actualizarWorkspace(snapshot) {
  if (!workspaceTabla) return;

  workspaceTabla.innerHTML = "";

  if (!snapshot || snapshot.length === 0) {
    const fila = document.createElement("tr");

    fila.innerHTML = `<td colspan="2" style="color:#999">— sin variables —</td>`;

    workspaceTabla.appendChild(fila);

    return;
  }

  snapshot.forEach(({ nombre, valor }) => {
    const fila = document.createElement("tr");

    const td1 = document.createElement("td");

    const td2 = document.createElement("td");

    td1.textContent = nombre;

    td2.textContent =
      typeof valor === "object" ? JSON.stringify(valor) : String(valor);

    fila.appendChild(td1);

    fila.appendChild(td2);

    workspaceTabla.appendChild(fila);
  });
}

/* ============================================================
   PASO A PASO (modo didáctico)
   ============================================================ */

function esperarPaso(n, nodo) {
  const linea = nodo && nodo.linea ? ` · línea ${nodo.linea}` : "";
  log(`⏸ Paso ${n}${linea}: ${nodo.tipo}`);
  if (pasoActualEl) pasoActualEl.textContent = `⏸ Paso ${n}${linea}`;

  return new Promise((resolve) => {
    resolvePaso = resolve;
  });
}

function avanzarPaso() {
  if (resolvePaso) {
    const r = resolvePaso;

    resolvePaso = null;

    r();
  }
}

/* ============================================================
   EJECUCIÓN
   ============================================================ */

let ejecutando = false;

async function ejecutar() {
  if (!editor || ejecutando) return;
  ejecutando = true;
  if (btnEjecutar) btnEjecutar.disabled = true;

  const codigo = editor.value;

  if (!codigo.trim()) {
    log("⚠ No hay código para ejecutar.");
    ejecutando = false;
    if (btnEjecutar) btnEjecutar.disabled = false;
    return;
  }

  robot.ultimoError = null;
  let huboError = false;

  // Cancelar intérprete anterior si existía
  if (interprete) interprete.detener();

  interprete = new Interprete({
    log,

    robot,

    esperarPaso: modoPaso ? esperarPaso : null,
  });

  log("▶ Ejecutando script...");

  try {
    const snapshot = await interprete.ejecutar(codigo);

    actualizarWorkspace(snapshot);

    log(
      modoPaso ? "⏹ Script completado (paso a paso)." : "✅ Script finalizado.",
    );
  } catch (error) {
    huboError = true;
    log("❌ Error: " + error.message);

    console.error(error);
  } finally {
    ejecutando = false;
    if (btnEjecutar) btnEjecutar.disabled = false;
    if (pasoActualEl && !modoPaso) pasoActualEl.textContent = "";

    // Ruta MATLAB: sin errores ni PTP rechazados → práctica validada
    if (!huboError && !robot.ultimoError && practicaActual !== null) {
      completarPractica(practicaActual).catch((e) =>
        console.warn("Ruta MATLAB:", e.message),
      );
    }
  }
}

/* ============================================================
   LISTA DE ARCHIVOS DEL ESTUDIANTE (panel izquierdo)
   ============================================================ */

function actualizarTituloEditor(nombre) {

  const titulo = document.querySelector(".editor-title");

  if (titulo) titulo.textContent = nombre;

}

async function refrescarListaArchivos() {

  const lista = document.getElementById("matlabFileList");

  if (!lista) return;

  const archivos = await listarArchivos();

  lista.innerHTML = "";

  if (archivos.length === 0) {

    const li = document.createElement("li");

    li.textContent = "— sin archivos —";

    li.style.color = "#999";

    lista.appendChild(li);

    return;

  }

  archivos.forEach((archivo) => {

    const li = document.createElement("li");

    li.textContent = "📄 " + archivo.nombre;

    li.style.cursor = "pointer";

    // Abrir al hacer clic
    li.addEventListener("click", () => {

      const abierto = abrirArchivo(archivo.id);

      if (abierto && editor) {

        establecerCodigo(abierto.contenido);

        actualizarTituloEditor(abierto.nombre);

        log(`📂 Abierto: ${abierto.nombre}`);

      }

    });

    // Botón eliminar (click derecho o doble clic en la ✕)
    li.addEventListener("contextmenu", async (e) => {

      e.preventDefault();

      if (!confirm(`¿Eliminar ${archivo.nombre}?`)) return;

      const ok = await eliminarArchivo(archivo.id);

      log(ok ? `🗑 Eliminado: ${archivo.nombre}` : "⚠ No se pudo eliminar.");

      await refrescarListaArchivos();

    });

    lista.appendChild(li);

  });

}

/* ============================================================
   RIBBON
   ============================================================ */

function conectarRibbon() {
  if (btnEjecutar)
    btnEjecutar.addEventListener("click", () => {
      modoPaso = false;

      ejecutar();
    });

  if (btnDetener)
    btnDetener.addEventListener("click", () => {
      if (interprete) interprete.detener();

      avanzarPaso(); // liberar promesa pendiente

      log("■ Ejecución detenida por el usuario.");
    });

  const btnPaso = document.getElementById("btnPasoAPaso");

  if (btnPaso)
    btnPaso.addEventListener("click", () => {
      modoPaso = true;

      ejecutar();
    });

  const btnSiguiente = document.getElementById("btnSiguientePaso");

  if (btnSiguiente) btnSiguiente.addEventListener("click", avanzarPaso);

  const btnLimpiar = document.getElementById("btnLimpiarConsola");

  if (btnLimpiar) btnLimpiar.addEventListener("click", limpiarConsola);

  const btnEjemplo = document.getElementById("btnEjemplo");

  if (btnEjemplo)
    btnEjemplo.addEventListener("click", () => {
      establecerCodigo(CODIGO_EJEMPLO);
      practicaActual = 1; // el ejemplo es la práctica 2 (bucle for)
      const sel = document.getElementById("selEjercicio");
      if (sel && !sel.options[1].disabled) sel.value = "1";
    });

  /* --- ARCHIVOS: Nuevo / Guardar / Abrir / Subir --- */

  const btnNuevo = document.getElementById("btnNuevo");

  if (btnNuevo)
    btnNuevo.addEventListener("click", async () => {

      const nombre = prompt("Nombre del nuevo archivo:", "nuevo_script.m");

      if (!nombre) return;

      const creado = await crearArchivo(nombre, "% Nuevo script\n\n");

      if (creado) {

        establecerCodigo(creado.contenido);

        actualizarTituloEditor(creado.nombre);

        await refrescarListaArchivos();

        log(`📄 Archivo creado: ${creado.nombre}`);

      } else {

        log("⚠ No se pudo crear el archivo (¿sesión expirada?).");

      }

    });

  const btnGuardar = document.getElementById("btnGuardar");

  if (btnGuardar)
    btnGuardar.addEventListener("click", async () => {

      if (!editor) return;

      const ok = await guardarArchivo(editor.value);

      log(ok ? "💾 Script guardado en tu cuenta." : "⚠ Error al guardar.");

    });

  const btnAbrir = document.getElementById("btnAbrir");

  if (btnAbrir)
    btnAbrir.addEventListener("click", async () => {

      await refrescarListaArchivos();

      log("📂 Revisa tu lista de archivos en el panel izquierdo.");

    });

  const btnSubir = document.getElementById("btnSubirArchivo");

  const inputArchivo = document.getElementById("matlabFileInput");

  if (btnSubir && inputArchivo) {

    btnSubir.addEventListener("click", () => inputArchivo.click());

    inputArchivo.addEventListener("change", async () => {

      const file = inputArchivo.files[0];

      if (!file) return;

      try {

        const importado = await importarArchivo(file);

        if (importado) {

          establecerCodigo(importado.contenido);

          actualizarTituloEditor(importado.nombre);

          await refrescarListaArchivos();

          log(`📥 Archivo importado: ${importado.nombre}`);

        }

      } catch (error) {

        log("⚠ " + error.message);

      }

      inputArchivo.value = ""; // permitir volver a subir el mismo archivo

    });

  }

  // Toggle visor 3D: amplia el editor cuando está oculto
  const btnToggle = document.getElementById("btnToggleViewer");

  const workspaceEl = document.querySelector(".matlab-workspace");

  if (btnToggle && workspaceEl) {

    btnToggle.addEventListener("click", () => {

      workspaceEl.classList.toggle("viewer-oculto");

      btnToggle.textContent = workspaceEl.classList.contains("viewer-oculto")
        ? "▶ Abrir visor"
        : "◀ ▶";

    });

  }
}

/* ============================================================
   SCRIPT DE EJEMPLO DIDÁCTICO
   ============================================================ */

const CODIGO_EJEMPLO = `% Ejemplo: rectángulo frente al robot (espacio alcanzable del Lite)
% Autor: tu nombre aqui

magician.init()
magician.home()

for i = 1:2
    magician.ptp(250, -80, 80, 0)
    magician.ptp(250, 80, 80, 0)
    magician.ptp(150, 80, 80, 0)
    magician.ptp(150, -80, 80, 0)
end

magician.gripper(80)
disp("Rectángulo completado!")
magician.home()`;

/* ============================================================
   PRÁCTICAS GUIADAS (ruta didáctica MATLAB → robot)
   ============================================================ */

const EJERCICIOS = [
  {
    objetivo: "Objetivo: iniciar, ir a una pose y volver a casa.",
    codigo: `% Práctica 1 · Primeros movimientos
% 1) Inicializa el robot y llévalo a su posición de referencia.
% 2) Muévelo al frente y baja un poco.
% 3) Vuelve a casa. Observa la pose X,Y,Z del visor.

magician.init()
magician.home()
magician.ptp(200, 0, 150, 0)
magician.ptp(200, 0, 80, 0)
magician.home()`,
  },
  {
    objetivo: "Objetivo: variables, bucle for y la garra/ventosa.",
    codigo: `% Práctica 2 · Variables y bucle for
% Dibuja un rectángulo frente al robot reutilizando variables.

magician.init()
magician.home()

x1 = 150;
x2 = 250;
y = 80;
z = 80;

for i = 1:2
    magician.ptp(x2, -y, z, 0)
    magician.ptp(x2, y, z, 0)
    magician.ptp(x1, y, z, 0)
    magician.ptp(x1, -y, z, 0)
end

magician.gripper(80)
disp("Rectángulo completado")
magician.home()`,
  },
  {
    objetivo: "Objetivo: cálculo numérico, if/else y decisión por variable.",
    codigo: `% Práctica 3 · Cálculo numérico y condicionales
% MATLAB también calcula: crea variables, decide y luego mueve.

magician.init()
magician.home()

x = 120;
y = 60;
z = 90;

if x > 100
    disp("x es grande: me acerco")
else
    disp("x es pequeño: me alejo")
end

distancia = sqrt(x*x + y*y);
disp(distancia)

magician.ptp(x + 40, y, z, 0)
magician.home()`,
  },
];

/** Aplica candados del selector según la ruta completada. */
function aplicarBloqueoRuta() {
  const sel = document.getElementById("selEjercicio");
  const chip = document.getElementById("rutaProgreso");

  if (sel) {
    [...sel.options].forEach((opcion, i) => {
      const bloqueada = i > 0 && !rutaCompletadas.has(i - 1) && !rutaCompletadas.has(i);
      opcion.disabled = bloqueada;
      const base = opcion.textContent.replace(/ 🔒$/, "");
      opcion.textContent = bloqueada ? `${base} 🔒` : base;
    });
    if (sel.selectedOptions[0]?.disabled) sel.selectedIndex = 0;
  }

  if (chip) {
    const partes = [0, 1, 2].map((i) => {
      const simbolo = rutaCompletadas.has(i) ? "✓" : i > 0 && !rutaCompletadas.has(i - 1) ? "🔒" : "○";
      return `${i + 1}${simbolo}`;
    });
    chip.textContent = `Ruta MATLAB: ${partes.join(" · ")}`;
  }
}

/** Marca la práctica actual como completada y desbloquea la siguiente. */
async function completarPractica(n) {
  if (rutaCompletadas.has(n)) return;
  rutaCompletadas.add(n);

  await guardarRutaMatlab([...rutaCompletadas]);
  await registrarInsigniaMatlab(
    `matlab-practica-${n + 1}`,
    `Práctica MATLAB ${n + 1} completada`,
    EJERCICIOS[n]?.objetivo || "",
  );

  aplicarBloqueoRuta();
  log(
    n >= 2
      ? "🏆 ¡Ruta MATLAB completa! Las 3 prácticas fueron validadas por ejecución."
      : `🏆 Práctica ${n + 1} completada: la práctica ${n + 2} quedó desbloqueada.`,
  );
}

function conectarPracticasGuiadas() {
  const sel = document.getElementById("selEjercicio");
  const btnCargar = document.getElementById("btnCargarEjercicio");
  const objetivo = document.getElementById("ejercicioObjetivo");
  const btnAyuda = document.getElementById("btnAyudaComandos");
  const panelAyuda = document.getElementById("matlabAyuda");

  if (sel && objetivo) {
    sel.addEventListener("change", () => {
      objetivo.textContent = EJERCICIOS[Number(sel.value)]?.objetivo || "";
    });
  }

  if (btnCargar && sel) {
    btnCargar.addEventListener("click", () => {
      const ejercicio = EJERCICIOS[Number(sel.value)];
      if (!ejercicio) return;
      practicaActual = Number(sel.value);
      establecerCodigo(ejercicio.codigo);
      actualizarTituloEditor(`Practica_${Number(sel.value) + 1}.m`);
      log(`📚 Práctica cargada. Objetivo: ${ejercicio.objetivo} Pulsa ▶ Ejecutar.`);
    });
  }

  if (btnAyuda && panelAyuda) {
    btnAyuda.addEventListener("click", () => {
      const abierto = panelAyuda.hidden;
      panelAyuda.hidden = !abierto;
      btnAyuda.setAttribute("aria-expanded", String(abierto));
    });
  }

  // Insertar el comando elegido en el cursor del editor
  document.querySelectorAll(".cmd-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!editor) return;
      const snippet = chip.dataset.snippet || "";
      editor.focus();
      editor.setRangeText(snippet, editor.selectionStart, editor.selectionEnd, "end");
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });
}

/* ============================================================
   INICIO
   ============================================================ */

document.addEventListener("DOMContentLoaded", async () => {
  limpiarConsola();

  // El laboratorio abre con el ejemplo cargado: el estudiante
  // ve código real desde el primer segundo (y su gutter).
  establecerCodigo(CODIGO_EJEMPLO);

  conectarRibbon();
  conectarPracticasGuiadas();

  actualizarWorkspace([]);

  // Esperar sesión y cargar los archivos del estudiante
  const uid = await esperarSesion();
  miUid = uid;

  // Ruta MATLAB: recuperar prácticas completadas (local + nube)
  try {
    const completadas = await leerRutaMatlab();
    rutaCompletadas = new Set(completadas);
  } catch {
    /* sin conexión: se usa el avance local */
  }
  aplicarBloqueoRuta();

  if (uid) {

    await refrescarListaArchivos();

    log("📚 Tus archivos .m se cargaron desde tu cuenta.");

  } else {

    log("⚠ Sin sesión: los archivos no se guardarán.");

  }

  log("💡 Sugerencia: pulsa 'Ejemplo' para cargar un script de prueba.");

  // Marcar el botón de paso a paso si existe
  const btnPaso = document.getElementById("btnPasoAPaso");

  if (btnPaso) btnPaso.title = "Ejecuta una instrucción a la vez";

  const btnSig = document.getElementById("btnSiguientePaso");

  if (btnSig) btnSig.title = "Avanza a la siguiente instrucción";
});
