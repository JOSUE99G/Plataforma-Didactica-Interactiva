/* ============================================================
   Cursos del laboratorio: código + clave de inscripción
   - El docente crea el curso con su clave (panel docente).
   - El estudiante se registra con código + clave: su cuenta
     nace "pendiente" hasta que el docente lo admite.
   - La clave nunca viaja ni se guarda en texto: se guarda un
     resumen (hash) y se compara el resumen al inscribirse.
     Ojo: es un código de aula (baja entropía); el control
     fuerte es la admisión del docente, no el hash.
   ============================================================ */
(function () {
  // Hash determinista simple (cyrb53 x2). Igual en todos los
  // contextos (localhost y red del aula por HTTP), a diferencia
  // de crypto.subtle, que exige contexto seguro (HTTPS/localhost).
  function hashClave(texto) {
    const normalizado = String(texto || "").trim().toUpperCase();
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < normalizado.length; i++) {
      const ch = normalizado.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (
      (h2 >>> 0).toString(16).padStart(8, "0") +
      (h1 >>> 0).toString(16).padStart(8, "0")
    );
  }

  async function obtenerCurso(codigo) {
    const cod = String(codigo || "").trim().toUpperCase();
    if (!cod || !window.db) return null;
    try {
      const snap = await window.db.collection("cursos").doc(cod).get();
      return snap.exists ? { codigo: cod, ...snap.data() } : null;
    } catch {
      return null;
    }
  }

  async function validarClaveCurso(codigo, clave) {
    const curso = await obtenerCurso(codigo);
    if (!curso) return { ok: false, error: "curso_no_existe" };
    if (curso.claveHash !== hashClave(clave)) {
      return { ok: false, error: "clave_incorrecta" };
    }
    return { ok: true, curso };
  }

  async function crearCurso({ nombre, codigo, clave, docenteUid, docenteNombre }) {
    const cod = String(codigo || "").trim().toUpperCase();
    const existente = await obtenerCurso(cod);
    if (existente) throw new Error(`El código ${cod} ya está en uso.`);
    await window.db.collection("cursos").doc(cod).set({
      nombre: String(nombre || "").trim() || cod,
      codigo: cod,
      claveHash: hashClave(clave),
      docenteUid: docenteUid || null,
      docenteNombre: docenteNombre || "",
      creadoEn: new Date().toISOString(),
    });
    return cod;
  }

  window.CursosUI = { hashClave, obtenerCurso, validarClaveCurso, crearCurso };
})();
