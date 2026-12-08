/* ============================================================
   Panel Docente: lee la colección "clase" y muestra el
   progreso consolidado de todos los estudiantes.
   ============================================================ */

import {
  leerResumenesClase,
  desbloquearRutaMatlab,
  esperarSesion,
  esperarModo,
} from "./logros.js";

/* ============================================================
   UTILIDADES
   ============================================================ */

function seleccionar(id) {
  return document.getElementById(id);
}

function colorEstado(avance, promedio) {
  if (avance >= 100) return { texto: "🎓 Completado", color: "#43a047" };

  if (promedio >= 70 && avance >= 50)
    return { texto: "✅ En buen camino", color: "#43a047" };

  if (avance >= 25) return { texto: "📘 En progreso", color: "#f57c00" };

  return { texto: "⚠ En riesgo", color: "#d9534f" };
}

function formatearFecha(ts) {
  if (!ts) return "—";

  const d = ts.toDate ? ts.toDate() : new Date(ts);

  return d.toLocaleDateString("es", {
    day: "2-digit",

    month: "short",

    hour: "2-digit",

    minute: "2-digit",
  });
}

/* ============================================================
   RENDERIZADO
   ============================================================ */

function renderizarEstadisticas(estudiantes) {
  const total = estudiantes.length;

  if (total === 0) {
    seleccionar("statEstudiantes").textContent = "0";

    seleccionar("statPromedio").textContent = "—";

    seleccionar("statAprobados").textContent = "0";

    seleccionar("statRiesgo").textContent = "0";

    return;
  }

  const promedioClase = Math.round(
    estudiantes.reduce((s, e) => s + (e.promedio || 0), 0) / total,
  );

  const completados = estudiantes.filter((e) => (e.avance || 0) >= 100).length;

  const enRiesgo = estudiantes.filter((e) => (e.avance || 0) < 25).length;

  seleccionar("statEstudiantes").textContent = total;

  seleccionar("statPromedio").textContent = promedioClase + "%";

  seleccionar("statAprobados").textContent = completados;

  seleccionar("statRiesgo").textContent = enRiesgo;
}

function renderizarTabla(estudiantes) {
  const tbody = seleccionar("tablaEstudiantes");

  tbody.innerHTML = "";

  if (estudiantes.length === 0) {
    tbody.innerHTML = `
            <tr>
                <td colspan="8" style="color:#999">
                    Aún no hay estudiantes con progreso registrado.
                    Los datos aparecen cuando cada alumno visite "Mi progreso".
                </td>
            </tr>
        `;

    return;
  }

  estudiantes.forEach((est) => {
    const estado = colorEstado(est.avance || 0, est.promedio || 0);

    const fila = document.createElement("tr");

    fila.innerHTML = `
            <td><strong>${est.nombre || "Sin nombre"}</strong></td>

            <td>${est.correo || "—"}</td>

            <td>${est.promedio != null ? est.promedio + "%" : "—"}</td>

            <td>
                <div class="mini-barra">
                    <div class="mini-barra-fill" style="width:${est.avance || 0}%"></div>
                </div>
                ${est.avance || 0}%
            </td>

            <td>${est.aprobadas || 0} / ${est.total || 4}</td>

            <td style="color:${estado.color};font-weight:600">${estado.texto}</td>

            <td>
                <button type="button" class="btn-desbloqueo" data-uid="${est.uid || ""}">
                    Desbloquear ruta
                </button>
            </td>

            <td>${formatearFecha(est.actualizadoEn)}</td>
        `;

    tbody.appendChild(fila);
  });
}

/* ============================================================
   CURSO E INSCRIPCIONES (código + clave, admisión del docente)
   ============================================================ */

