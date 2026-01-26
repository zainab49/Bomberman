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

// Frame rate limiting
const TARGET_FPS = 60;
const FRAME_TIME_BUDGET = 1000 / TARGET_FPS; // 16.67ms budget per frame
let frameStartTime = 0;
let lastFrameId = 0;

// Performance optimization flags
let isLowPerformanceMode = false;
let consecutiveLowFpsFrames = 0;
const LOW_FPS_THRESHOLD = 45;
const PERFORMANCE_CHECK_INTERVAL = 120; // frames (every 2 seconds at 60fps)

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
  frameStartTime = performance.now();
  
  // Cancel previous frame if we're running behind
  if (lastFrameId) {
    cancelAnimationFrame(lastFrameId);
  }
  
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  
  // Update FPS counter and track memory
  if (frameCount % 4 === 0) {updateFpsDisplay(timestamp);}
  if (frameCount % 60 === 0) {profiler.trackMemory(timestamp);}
  
  // Performance monitoring
  if (frameCount % PERFORMANCE_CHECK_INTERVAL === 0) {
    checkPerformanceMode();
  }

  const scene = getScene();
  if (scene) {
    try {
      // Profile scene update with timeout protection
      if (scene.update) {
        profileUpdate(() => {
          const updateStart = performance.now();
          scene.update(dt);
          const updateTime = performance.now() - updateStart;
          
          // Warn if update takes too long
          if (updateTime > 20) {
            console.warn(`[Performance] Slow scene update: ${updateTime.toFixed(2)}ms`);
          }
        });
      }
      
      // Profile scene render with budget checking
      if (scene.render) {
        const renderStart = performance.now();
        const timeRemaining = FRAME_TIME_BUDGET - (renderStart - frameStartTime);
        
        if (timeRemaining > 2) { // At least 2ms remaining
          profileRender(() => {
            scene.render();
          });
        } else {
          // Skip frame if we're over budget
          console.warn('[Performance] Skipping render - over frame budget');
        }
      }
    } catch (err) {
      console.error('[Render] Scene error:', err);
    }
  }

  // Schedule next frame with rate limiting
  scheduleNextFrame();
}

function scheduleNextFrame() {
  const frameEnd = performance.now();
  const frameDuration = frameEnd - frameStartTime;
  
  // Adaptive frame rate limiting based on performance
  let targetFrameTime = FRAME_TIME_BUDGET;
  
  // If we're consistently over budget, reduce target frame rate
  if (consecutiveSlowFrames > 30) {
    targetFrameTime = 1000 / 30; // 30 FPS
  } else if (consecutiveSlowFrames > 60) {
    targetFrameTime = 1000 / 15; // 15 FPS
  }
  
  // If frame was fast enough for target rate, schedule normally
  if (frameDuration < targetFrameTime) {
    lastFrameId = requestAnimationFrame(gameLoop);
  } else {
    // If frame took too long, add a small delay to prevent browser lock-up
    const delay = Math.min(10, frameDuration - targetFrameTime);
    setTimeout(() => {
      lastFrameId = requestAnimationFrame(gameLoop);
    }, delay);
  }
}

function checkPerformanceMode() {
  if (currentFps < LOW_FPS_THRESHOLD) {
    consecutiveLowFpsFrames++;
    
    if (consecutiveLowFpsFrames >= 3 && !isLowPerformanceMode) {
      enableLowPerformanceMode();
    }
  } else {
    consecutiveLowFpsFrames = Math.max(0, consecutiveLowFpsFrames - 1);
    
    if (consecutiveLowFpsFrames === 0 && isLowPerformanceMode) {
      disableLowPerformanceMode();
    }
  }
}

function enableLowPerformanceMode() {
  isLowPerformanceMode = true;
  console.warn('[Performance] Enabling low performance mode');
  
  // Add performance hints to document
  document.documentElement.classList.add('low-performance-mode');
  
  // Reduce update frequency for non-critical elements
  const scene = getScene();
  if (scene && scene.setLowPerformanceMode) {
    scene.setLowPerformanceMode(true);
  }
}

function disableLowPerformanceMode() {
  isLowPerformanceMode = false;
  console.log('[Performance] Disabling low performance mode');
  
  document.documentElement.classList.remove('low-performance-mode');
  
  const scene = getScene();
  if (scene && scene.setLowPerformanceMode) {
    scene.setLowPerformanceMode(false);
  }
}

export function startLoop() {
  lastTime = performance.now();
  createFpsCounter();
  createFrameDropAlert();
  lastFrameId = requestAnimationFrame(gameLoop);
}

export function getFPS() {
  return currentFps;
}

export function getFrameDropStats() {
  return {
    totalDrops: totalFrameDrops,
    consecutiveSlowFrames,
    currentFps,
    isLowPerformanceMode
  };
}

export function isInLowPerformanceMode() {
  return isLowPerformanceMode;
}

export function forcePerformanceMode(enabled) {
  if (enabled && !isLowPerformanceMode) {
    enableLowPerformanceMode();
  } else if (!enabled && isLowPerformanceMode) {
    disableLowPerformanceMode();
  }
}

export function resetFrameDropStats() {
  totalFrameDrops = 0;
  frameDrops = 0;
  consecutiveSlowFrames = 0;
  consecutiveLowFpsFrames = 0;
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
