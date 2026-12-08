/* ============================================================
   Servidor local del laboratorio — Plataforma Didáctica
   Ejecutar:  node servidor-laboratorio.js
   Sirve: la plataforma web en http://localhost:8080
          API REST propia en http://localhost:3000/api
   Sin dependencias externas: solo Node.js puro.
   ============================================================ */

const http = require("http");

const fs = require("fs");

const path = require("path");

const crypto = require("crypto");

const os = require("os");

/* ============================================================
   CONFIGURACIÓN
   ============================================================ */

const PUERTO_WEB = 8080;

const PUERTO_API = 3000;

const CARPETA_WEB = path.join(__dirname);

const ARCHIVO_DATOS = path.join(__dirname, "datos-laboratorio.json");

/* ============================================================
   ALMACÉN DE DATOS (JSON en disco, respaldado en cada escritura)
   ============================================================ */

let datos = {
  usuarios: {},
  evaluaciones: {},
  archivos: {},
  logros: {},
  clase: {},
};

function cargarDatos() {
  try {
    if (fs.existsSync(ARCHIVO_DATOS)) {
      datos = JSON.parse(fs.readFileSync(ARCHIVO_DATOS, "utf8"));
    }
  } catch (e) {
    console.warn("⚠ No se pudo leer datos-laboratorio.json:", e.message);
  }
}

function guardarDatos() {
  try {
    fs.writeFileSync(ARCHIVO_DATOS, JSON.stringify(datos, null, 2));
  } catch (e) {
    console.error("⚠ No se pudo guardar datos:", e.message);
  }
}

cargarDatos();

/* ============================================================
   UTILIDADES
   ============================================================ */

/* Contraseñas con scrypt + sal por usuario (Node puro, sin
   dependencias). Formato: scrypt$<salHex>$<hashHex>. Las cuentas
   viejas con SHA-256 se verifican y se migran al primer login. */
function hashPassword(contrasena) {
  const sal = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(contrasena), sal, 64).toString("hex");
  return `scrypt$${sal}$${hash}`;
}

function verificarPassword(contrasena, almacenada) {
  if (!almacenada) return false;
  if (almacenada.startsWith("scrypt$")) {
    const [, sal, hash] = almacenada.split("$");
    const calculado = crypto.scryptSync(String(contrasena), sal, 64);
    const esperado = Buffer.from(hash, "hex");
    return (
      calculado.length === esperado.length &&
      crypto.timingSafeEqual(calculado, esperado)
    );
  }
  // Legado SHA-256 (cuentas creadas antes de esta versión)
  const legado = crypto.createHash("sha256").update(String(contrasena)).digest("hex");
  return legado === almacenada;
}

const REGEX_CORREO_INSTITUCIONAL = /^[^\s@]+@uce\.edu\.ec$/i;

function hashConSesion(correo) {
  return crypto
    .createHash("sha256")
    .update(correo + "sesion")
    .digest("hex");
}

function json(res, codigo, objeto) {
  res.writeHead(codigo, {
    "Content-Type": "application/json",

    "Access-Control-Allow-Origin": "*",

    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",

    "Access-Control-Allow-Headers": "Content-Type",
  });

  res.end(JSON.stringify(objeto));
}

function leerCuerpo(req) {
  return new Promise((resolve) => {
    let cuerpo = "";

    req.on("data", (chunk) => (cuerpo += chunk));

    req.on("end", () => {
      try {
        resolve(JSON.parse(cuerpo || "{}"));
      } catch (e) {
        resolve({});
      }
    });
  });
}

/* Estructura de rutas Firestore-like:
   usuarios/{uid}/evaluaciones/{docId}
   → datos.evaluaciones[uid][docId] = {...}            */

