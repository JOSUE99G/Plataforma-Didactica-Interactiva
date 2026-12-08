/* ============================================================
   Logros y sincronización de progreso en Firestore
   - usuarios/{uid}/logros/{insigniaId}  → insignias obtenidas
   - clase/{uid}                          → resumen para el docente
   ============================================================ */

const NODO_APROBADO = 70;

/* ============================================================
   SESIÓN
   ============================================================ */

/** Espera a que firebase-config.js elija el modo (nube/lab). */
export function esperarModo() {
  if (window.__modoAlmacenamiento) return Promise.resolve();
  return new Promise((resolve) =>
    window.addEventListener("almacenamientoListo", resolve, { once: true }),
  );
}

export async function esperarSesion() {
  await esperarModo();

  return new Promise((resolve) => {
    if (typeof firebase === "undefined") {
      resolve(null);

      return;
    }

    try {
      firebase.auth().onAuthStateChanged((user) => {
        resolve(user ? user.uid : null);
      });
    } catch {
      resolve(null);
    }
  });
}

/* ============================================================
   INSIGNIAS
   ============================================================ */

/**
 * Calcula las insignias según el progreso y las guarda en Firestore.
 * Solo escribe las NUEVAS (no sobrescribe las ya obtenidas).
 * @param {Object} realizadas - { quiz1: {nota, ...}, ... }
 * @param {number} promedio - promedio general 0-100
 * @param {Array} insigniasCalculadas - lista de {id, obtenida}
 * @returns {Promise<Array>} lista de insignias obtenidas (incluye nuevas)
 */
export async function sincronizarInsignias(
  realizadas,
  promedio,
  insigniasCalculadas,
) {
  const uid = await esperarSesion();

  if (!uid) return insigniasCalculadas;

  const ref = firebase
    .firestore()
    .collection("usuarios")
    .doc(uid)
    .collection("logros");

  try {
    const existentes = await ref.get();

    const yaObtenidas = new Set(existentes.docs.map((d) => d.id));

    const lote = firebase.firestore().batch();

    let hayNuevas = false;

    insigniasCalculadas.forEach((ins) => {
      if (ins.obtenida && !yaObtenidas.has(ins.id)) {
        lote.set(ref.doc(ins.id), {
          nombre: ins.nombre,

          descripcion: ins.desc,

          obtenidaEn: firebase.firestore.FieldValue.serverTimestamp(),
        });

        hayNuevas = true;
      }
    });

    if (hayNuevas) await lote.commit();

    // Devolver el estado combinado (locales + guardadas)
    return insigniasCalculadas.map((ins) => ({
      ...ins,

      obtenida: ins.obtenida || yaObtenidas.has(ins.id),
    }));
  } catch (error) {
    console.error("Error sincronizando insignias:", error);

    return insigniasCalculadas;
  }
}

/* ============================================================
   RESUMEN PARA EL DOCENTE (colección clase/)
   ============================================================ */

/**
 * Guarda/actualiza el resumen del estudiante en la colección "clase",
 * que el panel docente lee para ver el progreso de todos.
 * @param {Object} datos - { nombre, correo, promedio, avance, aprobadas, total }
 */
export async function sincronizarResumenDocente(datos) {
  const uid = await esperarSesion();

  if (!uid) return false;

  try {
    await firebase
      .firestore()
      .collection("clase")
      .doc(uid)
      .set(
        {
          nombre: datos.nombre || "",

          correo: datos.correo || "",

          promedio: datos.promedio || 0,

          avance: datos.avance || 0,

          aprobadas: datos.aprobadas || 0,

          total: datos.total || 0,

          actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

    return true;
  } catch (error) {
    console.error("Error sincronizando resumen:", error);

    return false;
  }
}

/* ============================================================
   RUTA MATLAB (prácticas guiadas con desbloqueo progresivo)
   Estado en usuarios/{uid}/rutaMatlab/estado + respaldo local.
   Insignias en usuarios/{uid}/logros/{insigniaId}.
   ============================================================ */

function marcaTiempo() {
  try {
    return firebase.firestore.FieldValue.serverTimestamp();
  } catch {
    return new Date().toISOString();
  }
}

function claveRutaLocal(uid) {
  return `rutaMatlab:${uid || "invitado"}`;
}

function leerRutaLocal(uid) {
  try {
    const datos = JSON.parse(localStorage.getItem(claveRutaLocal(uid)) || "[]");
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

/** Prácticas completadas del estudiante (0, 1, 2), unión local + nube. */
export async function leerRutaMatlab() {
  const uid = await esperarSesion();
  const locales = leerRutaLocal(uid);
  if (!uid) return locales;

  try {
    const ref = firebase.firestore().collection("usuarios").doc(uid)
      .collection("rutaMatlab").doc("estado");
    const snap = await ref.get();
    const remotas = snap.exists ? snap.data().completadas || [] : [];
    return [...new Set([...locales, ...remotas])].sort((a, b) => a - b);
  } catch {
    return locales;
  }
}

/** Guarda el avance de la ruta (local siempre; nube si hay sesión). */
export async function guardarRutaMatlab(completadas) {
  const uid = await esperarSesion();
  const lista = [...new Set(completadas)].sort((a, b) => a - b);

  try {
    localStorage.setItem(claveRutaLocal(uid), JSON.stringify(lista));
  } catch {
    /* localStorage no disponible: sigue el intento en nube */
  }

  if (!uid) return;
  try {
    await firebase.firestore().collection("usuarios").doc(uid)
      .collection("rutaMatlab").doc("estado")
      .set({ completadas: lista, actualizadoEn: marcaTiempo() }, { merge: true });
  } catch (error) {
    console.warn("Ruta MATLAB sin sincronizar:", error.message);
  }
}

/** Registra una insignia de la ruta en el perfil del estudiante. */
export async function registrarInsigniaMatlab(id, nombre, descripcion) {
  const uid = await esperarSesion();
  if (!uid) return false;
  try {
    await firebase.firestore().collection("usuarios").doc(uid)
      .collection("logros").doc(id)
      .set(
        { nombre, descripcion, obtenidaEn: marcaTiempo() },
        { merge: true },
      );
    return true;
  } catch (error) {
    console.warn("Insignia MATLAB sin sincronizar:", error.message);
    return false;
  }
}

/**
 * Desbloqueo del docente: marca las 3 prácticas como completadas
 * para un estudiante (su ruta se actualiza al recargar MATLAB).
 */
export async function desbloquearRutaMatlab(uidDestino) {
  if (!uidDestino) return false;
  try {
    await firebase.firestore().collection("usuarios").doc(uidDestino)
      .collection("rutaMatlab").doc("estado")
      .set(
        {
          completadas: [0, 1, 2],
          desbloqueadoPorDocente: true,
          actualizadoEn: marcaTiempo(),
        },
        { merge: true },
      );
    return true;
  } catch (error) {
    console.error("Desbloqueo docente falló:", error);
    return false;
  }
}

/**
 * Lee todos los resúmenes de estudiantes (solo para panel docente).
 * @returns {Promise<Array>}
 */
export async function leerResumenesClase() {
  await esperarModo();
  if (typeof firebase === "undefined") return [];

  try {
    const snap = await firebase
      .firestore()
      .collection("clase")
      .orderBy("promedio", "desc")
      .get();

    return snap.docs.map((d) => ({
      uid: d.id,

      ...d.data(),
    }));
  } catch (error) {
    console.error("Error leyendo clase:", error);

    return [];
  }
}
