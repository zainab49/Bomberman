import { getScene } from "./state.js";
import { profiler, profileRender, profileUpdate } from "./profiler.js";

let lastTime = 0;
let fpsCounter = null;
let frameCount = 0;
let lastFpsUpdate = 0;
let currentFps = 0;

// FPS tracking variables
let frameTimes = [];
let lastFrameTime = 0;

// Frame drop detection variables
let frameDropAlert = null;
let frameDrops = 0;
let consecutiveSlowFrames = 0;
let lastFrameDropAlert = 0;
let totalFrameDrops = 0;
let frameDropThreshold = 33.33; // 30 FPS threshold (33.33ms per frame)
let severeDropThreshold = 50; // 20 FPS threshold (50ms per frame)
let maxConsecutiveSlowFrames = 3;

function createFpsCounter() {
  if (fpsCounter) return;
  
  fpsCounter = document.createElement('div');
  fpsCounter.id = 'fps-counter';
  fpsCounter.className = 'fps-counter';
  fpsCounter.textContent = '60 FPS';
  document.body.appendChild(fpsCounter);
}

function createFrameDropAlert() {
  if (frameDropAlert) return;
  
  frameDropAlert = document.createElement('div');
  frameDropAlert.id = 'frame-drop-alert';
  frameDropAlert.className = 'frame-drop-alert hidden';
  frameDropAlert.innerHTML = `
    <div class="alert-icon">⚠️</div>
    <div class="alert-text">
      <strong>Frame Drop Detected!</strong>
      <div class="alert-details">Performance issue detected</div>
    </div>
  `;
  document.body.appendChild(frameDropAlert);
}

function showFrameDropAlert(severity, details) {
  if (!frameDropAlert) createFrameDropAlert();
  
  const alertText = frameDropAlert.querySelector('.alert-text strong');
  const alertDetails = frameDropAlert.querySelector('.alert-details');
  
  frameDropAlert.className = `frame-drop-alert ${severity}`;
  
  if (severity === 'severe') {
    alertText.textContent = 'Severe Frame Drops!';
    alertDetails.textContent = details;
  } else {
    alertText.textContent = 'Frame Drop Detected!';
    alertDetails.textContent = details;
  }
  
  // Auto-hide after 3 seconds
  setTimeout(() => {
    if (frameDropAlert) {
      frameDropAlert.classList.add('hidden');
    }
  }, 3000);
}

function detectFrameDrops(frameTime, timestamp) {
  // Check for individual frame drops
  if (frameTime > frameDropThreshold) {
    frameDrops++;
    totalFrameDrops++;
    consecutiveSlowFrames++;
    
    // Severe frame drop (>50ms = <20 FPS)
    if (frameTime > severeDropThreshold) {
      const fps = Math.round(1000 / frameTime);
      showFrameDropAlert('severe', `Frame took ${frameTime.toFixed(1)}ms (${fps} FPS)`);
      console.warn(`[Performance] Severe frame drop: ${frameTime.toFixed(1)}ms (${fps} FPS)`);
    }
    // Multiple consecutive frame drops
    else if (consecutiveSlowFrames >= maxConsecutiveSlowFrames && timestamp - lastFrameDropAlert > 2000) {
      showFrameDropAlert('warning', `${consecutiveSlowFrames} consecutive slow frames`);
      console.warn(`[Performance] ${consecutiveSlowFrames} consecutive slow frames detected`);
      lastFrameDropAlert = timestamp;
    }
  } else {
    // Reset consecutive counter on good frame
    if (frameTime < frameDropThreshold * 0.8) { // 80% of threshold to prevent flickering
      consecutiveSlowFrames = 0;
    }
  }
  
  // Log performance summary every 10 seconds
  if (timestamp % 10000 < 16.67) { // roughly every 10 seconds
    if (totalFrameDrops > 0) {
      console.info(`[Performance Summary] Total frame drops: ${totalFrameDrops}, Current FPS: ${currentFps}`);
    }
  }
}

function updateFpsDisplay(timestamp) {
  frameCount++;
  
  // Store frame time and detect drops
  if (lastFrameTime) {
    const frameTime = timestamp - lastFrameTime;
    frameTimes.push(frameTime);
    
    // Detect frame drops
    detectFrameDrops(frameTime, timestamp);
    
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
      // Add frame drop count to display
      const dropIndicator = totalFrameDrops > 0 ? ` (${totalFrameDrops} drops)` : '';
      fpsCounter.textContent = `${currentFps} FPS${dropIndicator}`;
      
      // Add color coding for performance
      fpsCounter.className = 'fps-counter';
      if (currentFps < 30 || consecutiveSlowFrames > 0) {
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
  
  // Update FPS counter and track memory
  updateFpsDisplay(timestamp);
  profiler.trackMemory(timestamp);

  const scene = getScene();
  if (scene) {
    // Profile scene update
    if (scene.update) {
      profileUpdate(() => scene.update(dt));
    }
    
    // Profile scene render
    if (scene.render) {
      profileRender(() => scene.render());
    }
  }

  requestAnimationFrame(gameLoop);
}

export function startLoop() {
  lastTime = performance.now();
  createFpsCounter();
  createFrameDropAlert();
  requestAnimationFrame(gameLoop);
}

export function getFPS() {
  return currentFps;
}

export function getFrameDropStats() {
  return {
    totalDrops: totalFrameDrops,
    consecutiveSlowFrames,
    currentFps
  };
}

export function resetFrameDropStats() {
  totalFrameDrops = 0;
  frameDrops = 0;
  consecutiveSlowFrames = 0;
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
