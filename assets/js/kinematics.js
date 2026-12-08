/* ============================================================
   CINEMÁTICA DEL DOBOT MAGICIAN LITE (módulo puro, sin Three.js)

   Fuente de verdad única para: visor 3D, laboratorio MATLAB,
   sliders, lección de cinemática y pruebas. Si cambias un signo
   o un límite, cámbialo aquí y todo el sistema se mantiene
   consistente.

   DATOS OFICIALES DEL MODELO (ficha Dobot, Magician Lite):
   - Alcance máximo: 340 mm
   - Eslabón trasero / antebrazo: 150 mm / 150 mm
   - Eje 1 (base):        -135° … +135°
   - Eje 2 (brazo trasero): -5° …  +80°
   - Eje 3 (antebrazo):     -10° … +85°
   - Eje 4 (herramienta):  -145° … +145°

   CONVENCIÓN DE ÁNGULOS QUE MUESTRA DOBOTLAB (la misma que
   usa el firmware y que reproducen los modelos publicados
   del Magician, p. ej. Malla & Shanmugavel 2024):
   - J1: yaw de la base. 0 = apuntando a +X (frente).
   - J2: 0 = brazo trasero VERTICAL. Positivo = se inclina
     hacia adelante (+X). Dirección absoluta del eslabón:
     α2 = 90° − J2 (medida desde +X, hacia arriba).
   - J3: 0 = antebrazo HORIZONTAL hacia adelante. Positivo =
     baja (pitch hacia abajo). Dirección absoluta:
     α3 = −J3.
     Ojo: por el paralelogramo mecánico, α3 NO depende de J2:
     el firmware controla la orientación absoluta del
     antebrazo/cabezal. En el modelo 3D anidado eso se traduce
     en rotación relativa del codo = α3 − α2, y el cabezal se
     compensa con −α3 para quedar nivelado (herramienta
     vertical), igual que el robot real.
   - J4: roll de la herramienta alrededor de su eje vertical
     (hacia abajo). En coordenadas Dobot es el ángulo R.

   SISTEMA DE COORDENADAS (el que ve el estudiante):
   - X: frente · Y: lateral (izquierda) · Z: altura (sobre la mesa)
   - El hombro (eje J2) está a ALTURA_HOMBRO sobre la mesa.
   - El punto efector del visor es el origen de J4 (muñeca),
     desplazado desde el fin del antebrazo por el cabezal:
     +22 mm radiales y −4 mm verticales (geometría del modelo 3D).

   FK (plano vertical, θ1 aparte):
     ρ  = L1·sen(J2) + L2·cos(J3) + 22
     z  = ALTURA_HOMBRO + L1·cos(J2) − L2·sen(J3) − 4
   ============================================================ */

export const DIMENSIONES = {
  L1: 150, // hombro → codo (brazo trasero)
  L2: 150, // codo → fin del antebrazo (cabezal)
  ALTURA_HOMBRO: 107, // suelo → eje J2
  OFFSET_RADIAL: 22, // fin del antebrazo → origen J4 (eje del cabezal)
  OFFSET_VERTICAL: -4, // ...en vertical (hacia abajo)
};

export const LIMITES = {
  base: [-135, 135],
  hombro: [-5, 80],
  codo: [-10, 85],
  muneca: [-145, 145],
};

/* Postura de trabajo inicial: codo alto, antebrazo bajando
   hacia adelante, herramienta vertical sobre la mesa. */
export const POSTURA_INICIAL = {
  base: 0,
  hombro: 20,
  codo: 55,
  muneca: 0,
};

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

/** Normaliza un ángulo en grados a [-180, 180]. */
export function normalizarGrados(deg) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  return d;
}

/** Limita los 4 ángulos de Dobot a los topes mecánicos del Lite. */
export function clampAngulos(ang) {
  return {
    base: clamp(ang.base ?? 0, LIMITES.base),
    hombro: clamp(ang.hombro ?? 0, LIMITES.hombro),
    codo: clamp(ang.codo ?? 0, LIMITES.codo),
    muneca: clamp(ang.muneca ?? 0, LIMITES.muneca),
  };
}

