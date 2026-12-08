/* ============================================================
   Dobot Magician Lite — modelo cinemático Three.js fiel al real:
   paralelogramo de 4 eslabones. El cabezal se mantiene nivelado
   (herramienta vertical) compensando el pitch del antebrazo,
   igual que la biela física del robot.

   LA CONVENCIÓN DE ÁNGULOS VIVE EN ../kinematics.js:
   - J2 = 0 → brazo trasero vertical; positivo inclina adelante.
   - J3 = 0 → antebrazo horizontal adelante; positivo baja.
   - J1/J4 con los topes oficiales (ver LIMITES allí).
   aplicarAngulos() traduce esa convención a rotaciones Three.js:
     α2 (dirección brazo, desde +X)  = 90° − J2
     α3 (dirección antebrazo)        = −J3
     j2.rotation.z = α2
     j3.rotation.z = α3 − α2
     cabezal.rotation.z = −α3   (paralelogramo: cabezal nivelado)
     pivotJ4.rotation.y = J4    (roll alrededor de la herramienta)

   MARCO THREE.JS: X = frente, Y = arriba, Z = lateral.
   Conversión a coordenadas Dobot (X frente, Y lateral, Z altura):
   three.z = −Dobot.Y  (por eso J1 positivo gira hacia +Y Dobot).

   ESPECIFICACIONES (mm):
   - Base cuadrada 146×146 (ficha oficial), alto 70
   - Altura suelo→eje J2: 107 (J1 en y=70 + torreta 37)
   - Brazo trasero (J2→J3): 150 · Antebrazo (J3→cabezal): 150
   - Alcance máximo oficial: 340 mm
   ============================================================ */

import * as THREE from "../../three/build/three.module.min.js";

import { scene } from "./scene.js";

import {
  DIMENSIONES,
  POSTURA_INICIAL,
  clampAngulos,
  cartesianoAAngulos,
} from "../kinematics.js";

/* ============================================================
   CONSTANTES DEL MODELO (mm)
   ============================================================ */

const K = {
  BASE_XY: 146, // lado de la base cuadrada (ficha oficial)
  BASE_ALTO: 70, // altura de la base
  TORRETA_ALTO: 37, // J1 (70) -> eje J2 (107 total)
  ALTURA_J2: DIMENSIONES.ALTURA_HOMBRO,
  L1: DIMENSIONES.L1, // hombro -> codo
  L2: DIMENSIONES.L2, // codo -> cabezal
  RMAX: 340, // alcance horizontal máximo (oficial)
};
// Origen J4 respecto al fin del antebrazo, en el marco nivelado
// del cabezal: +22 mm hacia adelante, −4 mm en vertical.
const OFFSET_J4 = { x: DIMENSIONES.OFFSET_RADIAL, y: DIMENSIONES.OFFSET_VERTICAL };

/* ============================================================
   MATERIALES — blanco mate + amarillo + negro
   ============================================================ */

function mat(color, rough = 0.4) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: rough,
    metalness: 0.05,
    clearcoat: 0.25,
  });
}

const COL = {
  blanco: 0xf5f5f5,
  blancoSuave: 0xf8f9fa,
  negro: 0x222222,
  negroSuave: 0x2b2d2f,
  amarillo: 0xffd100,
  grisEje: 0x9aa0aa,
  ventosa: 0xe53935,
};

const M = {
  blanco: mat(COL.blanco, 0.35),

  blancoSuave: mat(COL.blancoSuave, 0.3),

  negro: mat(COL.negro, 0.5),

  negroSuave: mat(COL.negroSuave, 0.55),

  amarillo: mat(COL.amarillo, 0.35),

  gris: mat(COL.grisEje, 0.3),

  ventosa: mat(COL.ventosa, 0.25),
};

/* ============================================================
   HELPERS
   ============================================================ */

