/* ============================================================
   Guardia de acceso compartida (reemplaza los bloques inline
   duplicados en cada página).

   Espera a que firebase-config.js elija el modo (nube o
   laboratorio) antes de tocar firebase.auth(): en modo
   laboratorio el objeto firebase se sustituye de forma
   asíncrona (modo-local.js), y usarlo antes lanzaba error
   o redirigía con la sesión equivocada.

   Uso opcional: la página puede definir
     window.__alAcceder = (user) => { ... }
   para reaccionar cuando hay sesión iniciada (p. ej. el
   dashboard carga "continúa donde quedaste").
   ============================================================ */
(function () {
  function activar() {
    if (typeof firebase === "undefined" || !firebase.auth) return;

    try {
      firebase.auth().onAuthStateChanged(async (user) => {
        if (!user) {
          window.location.href = "index.html";
          return;
        }

        // Rol y estado desde el perfil (usuarios/{uid})
        let perfil = user;
        try {
          if (window.db) {
            const snap = await window.db.collection("usuarios").doc(user.uid).get();
            if (snap.exists) perfil = { ...user, ...snap.data() };
          }
        } catch {
          /* se usa el usuario de la sesión */
        }

        // El panel docente es solo para docentes
        if (
          window.location.pathname.includes("docente.html") &&
          perfil.rol !== "docente"
        ) {
          window.location.href = "dashboard.html";
          return;
        }

        // Estudiante aún no admitido (o rechazado): fuera
        if (perfil.rol === "estudiante" && perfil.estado === "pendiente") {
          try { await firebase.auth().signOut(); } catch { /* noop */ }
          window.location.href = "index.html";
          return;
        }

        const el = document.getElementById("userName");
        if (el) {
          el.textContent =
            "Bienvenido: " + (user.displayName || "Estudiante");
        }

        if (typeof window.__alAcceder === "function") {
          window.__alAcceder(user);
        }
      });
    } catch (error) {
      console.warn("Guardia de acceso:", error.message);
    }
  }

  if (window.__modoAlmacenamiento) {
    activar();
    return;
  }

  // Si el evento no llega (CDN caído y sin servidor local),
  // se activa de todos modos a los 4 s para no dejar la
  // página en un estado ambiguo.
  const temporizador = setTimeout(activar, 4000);

  window.addEventListener(
    "almacenamientoListo",
    () => {
      clearTimeout(temporizador);
      activar();
    },
    { once: true }
  );
})();
