/* ============================================================
   Respaldo de datos del laboratorio
   Uso:  node respaldar-datos.js
   Copia datos-laboratorio.json a respaldos/ con fecha y hora.
   Restaurar = detener el servidor, reemplazar el archivo y
   volver a arrancar.
   ============================================================ */

const fs = require("fs");
const path = require("path");

const origen = path.join(__dirname, "datos-laboratorio.json");
const carpeta = path.join(__dirname, "respaldos");

if (!fs.existsSync(origen)) {
  console.error("❌ No existe datos-laboratorio.json todavía.");
  console.error("   Arranca primero el servidor y registra un usuario de prueba.");
  process.exit(1);
}

fs.mkdirSync(carpeta, { recursive: true });

const ahora = new Date();
const sello = ahora.toISOString().replace(/[:T]/g, "-").slice(0, 19);
const destino = path.join(carpeta, `datos-${sello}.json`);

fs.copyFileSync(origen, destino);

const kb = Math.round(fs.statSync(destino).size / 1024);
console.log(`✅ Respaldo creado: respaldos/${path.basename(destino)} (${kb} KB)`);
console.log("   Guárdalo en un pendrive o en la carpeta del docente.");
