(() => {
    // Espera a que firebase-config.js elija el modo (nube/lab)
    // antes de usar `db`: si el usuario hace clic muy rápido,
    // db todavía puede ser null.
    const esperarAlmacenamiento = () => window.__modoAlmacenamiento
        ? Promise.resolve()
        : new Promise((resolve) => window.addEventListener("almacenamientoListo", resolve, { once: true }));

    window.__esperarAlmacenamiento = esperarAlmacenamiento;

    const REGEX_INSTITUCIONAL = /^[^\s@]+@uce\.edu\.ec$/i;

    function rolSeleccionado(contenedorId) {
        const activo = document.querySelector(`#${contenedorId} .rol-tab.activo`);
        return activo ? activo.dataset.rol : "estudiante";
    }

    // Pestañas Estudiante/Docente (login y registro separados)
    document.querySelectorAll(".rol-tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            const grupo = tab.closest(".rol-tabs");
            grupo.querySelectorAll(".rol-tab").forEach((t) => t.classList.remove("activo"));
            tab.classList.add("activo");

            if (grupo.id === "rolTabsRegistro") {
                const esEstudiante = tab.dataset.rol === "estudiante";
                const campos = document.getElementById("camposEstudiante");
                if (campos) campos.style.display = esEstudiante ? "" : "none";
                const ayuda = document.getElementById("ayudaRolRegistro");
                if (ayuda) {
                    ayuda.textContent = esEstudiante
                        ? "Pide a tu docente el código y la clave del curso. Tu solicitud la aprueba él."
                        : "Crearás tu curso desde el panel docente, con su propia clave de inscripción.";
                }
            }
        });
    });

    async function leerPerfil(user) {
        await esperarAlmacenamiento();
        const respaldo = {
            rol: user.rol || "estudiante",
            estado: user.estado || "activo",
            cursoId: user.cursoId || null,
        };
        try {
            if (!window.db) return respaldo;
            const snap = await window.db.collection("usuarios").doc(user.uid).get();
            return snap.exists ? { ...respaldo, ...snap.data() } : respaldo;
        } catch {
            return respaldo;
        }
    }

    // Valida rol elegido + estado y devuelve la pantalla destino.
    // Lanza Error con mensaje listo para mostrar si no procede.
    async function validarAcceso(user, rolElegido, { permitirPendiente = false } = {}) {
        const perfil = await leerPerfil(user);

        if (perfil.rol !== rolElegido) {
            throw new Error(
                rolElegido === "docente"
                    ? "Esta cuenta es de estudiante. Entra por el acceso de Estudiantes."
                    : "Esta cuenta es de docente. Entra por el acceso de Docentes.",
            );
        }
        if (perfil.rol === "estudiante" && perfil.estado === "pendiente" && !permitirPendiente) {
            throw new Error(
                "⏳ Tu solicitud de inscripción está pendiente: el docente debe admitirte antes de entrar.",
            );
        }
        if (perfil.rol === "estudiante" && perfil.estado === "rechazado") {
            throw new Error(
                "Tu solicitud fue rechazada por el docente. Habla con él para volver a intentarlo.",
            );
        }
        return perfil.rol === "docente" ? "docente.html" : "dashboard.html";
    }

    async function cerrarSesion() {
        try { await firebase.auth().signOut(); } catch { /* ya sin sesión */ }
    }

    // Registro de usuario (estudiante con curso o docente)
    const registerBtn = document.getElementById("registerButton");
    if (registerBtn) {
        registerBtn.addEventListener("click", async (e) => {
            e.preventDefault();

            const rol = rolSeleccionado("rolTabsRegistro");
            const name = document.getElementById("registerName").value.trim();
            const email = document.getElementById("registerEmail").value.trim().toLowerCase();
            const password = document.getElementById("registerPassword").value;

            if (!name || !email || !password) {
                alert("Por favor, completa todos los campos.");
                return;
            }
            if (!REGEX_INSTITUCIONAL.test(email)) {
                alert("⚠ Usa tu correo institucional @uce.edu.ec (docentes y estudiantes).");
                return;
            }
            if (password.length < 8) {
                alert("⚠ La contraseña debe tener mínimo 8 caracteres.");
                return;
            }

            try {
                await esperarAlmacenamiento();

                let cursoId = null;
                if (rol === "estudiante") {
                    const codigo = document.getElementById("registerCodigo").value.trim().toUpperCase();
                    const clave = document.getElementById("registerClave").value;
                    if (!codigo || !clave) {
                        alert("Ingresa el código y la clave del curso que te dio tu docente.");
                        return;
                    }
                    const validacion = await window.CursosUI.validarClaveCurso(codigo, clave);
                    if (!validacion.ok) {
                        alert(validacion.error === "curso_no_existe"
                            ? `⚠ El curso ${codigo} no existe. Revisa el código con tu docente.`
                            : "⚠ La clave del curso no coincide.");
                        return;
                    }
                    cursoId = codigo;
                }

                const estado = rol === "docente" ? "activo" : "pendiente";
                // Firebase (nube) solo acepta (correo, contraseña): el
                // tercer argumento lo tolera únicamente el shim local
                // (modo laboratorio), que lo reenvía al servidor.
                const argsRegistro = window.__modoAlmacenamiento === "laboratorio"
                    ? [email, password, { nombre: name, rol, estado, cursoId }]
                    : [email, password];
                const userCredential = await firebase.auth()
                    .createUserWithEmailAndPassword(...argsRegistro);
                const user = userCredential.user;

                if (user.updateProfile) {
                    await user.updateProfile({ displayName: name });
                }

                await window.db.collection("usuarios").doc(user.uid).set({
                    nombre: name,
                    correo: email,
                    uid: user.uid,
                    rol,
                    estado,
                    cursoId,
                    creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
                });

                if (rol === "estudiante") {
                    await cerrarSesion();
                    alert(
                        `✅ Solicitud enviada al curso ${cursoId}.\n\n` +
                        "El docente debe admitirte antes de tu primer ingreso. " +
                        "Cuando lo haga, entra por Estudiantes con tu correo institucional.",
                    );
                    window.location.href = "index.html";
                } else {
                    alert(
                        `✅ Cuenta docente creada, ${name}.\n\n` +
                        "En tu panel crearás el curso y su clave de inscripción para tus estudiantes.",
                    );
                    window.location.href = "docente.html";
                }
            } catch (error) {
                alert("❌ Error: " + error.message);
            }
        });
    }

    // Inicio de sesión separado por rol
    const loginBtn = document.getElementById("loginButton");
    if (loginBtn) {
        loginBtn.addEventListener("click", async (e) => {
            e.preventDefault();

            const rol = rolSeleccionado("rolTabsLogin");
            const email = document.getElementById("loginEmail").value.trim().toLowerCase();
            const password = document.getElementById("loginPassword").value;

            if (!email || !password) {
                alert("Completa todos los campos.");
                return;
            }

            try {
                const cred = await firebase.auth().signInWithEmailAndPassword(email, password);
                const destino = await validarAcceso(cred.user, rol);
                window.location.href = destino;
            } catch (error) {
                await cerrarSesion();
                alert("Error: " + error.message);
            }
        });
    }

    window.__validarAccesoGoogle = validarAcceso;
    window.__cerrarSesion = cerrarSesion;
})();