function caja(w, h, d, material, radio = 0) {
  const shape = new THREE.Shape();

  // Caja con bordes biselados: usar RoundedBox aproximado con
  // ExtrudeGeometry cuando radio > 0 (silueta del Magician real)
  if (radio > 0) {
    const w2 = w / 2;

    const h2 = h / 2;

    shape.moveTo(-w2 + radio, -h2);

    shape.lineTo(w2 - radio, -h2);

    shape.quadraticCurveTo(w2, -h2, w2, -h2 + radio);

    shape.lineTo(w2, h2 - radio);

    shape.quadraticCurveTo(w2, h2, w2 - radio, h2);

    shape.lineTo(-w2 + radio, h2);

    shape.quadraticCurveTo(-w2, h2, -w2, h2 - radio);

    shape.lineTo(-w2, -h2 + radio);

    shape.quadraticCurveTo(-w2, -h2, -w2 + radio, -h2);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: radio * 0.5,
      bevelSize: radio * 0.5,
      bevelSegments: 3,
      curveSegments: 6,
    });

    geo.center();

    const m = new THREE.Mesh(geo, material);

    m.castShadow = true;

    m.receiveShadow = true;

    return m;
  }

  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);

  m.castShadow = true;

  m.receiveShadow = true;

  return m;
}

function cilindro(r, h, material, seg = 32) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);

  m.castShadow = true;

  m.receiveShadow = true;

  return m;
}

function esfera(r, material) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), material);

  m.castShadow = true;

  return m;
}

/* ============================================================
   ETIQUETAS EDUCATIVAS J1–J4 (sprites siempre de frente)
   ============================================================ */