function obtenerColeccion(ruta) {
  const partes = ruta.split("/"); // ["usuarios", uid, "evaluaciones"]

  if (partes[0] === "usuarios" && partes.length === 3) {
    const uid = partes[1];

    const sub = partes[2];

    datos[sub] = datos[sub] || {};

    datos[sub][uid] = datos[sub][uid] || {};

    return datos[sub][uid];
  }

  if (partes[0] === "clase") {
    datos.clase = datos.clase || {};

    return datos.clase;
  }

  if (partes[0] === "usuarios" && partes.length === 1) {
    datos.usuarios = datos.usuarios || {};

    return datos.usuarios;
  }

  if (partes[0] === "cursos") {
    datos.cursos = datos.cursos || {};

    return datos.cursos;
  }

  return null;
}

/* ============================================================
   API REST
   ============================================================ */

const servidorAPI = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PUERTO_API}`);

  const partes = url.pathname.split("/").filter(Boolean); // ["api", ...]

  // CORS preflight
  if (req.method === "OPTIONS") return json(res, 200, {});

  /* --- Ping: detección de modo local --- */

  if (url.pathname === "/api/ping")
    return json(res, 200, { ok: true, modo: "local" });

  /* --- Login / Registro --- */

  if (url.pathname === "/api/login" && req.method === "POST") {
    const { correo, password } = await leerCuerpo(req);

    const uid = hashConSesion(correo);

    const cuenta = datos.usuarios[uid];

    if (!cuenta || !verificarPassword(password, cuenta.password)) {
      return json(res, 401, { error: "Credenciales inválidas" });
    }

    // Migración transparente: cuenta legada SHA-256 → scrypt
    if (!cuenta.password.startsWith("scrypt$")) {
      cuenta.password = hashPassword(password);
      guardarDatos();
    }

    return json(res, 200, {
      usuario: {
        uid,
        correo,
        displayName: cuenta.nombre,
        rol: cuenta.rol || "estudiante",
        estado: cuenta.estado || "activo",
        cursoId: cuenta.cursoId || null,
      },
    });
  }

  if (url.pathname === "/api/registro" && req.method === "POST") {
    const { correo, password, nombre, rol, cursoId } = await leerCuerpo(req);

    const correoLimpio = String(correo || "").trim().toLowerCase();
    const rolValido = rol === "docente" ? "docente" : "estudiante";

    if (!REGEX_CORREO_INSTITUCIONAL.test(correoLimpio)) {
      return json(res, 400, {
        error: "Usa tu correo institucional @uce.edu.ec",
      });
    }
    if (!password || String(password).length < 8) {
      return json(res, 400, {
        error: "La contraseña debe tener mínimo 8 caracteres",
      });
    }

    const uid = hashConSesion(correoLimpio);

    if (datos.usuarios[uid]) {
      return json(res, 409, { error: "La cuenta ya existe" });
    }

    datos.usuarios[uid] = {
      correo: correoLimpio,

      password: hashPassword(password),

      nombre: (nombre && String(nombre).trim()) || correoLimpio.split("@")[0],

      rol: rolValido,

      // El docente entra directo; el estudiante espera admisión
      estado: rolValido === "docente" ? "activo" : "pendiente",

      cursoId: cursoId ? String(cursoId).toUpperCase() : null,
    };

    guardarDatos();

    const cuenta = datos.usuarios[uid];
    return json(res, 200, {
      usuario: {
        uid,
        correo: correoLimpio,
        displayName: cuenta.nombre,
        rol: cuenta.rol,
        estado: cuenta.estado,
        cursoId: cuenta.cursoId,
      },
    });
  }

  /* --- Documentos: /api/doc/{ruta}/{id} --- */

  if (partes[1] === "doc" && partes.length >= 4) {
    const ruta = partes.slice(2, -1).join("/");

    const id = partes[partes.length - 1];

    const coleccion = obtenerColeccion(ruta);

    if (!coleccion) return json(res, 404, { error: "Ruta no soportada" });

    if (req.method === "GET") {
      return json(res, 200, {
        existe: !!coleccion[id],
        datos: coleccion[id] || null,
      });
    }

    if (req.method === "PUT") {
      const cuerpo = await leerCuerpo(req);

      coleccion[id] = { ...(coleccion[id] || {}), ...cuerpo };

      guardarDatos();

      return json(res, 200, { ok: true });
    }

    if (req.method === "DELETE") {
      delete coleccion[id];

      guardarDatos();

      return json(res, 200, { ok: true });
    }
  }

  /* --- Añadir: /api/add/{ruta} --- */

  if (partes[1] === "add" && partes.length >= 3 && req.method === "POST") {
    const ruta = partes.slice(2).join("/");

    const coleccion = obtenerColeccion(ruta);

    if (!coleccion) return json(res, 404, { error: "Ruta no soportada" });

    const cuerpo = await leerCuerpo(req);

    const id = crypto.randomBytes(8).toString("hex");

    coleccion[id] = cuerpo;

    guardarDatos();

    return json(res, 200, { id });
  }

  /* --- Listar: /api/lista/{ruta} --- */

  if (partes[1] === "lista" && partes.length >= 3 && req.method === "GET") {
    const ruta = partes.slice(2).join("/");

    const coleccion = obtenerColeccion(ruta);

    if (!coleccion) return json(res, 404, { error: "Ruta no soportada" });

    const docs = Object.entries(coleccion).map(([id, d]) => ({ id, datos: d }));

    return json(res, 200, { docs });
  }

  return json(res, 404, { error: "Endpoint no encontrado" });
});

servidorAPI.listen(PUERTO_API, () => {
  console.log(`\n🧠 API local:     http://localhost:${PUERTO_API}/api`);
});