async function cargarCursosYSolicitudes() {
  await esperarModo();
  const uid = await esperarSesion();
  if (!uid || !window.db) return;

  let misCursos = [];
  try {
    const snap = await window.db.collection("cursos").get();
    misCursos = snap.docs
      .map((d) => ({ codigo: d.id, ...d.data() }))
      .filter((c) => c.docenteUid === uid);
  } catch (e) {
    console.warn("Cursos:", e.message);
  }

  const listaCursos = seleccionar("listaCursos");
  if (listaCursos) {
    listaCursos.innerHTML = misCursos.length
      ? misCursos
          .map(
            (c) =>
              `<li><strong>${c.codigo}</strong> · ${c.nombre || ""} <span class="curso-clave">clave activa</span></li>`,
          )
          .join("")
      : `<li style="color:#999">Aún no creaste un curso. Crea el primero arriba.</li>`;
  }

  const codigos = new Set(misCursos.map((c) => c.codigo));

  let pendientes = [];
  try {
    const snap = await window.db.collection("usuarios").get();
    pendientes = snap.docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .filter(
        (u) =>
          u.rol === "estudiante" &&
          u.estado === "pendiente" &&
          codigos.has(u.cursoId),
      );
  } catch (e) {
    console.warn("Solicitudes:", e.message);
  }

  const cont = seleccionar("listaSolicitudes");
  if (!cont) return;

  if (!pendientes.length) {
    cont.innerHTML = `<p style="color:#999">Sin solicitudes pendientes.</p>`;
    return;
  }

  cont.innerHTML = "";
  pendientes.forEach((u) => {
    const fila = document.createElement("div");
    fila.className = "solicitud-fila";
    fila.innerHTML = `
      <span><strong>${u.nombre || "Estudiante"}</strong> · ${u.correo || ""} · curso <strong>${u.cursoId}</strong></span>
      <span class="solicitud-acciones">
        <button type="button" class="btn-solicitud btn-admitir" data-uid="${u.uid}">Admitir</button>
        <button type="button" class="btn-solicitud btn-rechazar" data-uid="${u.uid}">Rechazar</button>
      </span>`;
    cont.appendChild(fila);
  });
}

function mensajeErrorFirestore(e) {
  const msg = String(e?.message || e);
  if (/permission|insufficient/i.test(msg)) {
    return (
      "Firebase denegó el permiso (reglas de Firestore).\n\n" +
      "Solución: publica las reglas del archivo firestore.rules del " +
      "repositorio en Firebase Console > Firestore Database > Reglas " +
      "(pegar todo el contenido y Publicar).\n\n" +
      "O usa el servidor del laboratorio (iniciar-laboratorio.bat), " +
      "donde no se necesita Firebase y esto no ocurre."
    );
  }
  return "❌ " + msg;
}

async function conectarCursoEInscripciones() {
  await esperarModo();
  const uid = await esperarSesion();

  const btnCrear = seleccionar("btnCrearCurso");
  if (btnCrear) {
    btnCrear.addEventListener("click", async () => {
      const nombre = seleccionar("nombreCurso").value.trim();
      const codigo = seleccionar("codigoCurso").value.trim().toUpperCase();
      const clave = seleccionar("claveCurso").value.trim();

      if (!codigo || !clave) {
        alert("Escribe el código y la clave del curso.");
        return;
      }
      if (clave.length < 6) {
        alert("La clave del curso debe tener mínimo 6 caracteres.");
        return;
      }

      try {
        await window.CursosUI.crearCurso({ nombre, codigo, clave, docenteUid: uid });
        alert(`✅ Curso ${codigo} creado. Comparte el código y la clave SOLO con tu clase.`);
        seleccionar("claveCurso").value = "";
        await cargarCursosYSolicitudes();
      } catch (e) {
        alert(mensajeErrorFirestore(e));
      }
    });
  }

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-solicitud");
    if (!btn || btn.disabled) return;

    const admitir = btn.classList.contains("btn-admitir");
    btn.disabled = true;
    btn.textContent = "…";

    try {
      await window.db
        .collection("usuarios")
        .doc(btn.dataset.uid)
        .set({ estado: admitir ? "activo" : "rechazado" }, { merge: true });
      await cargarCursosYSolicitudes();
    } catch (err) {
      alert("No se pudo actualizar: " + mensajeErrorFirestore(err));
      btn.disabled = false;
      btn.textContent = admitir ? "Admitir" : "Rechazar";
    }
  });

  await cargarCursosYSolicitudes();
}

/* ============================================================
   INICIO
   ============================================================ */

document.addEventListener("DOMContentLoaded", async () => {
  const estudiantes = await leerResumenesClase();

  renderizarEstadisticas(estudiantes);

  renderizarTabla(estudiantes);

  await conectarCursoEInscripciones();

  // Desbloqueo docente de la ruta MATLAB por estudiante
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-desbloqueo");
    if (!btn || btn.disabled) return;

    btn.disabled = true;
    btn.textContent = "Desbloqueando…";

    const ok = await desbloquearRutaMatlab(btn.dataset.uid);
    btn.textContent = ok ? "Ruta desbloqueada ✓" : "No se pudo";
  });
});
