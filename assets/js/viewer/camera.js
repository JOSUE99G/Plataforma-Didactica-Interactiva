import * as THREE from "../../three/build/three.module.min.js";

const viewer = document.getElementById("viewer3D");

const aspect = viewer.clientWidth / Math.max(viewer.clientHeight, 1);

export const camera = new THREE.PerspectiveCamera(45, aspect || 1, 0.1, 5000);

// Vista inicial alejada y apuntando al centro del robot
// (y≈100): antes la cámara quedaba muy cerca y recortaba la
// cabeza/codo superior. tools.encuadrarRobot() afina el tiro
// justo tras montar el robot, según el aspecto del lienzo.
camera.position.set(340, 270, 340);

camera.lookAt(0, 100, 0);

// Reajustar aspect cuando el contenedor cambie (rotación de móvil)
window.addEventListener("resize", () => {
  const w = viewer.clientWidth;

  const h = Math.max(viewer.clientHeight, 1);

  if (w > 0 && h > 0) {
    camera.aspect = w / h;

    camera.updateProjectionMatrix();
  }
});
