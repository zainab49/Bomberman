import { getScene } from "./state.js";

let lastTime = 0;

function gameLoop(timestamp) {
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  const scene = getScene();
  if (scene) {
    if (scene.update) scene.update(dt);
    if (scene.render) scene.render();
  }

  requestAnimationFrame(gameLoop);
}

export function startLoop() {
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}
