let currentScene = null;

export function setScene(scene) {
  currentScene = scene;
  if (scene.init) scene.init();
}

export function getScene() {
  return currentScene;
}