/**
 * CINEMÁTICA DIRECTA: ángulos Dobot → punto efector (J4) en mm.
 * @param {{base,hombro,codo,muneca}} ang en grados (convención Dobot)
 * @returns {{x,y,z}} posición en coordenadas Dobot (Z = altura)
 */
export function angulosACartesiano(ang) {
  const a = clampAngulos(ang);
  const t1 = a.base * DEG2RAD;
  const j2 = a.hombro * DEG2RAD;
  const j3 = a.codo * DEG2RAD;
  const { L1, L2, ALTURA_HOMBRO, OFFSET_RADIAL, OFFSET_VERTICAL } =
    DIMENSIONES;

  const rho =
    L1 * Math.sin(j2) + L2 * Math.cos(j3) + OFFSET_RADIAL;
  const zRel =
    L1 * Math.cos(j2) - L2 * Math.sin(j3) + OFFSET_VERTICAL;

  return {
    x: +(rho * Math.cos(t1)).toFixed(3),
    y: +(rho * Math.sin(t1)).toFixed(3),
    z: +(ALTURA_HOMBRO + zRel).toFixed(3),
  };
}

function dentroDeLimites(a) {
  return (
    a.base >= LIMITES.base[0] && a.base <= LIMITES.base[1] &&
    a.hombro >= LIMITES.hombro[0] && a.hombro <= LIMITES.hombro[1] &&
    a.codo >= LIMITES.codo[0] && a.codo <= LIMITES.codo[1] &&
    a.muneca >= LIMITES.muneca[0] && a.muneca <= LIMITES.muneca[1]
  );
}

/**
 * CINEMÁTICA INVERSA: punto efector (mm) → ángulos Dobot.
 * Resuelve el triángulo hombro–codo–fin del antebrazo y elige
 * la configuración de codo alto (la del robot real), validando
 * contra los topes mecánicos oficiales.
 *
 * @returns {{ok:true, angulos:{base,hombro,codo,muneca}} |
 *           {ok:false, error:string, angulos?:object}}
 */
export function cartesianoAAngulos(x, y, z, r = 0) {
  const { L1, L2, ALTURA_HOMBRO, OFFSET_RADIAL, OFFSET_VERTICAL } =
    DIMENSIONES;

  const theta1 = Math.atan2(y, x) * RAD2DEG;
  const rho = Math.hypot(x, y);

  // Objetivo referido al fin del antebrazo (se descuenta el cabezal)
  const rho2 = rho - OFFSET_RADIAL;
  const z2 = z - ALTURA_HOMBRO - OFFSET_VERTICAL;
  const d = Math.hypot(rho2, z2);

  if (d > L1 + L2 || d < 1e-9) {
    return {
      ok: false,
      error: d > L1 + L2 ? "fuera_de_alcance" : "singular",
      detalle: `distancia hombro→antebrazo ${d.toFixed(1)} mm (máx ${L1 + L2})`,
    };
  }

  const phi = Math.atan2(z2, rho2);
  const cosBeta = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d);
  const beta = Math.acos(clamp(cosBeta, [-1, 1]));

  // Rama preferida del Lite: codo alto (α2 = φ + β).
  // Si los topes la rechazan, se prueba la rama baja.
  for (const signo of [1, -1]) {
    const alpha2 = phi + signo * beta;
    const elbowRho = L1 * Math.cos(alpha2);
    const elbowZ = L1 * Math.sin(alpha2);
    const alpha3 = Math.atan2(z2 - elbowZ, rho2 - elbowRho);

    const angulos = {
      base: +(normalizarGrados(theta1)).toFixed(2),
      hombro: +(90 - alpha2 * RAD2DEG).toFixed(2),
      codo: +(-alpha3 * RAD2DEG).toFixed(2),
      muneca: +(normalizarGrados(r)).toFixed(2),
    };

    if (dentroDeLimites(angulos)) {
      return { ok: true, angulos };
    }
  }

  return {
    ok: false,
    error: "fuera_de_rango_articular",
    detalle:
      "El punto exige ángulos fuera de los topes del Magician Lite " +
      `(J1 ±135°, J2 −5°…80°, J3 −10°…85°, J4 ±145°)`,
  };
}