/* ============================================================
   SERVIDOR WEB (archivos estáticos de la plataforma)
   ============================================================ */

const MIME = {
  ".html": "text/html; charset=utf-8",

  ".css": "text/css",

  ".js": "text/javascript",

  ".mjs": "text/javascript",

  ".woff2": "font/woff2",

  ".json": "application/json",

  ".png": "image/png",

  ".jpg": "image/jpeg",

  ".jpeg": "image/jpeg",

  ".svg": "image/svg+xml",

  ".stl": "application/octet-stream",

  ".pdf": "application/pdf",

  ".ico": "image/x-icon",
};

const servidorWeb = http.createServer((req, res) => {
  let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);

  if (ruta === "/") ruta = "/index.html";

  const archivo = path.join(CARPETA_WEB, ruta);

  // Seguridad: no salir de la carpeta del proyecto
  if (!archivo.startsWith(CARPETA_WEB)) {
    res.writeHead(403);
    return res.end("Prohibido");
  }

  fs.readFile(archivo, (err, contenido) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });

      return res.end("404 — Página no encontrada");
    }

    res.writeHead(200, {
      "Content-Type": MIME[path.extname(archivo)] || "application/octet-stream",
    });

    res.end(contenido);
  });
});

servidorWeb.listen(PUERTO_WEB, () => {
  console.log(`\n${"=".repeat(50)}`);
  console.log(`  PLATAFORMA DIDÁCTICA — MODO LABORATORIO`);
  console.log(`${"=".repeat(50)}`);
  console.log(`  🌐 En esta PC:            http://localhost:${PUERTO_WEB}`);

  // Dirección de la red del laboratorio: desde otras PCs del
  // aula se entra con http://<esta-IP>:8080 (sin internet).
  const interfaces = os.networkInterfaces();
  for (const lista of Object.values(interfaces)) {
    for (const datos of lista || []) {
      if (datos.family === "IPv4" && !datos.internal) {
        console.log(`  🌐 En la red del aula:     http://${datos.address}:${PUERTO_WEB}`);
      }
    }
  }

  console.log(`  📁 Datos guardados en:    datos-laboratorio.json`);
  console.log(`  💾 Respaldo rápido:       node respaldar-datos.js`);
  console.log(`  🛑 Para detener:          Ctrl + C`);
  console.log(`${"=".repeat(50)}\n`);
});
