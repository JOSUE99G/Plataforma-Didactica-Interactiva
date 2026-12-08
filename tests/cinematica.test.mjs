// Pruebas de la cinemática del Magician Lite (assets/js/kinematics.js)
// Corre:  node tests/cinematica.test.mjs
// Verifica: FK/IK consistentes, ejemplo de la lección (X200,Z150),
// límites oficiales y rechazo de puntos imposibles.
import assert from "node:assert/strict";
import {
  LIMITES,
  clampAngulos,
  angulosACartesiano,
  cartesianoAAngulos,
} from "../assets/js/kinematics.js";

let pasados = 0;
function test(nombre, fn) {
  fn();
  pasados++;
  console.log(`✅ ${nombre}`);
}
const cerca = (a, b, tol, msg) =>
  assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);

// 1) Límites oficiales de la ficha del Magician Lite
test("límites oficiales del Lite", () => {
  assert.deepEqual(LIMITES, {
    base: [-135, 135],
    hombro: [-5, 80],
    codo: [-10, 85],
    muneca: [-145, 145],
  });
});

// 2) Ejemplo de la lección: X=200, Y=0, Z=150 → J2≈23.1, J3≈37.4
test("IK del ejemplo X200/Z150 da J2≈23.1 y J3≈37.4", () => {
  const r = cartesianoAAngulos(200, 0, 150, 0);
  assert.equal(r.ok, true, JSON.stringify(r));
  cerca(r.angulos.base, 0, 0.2, "J1");
  cerca(r.angulos.hombro, 23.1, 0.3, "J2");
  cerca(r.angulos.codo, 37.4, 0.3, "J3");
});

// 3) FK(IK(punto)) = punto (ida y vuelta)
test("FK∘IK reproduce el punto objetivo", () => {
  const objetivos = [
    [200, 0, 150],
    [250, 0, 50],
    [180, 80, 80],
    [180, -80, 80],
    [150, 50, 100],
  ];
  for (const [x, y, z] of objetivos) {
    const r = cartesianoAAngulos(x, y, z, 10);
    assert.equal(r.ok, true, `IK(${x},${y},${z}): ${JSON.stringify(r)}`);
    const p = angulosACartesiano(r.angulos);
    cerca(p.x, x, 0.5, `X de (${x},${y},${z})`);
    cerca(p.y, y, 0.5, `Y de (${x},${y},${z})`);
    cerca(p.z, z, 0.5, `Z de (${x},${y},${z})`);
  }
});

// 4) FK: J1=90° apunta a +Y (lateral izquierda Dobot)
test("J1 positivo gira hacia +Y", () => {
  const p = angulosACartesiano({ base: 90, hombro: 20, codo: 55, muneca: 0 });
  assert.ok(p.y > 100, `Y debería ser positiva y grande: ${p.y}`);
  cerca(p.x, 0, 1, "X con J1=90");
});

// 5) FK: postura de trabajo por encima de la mesa y al frente
test("postura inicial sensata (frente, sobre la mesa)", () => {
  const p = angulosACartesiano({ base: 0, hombro: 20, codo: 55, muneca: 0 });
  assert.ok(p.x > 120 && p.x < 200, `X=${p.x}`);
  assert.ok(p.z > 80 && p.z < 160, `Z=${p.z}`);
});

// 6) Fuera de alcance geométrico (>300 mm hombro→antebrazo)
test("rechaza puntos fuera de alcance", () => {
  const r = cartesianoAAngulos(400, 0, 150, 0);
  assert.equal(r.ok, false);
  assert.equal(r.error, "fuera_de_alcance");
});

// 7) Dentro del alcance pero fuera de topes (J3 pediría >85°)
test("rechaza puntos que violan los topes articulares", () => {
  const r = cartesianoAAngulos(100, 50, 30, 0);
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.error, "fuera_de_rango_articular");
});

// 8) clamp a topes oficiales
test("clampAngulos aplica los topes del Lite", () => {
  const a = clampAngulos({ base: 200, hombro: -40, codo: 120, muneca: 190 });
  assert.deepEqual(a, { base: 135, hombro: -5, codo: 85, muneca: 145 });
});

console.log(`\n${pasados} pruebas de cinemática pasadas.`);
