import { getScene } from "./state.js";

let lastTime = 0;
let fpsCounter = null;
let frameCount = 0;
let lastFpsUpdate = 0;
let currentFps = 0;

// FPS tracking variables
let frameTimes = [];
let lastFrameTime = 0;

function createFpsCounter() {
  if (fpsCounter) return;
  
  fpsCounter = document.createElement('div');
  fpsCounter.id = 'fps-counter';
  fpsCounter.className = 'fps-counter';
  fpsCounter.textContent = '60 FPS';
  document.body.appendChild(fpsCounter);
}

function updateFpsDisplay(timestamp) {
  frameCount++;
  
  // Store frame time
  if (lastFrameTime) {
    const frameTime = timestamp - lastFrameTime;
    frameTimes.push(frameTime);
    
    // Keep only last 60 frame times (1 second at 60fps)
    if (frameTimes.length > 60) {
      frameTimes.shift();
    }
  }
  lastFrameTime = timestamp;
  
  // Update FPS display every 250ms
  if (timestamp - lastFpsUpdate >= 250) {
    if (frameTimes.length > 0) {
      const avgFrameTime = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      currentFps = Math.round(1000 / avgFrameTime);
    } else {
      currentFps = 60; // Default assumption
    }
    
    if (fpsCounter) {
      fpsCounter.textContent = `${currentFps} FPS`;
      
      // Add color coding for performance
      fpsCounter.className = 'fps-counter';
      if (currentFps < 30) {
        fpsCounter.classList.add('fps-critical');
      } else if (currentFps < 50) {
        fpsCounter.classList.add('fps-warning');
      } else {
        fpsCounter.classList.add('fps-good');
      }
    }
    
    lastFpsUpdate = timestamp;
  }
}

function gameLoop(timestamp) {
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  
  // Update FPS counter
  updateFpsDisplay(timestamp);

  const scene = getScene();
  if (scene) {
    if (scene.update) scene.update(dt);
    if (scene.render) scene.render();
  }

  requestAnimationFrame(gameLoop);
}

export function startLoop() {
  lastTime = performance.now();
  createFpsCounter();
  requestAnimationFrame(gameLoop);
}

export function getFPS() {
  return currentFps;
}

export function hideFpsCounter() {
  if (fpsCounter) {
    fpsCounter.style.display = 'none';
  }
}

export function showFpsCounter() {
  if (fpsCounter) {
    fpsCounter.style.display = 'block';
  }
}
