/* ============================================================
   API del robot virtual para el intérprete MATLAB
   Traduce comandos magician.* a ángulos del rig 3D del visor.
   La conversión cartesiano→ángulos es la de kinematics.js:
   la MISMA que usa el visor y la lección (L1=L2=150, hombro a
   107 mm, topes oficiales del Lite). Un ptp() inalcanzable o
   fuera de topes se rechaza sin mover el robot, como haría
   el controlador real.
   Modo sin 3D: solo registra el estado (consola).
   ============================================================ */

import {
  POSTURA_INICIAL,
  cartesianoAAngulos as ikDobot,
} from "../kinematics.js";

/* HOME del Lite en la convención Dobot (J2 desde la vertical,
   J3 desde la horizontal): postura de trabajo con codo alto. */
const HOME = { ...POSTURA_INICIAL, garra: 50 };

export class RobotVirtual {
  constructor() {
    this.pos = { ...HOME };

    this.conectado = false;

    this.rig = null; // rig 3D opcional (del visor)

    this.escena = null; // THREE.Scene opcional

    this.trazas = []; // historial de poses del efector

    this.onPose = null; // callback para actualizar UI
  }

  /**
   * Conecta el rig 3D (mismo rig del visor de articulaciones)
   * @param {Object} rigAPI - { aplicarAngulos, obtenerPoseEfector }
   */
  conectarRig(rigAPI) {
    this.rigAPI = rigAPI;

    this.conectado = true;
  }

  /**
   * Convierte (X,Y,Z,R) a ángulos con la IK real del Lite.
   * @returns {{ok:true, angulos} | {ok:false, error, detalle}}
   */
  cartesianoAAngulos(x, y, z, r = 0) {
    return ikDobot(x, y, z, r);
  }

  /* ---------------------------------------------------------
       Comandos que expone al intérprete
       --------------------------------------------------------- */

  async init() {
    this.conectado = true;

    this.pos = { ...HOME };

    this.aplicar();
  }

  async home() {
    this.pos = { ...HOME };

    this.aplicar();

    await this.animarEspera();
  }

  /**
   * Movimiento punto a punto: recibe (modo?, x, y, z, r?)
   * Acepta ambas firmas: ptp(x,y,z,r) o ptp(0,x,y,z,r)
   */
  async ptp(a, b, c, d, e) {
    let x, y, z, r;

    if (e !== undefined) {
      [x, y, z, r] = [b, c, d, e];
    } else {
      [x, y, z, r] = [a, b, c, d];
    }

    const solucion = this.cartesianoAAngulos(
      x || 0,
      y || 0,
      z || 0,
      r || 0,
    );

    if (!solucion.ok) {
      // Como el controlador real: no se mueve y se avisa.
      this.ultimoError = solucion;
      return solucion;
    }

    this.ultimoError = null;
    this.pos = { ...solucion.angulos, garra: this.pos.garra };

    this.registrarTraza(x || 0, y || 0, z || 0);

    this.aplicar();

    await this.animarEspera();

    return { ok: true, angulos: solucion.angulos };
  }

  async gripper(pct) {
    this.pos.garra = Math.max(0, Math.min(100, pct || 0));

    this.aplicar();
  }

  /* ---------------------------------------------------------
       Internos
       --------------------------------------------------------- */

    aplicar() {
    if (this.rigAPI) {
      this.rigAPI.aplicarAngulos(this.pos);
    }

    // Avisar a la UI (y al iframe del visor, vía matlab-app) de la nueva pose.
    // El robot que se anima es el del visor web (kinematics.js);
    // no hay ningún puente externo (CAD/puertos): la simulación
    // es autosuficiente en la plataforma.
    if (this.onPose) {
      this.onPose(this.pos);
    }
  }

  registrarTraza(x, y, z) {
    this.trazas.push({ x, y, z });

    if (this.trazas.length > 200) this.trazas.shift();
  }

  animarEspera() {
    // Pequeña pausa para que el movimiento se perciba en el 3D
    return new Promise((r) => setTimeout(r, 400));
  }
}