function crearEtiqueta(texto) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.roundRect(6, 14, 244, 68, 34);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#0c2d69";
  ctx.stroke();

  ctx.fillStyle = "#0c2d69";
  ctx.font = "bold 44px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(texto, 128, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
  );
  sprite.scale.set(46, 17, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/* ============================================================
   HERRAMIENTAS DEL EFECTOR FINAL (intercambiables)
   Se construyen hacia +X local de bloqueMuneca (que el pitch
   fijo orienta hacia abajo). Solo una visible a la vez.
   ============================================================ */

function crearVentosa() {
  const g = new THREE.Group();
  g.name = "herramienta_ventosa";

  const porta = cilindro(9, 12, M.gris);
  porta.rotation.z = Math.PI / 2;
  porta.position.x = 6;
  g.add(porta);

  const collar = cilindro(11, 6, M.negro);
  collar.rotation.z = Math.PI / 2;
  collar.position.x = 13;
  g.add(collar);

  const vastago = cilindro(5, 12, M.gris);
  vastago.rotation.z = Math.PI / 2;
  vastago.position.x = 20;
  g.add(vastago);

  // Copa de succión: esfera achatada + labio oscuro en la boca
  const copa = esfera(12, M.ventosa);
  copa.scale.set(0.55, 1, 1);
  copa.position.x = 30;
  g.add(copa);

  const labio = new THREE.Mesh(new THREE.TorusGeometry(10, 2.2, 10, 32), M.negro);
  labio.rotation.y = Math.PI / 2;
  labio.position.x = 36;
  labio.castShadow = true;
  g.add(labio);

  return g;
}

function crearMarcador() {
  const g = new THREE.Group();
  g.name = "herramienta_marcador";

  const porta = cilindro(9, 10, M.gris);
  porta.rotation.z = Math.PI / 2;
  porta.position.x = 5;
  g.add(porta);

  const cuerpoMat = mat(0x1c2733, 0.35);
  const cuerpo = cilindro(5, 34, cuerpoMat);
  cuerpo.rotation.z = Math.PI / 2;
  cuerpo.position.x = 24;
  g.add(cuerpo);

  const anillo = cilindro(6, 5, M.amarillo);
  anillo.rotation.z = Math.PI / 2;
  anillo.position.x = 14;
  g.add(anillo);

  // Punta cónica (el cono nace apuntando +Y: rotar −90° en Z → +X)
  const punta = new THREE.Mesh(new THREE.ConeGeometry(3.6, 12, 20), mat(0x2e7d32, 0.5));
  punta.rotation.z = -Math.PI / 2;
  punta.position.x = 46;
  punta.castShadow = true;
  g.add(punta);

  const nib = new THREE.Mesh(new THREE.ConeGeometry(1.8, 6, 14), M.negro);
  nib.rotation.z = -Math.PI / 2;
  nib.position.x = 54;
  nib.castShadow = true;
  g.add(nib);

  return g;
}

function crearGarra() {
  const g = new THREE.Group();
  g.name = "herramienta_garra";

  const hub = cilindro(10, 12, M.gris);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = 6;
  g.add(hub);

  // Palma de la garra: las tenazas (entorno-fisico) se montan
  // sobre este grupo y se abren/cierran con los pivotes locales.
  const palma = caja(16, 22, 30, M.gris, 4);
  palma.position.x = 16;
  g.add(palma);

  const franja = caja(17, 5, 31, M.amarillo);
  franja.position.x = 16;
  g.add(franja);

  return g;
}

/* ============================================================
   FUNCIÓN PRINCIPAL: crearDobotMagicianLite()
   Devuelve { grupo, j1, j2, j3, j4, efector }
   ============================================================ */

export function crearDobotMagicianLite() {
  const grupo = new THREE.Group();

  grupo.name = "dobotMagicianLite";

  /* ============================================================
     1. BASE FIJA (150×150×70, borde inferior negro)
     ============================================================ */

  const baseMesh = caja(K.BASE_XY, K.BASE_ALTO, K.BASE_XY, M.blanco, 8);

  baseMesh.position.y = K.BASE_ALTO / 2;

  baseMesh.name = "baseMesh";

  grupo.add(baseMesh);

  // Logo frontal amarillo (como el del Lite real) sobre la cara +X
  const logoBase = caja(2, 15, 58, M.amarillo);
  logoBase.position.set(K.BASE_XY / 2 + 1, 40, 0);
  grupo.add(logoBase);

  // Tornillos de la tapa superior de la base
  for (const sx of [-58, 58]) {
    for (const sz of [-58, 58]) {
      const tornillo = cilindro(3, 3, M.gris, 6);
      tornillo.position.set(sx, K.BASE_ALTO + 1, sz);
      grupo.add(tornillo);
    }
  }

  // Borde inferior negro
  const bordeNegro = caja(K.BASE_XY + 4, 10, K.BASE_XY + 4, M.negro);

  bordeNegro.position.y = 5;

  grupo.add(bordeNegro);

  /* ============================================================
     2. J1 — YAW sobre Y, en (0, 70, 0)
     ============================================================ */

  const pivotJ1 = new THREE.Group();

  pivotJ1.name = "pivotJ1";

  pivotJ1.position.set(0, K.BASE_ALTO, 0); // y = 70

  grupo.add(pivotJ1);

  // Torreta giratoria blanca (37mm: total 107 hasta eje J2)
  const torreta = caja(60, K.TORRETA_ALTO, 44, M.blanco, 6);

  torreta.position.y = K.TORRETA_ALTO / 2;

  pivotJ1.add(torreta);

  // Bloque motor trasero negro sobresaliendo hacia atrás
  const motorTrasero = caja(34, 26, 20, M.negro);

  motorTrasero.position.set(-20, K.TORRETA_ALTO / 2, 0);

  pivotJ1.add(motorTrasero);

  /* ============================================================
     3. J2 — HOMBRO, hijo de J1, en (0, 37, 0) local (107 del suelo)
        Pitch sobre Z. El eslabón trasero sube 150 hacia atrás-arriba.
        Construido horizontal hacia +X; el ángulo se aplica en Z.
     ============================================================ */

  const pivotJ2 = new THREE.Group();

  pivotJ2.name = "pivotJ2";

  pivotJ2.position.set(0, K.TORRETA_ALTO, 0); // +37 local

  pivotJ1.add(pivotJ2);

  // Disco del hombro: su eje es el eje de pitch (Z lateral local).
  // El cilindro viene con eje Y: rotar en X lo deja en Z.
  const discoJ2 = cilindro(20, 26, M.blanco);

  discoJ2.rotation.x = Math.PI / 2;

  pivotJ2.add(discoJ2);

  const anilloJ2 = new THREE.Mesh(
    new THREE.TorusGeometry(16, 3, 12, 40),
    M.amarillo,
  );

  // El toro ya nace con eje Z: solo va desplazado a un lado (Z+)
  anilloJ2.position.z = 15;

  pivotJ2.add(anilloJ2);

  // BRAZO TRASERO: 150 mm hacia +X local (su dirección la fija
  // α2 = 90°−J2 en aplicarAngulos). Con J2=0 queda vertical; con
  // J2 positivo se inclina hacia adelante, como el real.
  const eslabonTrasero = caja(K.L1, 30, 24, M.blancoSuave, 6);

  eslabonTrasero.position.x = K.L1 / 2;

  pivotJ2.add(eslabonTrasero);

  // Franja central amarilla interna
  const franja1 = caja(K.L1 * 0.7, 8, 25, M.amarillo);

  franja1.position.x = K.L1 / 2;

  pivotJ2.add(franja1);

  // Franja negra inferior
  const franjaNegra1 = caja(K.L1 * 0.6, 5, 25, M.negro);

  franjaNegra1.position.set(K.L1 / 2, -11, 0);

  pivotJ2.add(franjaNegra1);

  // Tapa lateral del brazo trasero (cara +Z, la que mira la cámara)
  const tapaTrasera = caja(K.L1 * 0.8, 19, 2, M.blanco);
  tapaTrasera.position.set(K.L1 / 2, 0, 13.5);
  pivotJ2.add(tapaTrasera);

  /* ============================================================
     4. J3 — CODO, hijo de J2, a L1=150 del pivote J2
        Pitch sobre Z (paralelo a J2)
     ============================================================ */

  const pivotJ3 = new THREE.Group();

  pivotJ3.name = "pivotJ3";

  pivotJ3.position.x = K.L1; // 150 del hombro, a lo largo del brazo trasero

  pivotJ2.add(pivotJ3);

  const discoJ3 = cilindro(16, 22, M.blanco);

  discoJ3.rotation.x = Math.PI / 2; // eje de pitch (Z local)

  pivotJ3.add(discoJ3);

  // ESLABÓN DELANTERO: 150 exactos hacia +X (adelante), biselado
  const eslabonDelantero = caja(K.L2, 22, 19, M.blancoSuave, 5);

  eslabonDelantero.position.x = K.L2 / 2;

  pivotJ3.add(eslabonDelantero);

  const tapaDelantera = caja(K.L2 * 0.78, 13, 2, M.blanco);
  tapaDelantera.position.set(K.L2 / 2, 0, 10.5);
  pivotJ3.add(tapaDelantera);

  const franjaDelantera = caja(K.L2 * 0.55, 4, 2.5, M.amarillo);
  franjaDelantera.position.set(K.L2 / 2, 0, 11);
  pivotJ3.add(franjaDelantera);

  // Tapas circulares grises sobre los ejes de J2 y J3 (a los lados,
  // con el eje del cilindro alineado al eje de pitch, Z local)
  const tapaJ2 = cilindro(22, 4, M.gris);

  tapaJ2.rotation.x = Math.PI / 2;

  tapaJ2.position.z = 15;

  pivotJ2.add(tapaJ2);

  const tapaJ3 = cilindro(18, 4, M.gris);

  tapaJ3.rotation.x = Math.PI / 2;

  tapaJ3.position.z = 13;

  pivotJ3.add(tapaJ3);

  // CABLE/GUÍA CURVO AMARILLO sobre el brazo trasero:
  // TubeGeometry siguiendo una curva CatmullRom entre los discos.
  const curvaCable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(20, 16, 0),                       // sale del disco J2
    new THREE.Vector3(K.L1 / 2, 34, 0),                 // punto medio alto
    new THREE.Vector3(K.L1 - 10, 22, 0),                // sobre el codo
    new THREE.Vector3(K.L1 + 10, 12, 0),                // entra al antebrazo
  ]);

  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(curvaCable, 24, 2.5, 10, false),
    M.amarillo,
  );

  cable.castShadow = true;

  pivotJ2.add(cable);

  // Segundo cable negro, paralelo y a un lado (mazo del robot real)
  const curvaNegra = new THREE.CatmullRomCurve3([
    new THREE.Vector3(18, 20, 10),
    new THREE.Vector3(K.L1 / 2, 36, 10),
    new THREE.Vector3(K.L1 - 8, 26, 10),
    new THREE.Vector3(K.L1 + 12, 16, 10),
  ]);
  const cableNegro = new THREE.Mesh(
    new THREE.TubeGeometry(curvaNegra, 24, 1.8, 8, false),
    M.negroSuave,
  );
  cableNegro.castShadow = true;
  pivotJ2.add(cableNegro);

  /* ============================================================
     CABEZAL (siempre paralelo al suelo — paralelogramo)
     Es hijo de J3 y su rotación se compensa en aplicarAngulos:
     cabezal.rotation.z = -(j2 + j3)
     ============================================================ */

  const cabezal = new THREE.Group();

  cabezal.name = "cabezal";

  cabezal.position.x = K.L2; // 150 del codo

  pivotJ3.add(cabezal);

  // Carcasa trasera del motor (gris oscuro/negro mate)
  const carcasaMotor = caja(40, 30, 26, M.negroSuave, 4);

  carcasaMotor.position.set(-4, 2, 0);

  cabezal.add(carcasaMotor);

  // LED indicador de estado (esferita amarilla al frente)
  const led = esfera(3, M.amarillo);

  led.position.set(18, 4, 8);

  cabezal.add(led);

  // Botón de desbloqueo físico (negro, encima del cabezal)
  const botonUnlock = cilindro(5, 6, M.negro);

  botonUnlock.position.set(0, 14, 0);

  cabezal.add(botonUnlock);

  /* ============================================================
     5. J4 — ROLL DE LA HERRAMIENTA (hijo del cabezal nivelado)
     Jerarquía limpia, una sola rotación por eje:
       pivotJ4        → rotation.y = J4 (gira alrededor del eje
                        VERTICAL de la herramienta, como el servo
                        real: la copa no se ladea, solo rota)
       └ bloqueMuneca → pitch fijo −90°: convierte el +X local
                        (donde se construye la herramienta) en
                        "hacia abajo", perpendicular al cabezal.
     ============================================================ */

  const pivotJ4 = new THREE.Group();

  pivotJ4.name = "pivotJ4";

  pivotJ4.position.set(OFFSET_J4.x, OFFSET_J4.y, 0);

  cabezal.add(pivotJ4);

  const bloqueMuneca = new THREE.Group();

  bloqueMuneca.name = "bloqueMuneca";

  bloqueMuneca.rotation.z = -Math.PI / 2; // fijo: herramienta hacia abajo

  pivotJ4.add(bloqueMuneca);

  // Portaherramientas con FRANJA INDICADORA de rotación:
  // el usuario ve claramente cómo gira J4 sobre sí mismo.
  const portaherramientas = cilindro(8, 16, M.gris);

  portaherramientas.rotation.z = Math.PI / 2;

  portaherramientas.position.x = 8;

  bloqueMuneca.add(portaherramientas);

  // Franja amarilla longitudinal: al girar J4 se desplaza visualmente
  const franjaJ4 = caja(18, 3, 2, M.amarillo);

  franjaJ4.position.set(8, 6, 0);

  bloqueMuneca.add(franjaJ4);

  // Tres herramientas intercambiables (solo una visible).
  // La garra recibe además las tenazas animadas de entorno-fisico.
  const herramientaVentosa = crearVentosa();
  herramientaVentosa.position.x = 10;
  bloqueMuneca.add(herramientaVentosa);

  const herramientaMarcador = crearMarcador();
  herramientaMarcador.position.x = 10;
  herramientaMarcador.visible = false;
  bloqueMuneca.add(herramientaMarcador);

  const herramientaGarra = crearGarra();
  herramientaGarra.position.x = 10;
  herramientaGarra.visible = false;
  bloqueMuneca.add(herramientaGarra);

  /* ============================================================
     ETIQUETAS J1–J4 (sprites educativos junto a cada eje)
     ============================================================ */

  const etiquetaJ1 = crearEtiqueta("J1");
  etiquetaJ1.position.set(0, 16, 42);
  pivotJ1.add(etiquetaJ1);

  const etiquetaJ2 = crearEtiqueta("J2");
  etiquetaJ2.position.set(-6, 14, 40);
  pivotJ2.add(etiquetaJ2);

  const etiquetaJ3 = crearEtiqueta("J3");
  etiquetaJ3.position.set(-6, 12, 36);
  pivotJ3.add(etiquetaJ3);

  const etiquetaJ4 = crearEtiqueta("J4");
  etiquetaJ4.position.set(-14, 18, 20);
  pivotJ4.add(etiquetaJ4);

  /* ============================================================
     MONTAR EN ESCENA
     ============================================================ */

  scene.add(grupo);

  return {
    grupo,
    j1: pivotJ1,
    j2: pivotJ2,
    j3: pivotJ3,
    j4: pivotJ4,
    cabezal,
    efector: pivotJ4,
    herramientas: {
      marcador: herramientaMarcador,
      ventosa: herramientaVentosa,
      garra: herramientaGarra,
    },
  };
}