// 🔐 INICIO DE SESIÓN CON GOOGLE (solo cuentas ya registradas)
function iniciarConGoogle(boton) {
    if (!boton) return;

    boton.addEventListener("click", async () => {
        try {
            const provider = new firebase.auth.GoogleAuthProvider();

            await window.__esperarAlmacenamiento();

            const cred = await firebase.auth().signInWithPopup(provider);
            const user = cred.user;

            const snap = await window.db.collection("usuarios").doc(user.uid).get();
            if (!snap.exists) {
                await window.__cerrarSesion();
                alert(
                    "⚠ Esta cuenta de Google aún no está registrada.\n\n" +
                    "Crea tu cuenta con tu correo institucional @uce.edu.ec " +
                    "(los estudiantes usan además el código y la clave del curso).",
                );
                return;
            }

            const tabActiva = document.querySelector("#rolTabsLogin .rol-tab.activo");
            const rol = tabActiva ? tabActiva.dataset.rol : "estudiante";
            const destino = await window.__validarAccesoGoogle(user, rol);
            window.location.href = destino;

        } catch (error) {
            alert("❌ Error con Google: " + error.message);
        }
    });
}

iniciarConGoogle(document.getElementById("btnGoogle"));
iniciarConGoogle(document.getElementById("btnGoogleLogin"));