/* ============================================================
   APLICAR ÁNGULOS — entrada en convención Dobot (ver
   ../kinematics.js). Aquí solo se traduce a rotaciones
   Three.js de la jerarquía anidada. Devuelve los ángulos
   efectivamente aplicados (ya limitados a los topes del Lite).
   ============================================================ */

let refs = null;

export function montarDobot() {
  if (refs) return refs; // ya montado

  refs = crearDobotMagicianLite();

  aplicarAngulos(POSTURA_INICIAL);

  return refs;
}

/**
 * Cambia la herramienta visible del efector final.
 * @param {"marcador"|"ventosa"|"garra"} tipo
 */
export function aplicarAccesorio(tipo) {
  if (!refs) montarDobot();
  const herramientas = refs.herramientas || {};
  for (const [nombre, grupo] of Object.entries(herramientas)) {
    grupo.visible = nombre === tipo;
  }
  return tipo;
}

export function aplicarAngulos(ang) {
  if (!refs) montarDobot();

  const d2r = THREE.MathUtils.degToRad;
  const a = clampAngulos(ang);

  // J1: yaw. En Three.js +Y es hacia arriba, así que rotation.y
  // positivo gira +X hacia −Z_three = +Y_Dobot (izquierda).
  refs.j1.rotation.y = d2r(a.base);

  // Direcciones absolutas de los eslabones (desde +X, CCW):
  const alpha2 = 90 - a.hombro; // J2=0 → brazo vertical
  const alpha3 = -a.codo; //      J3=0 → antebrazo horizontal

  refs.j2.rotation.z = d2r(alpha2);
  refs.j3.rotation.z = d2r(alpha3 - alpha2);

  // PARALELOGRAMO: el cabezal compensa el pitch absoluto del
  // antebrazo y queda nivelado (horizontal); la herramienta
  // (pitch fijo −90° en bloqueMuneca) apunta siempre a la mesa.
  refs.cabezal.rotation.z = d2r(-alpha3);

  // J4: roll puro sobre el eje vertical de la herramienta.
  refs.j4.rotation.y = d2r(a.muneca);

  return a;
}

/* ============================================================
   CINEMÁTICA INVERSA (IK)
   moverACoordenadas(x, y, z, r) — delega en ../kinematics.js,
   la misma IK que usan el laboratorio MATLAB y la lección.
   Si el punto es inalcanzable o viola los topes articulares,
   NO mueve el robot (como el controlador real) y devuelve
   { ok:false, error }.
   ============================================================ */

export function moverACoordenadas(x, y, z, r = 0) {
  if (!refs) montarDobot();

  const solucion = cartesianoAAngulos(x, y, z, r);

  if (!solucion.ok) {
    console.warn(`⚠ PTP rechazado (${x}, ${y}, ${z}): ${solucion.error}`);
    return solucion;
  }

  const aplicados = aplicarAngulos(solucion.angulos);

  return {
    ok: true,
    angulos: aplicados,
    // Compatibilidad con la interfaz anterior:
    theta1: aplicados.base.toFixed(1),
    theta2: aplicados.hombro.toFixed(1),
    theta3: aplicados.codo.toFixed(1),
    theta4: aplicados.muneca.toFixed(1),
  };
}

/* ============================================================
   POSE DEL EFECTOR (FK, para la interfaz)
   ============================================================ */

export function obtenerPose() {
  if (!refs) montarDobot();

  refs.efector.updateWorldMatrix(true, false);

  const pos = new THREE.Vector3();

  refs.efector.getWorldPosition(pos);

  // Three.js usa Y como altura, pero la convención didáctica del
  // Dobot (y la de moverACoordenadas) es Z = altura:
  //   Dobot X = frente   → three X
  //   Dobot Y = lateral  → three −Z (three.z = −Dobot.Y)
  //   Dobot Z = altura   → three Y
  return {
    x: +pos.x.toFixed(1),

    y: +(-pos.z).toFixed(1),

    z: +pos.y.toFixed(1),
  };
}

/* ============================================================
   ESCENA Z-UP (opcional)
   Si tu escena usa Z como altura, monta el robot dentro de un
   grupo con rotation.x = -PI/2 y todos los cálculos siguen
   funcionando sin cambios (las coordenadas de IK son locales).
   ============================================================ */

export const CONFIG = {
  EJE_ALTURA: "y", // cambiar montaje si tu escena es Z-up
};
