import { getScene } from "./state.js";
import { profiler, profileRender, profileUpdate } from "./profiler.js";

let lastTime = 0;
let fpsCounter = null;
let frameCount = 0;
let lastFpsUpdate = 0;
let currentFps = 0;

// FPS tracking variables - measure actual frame processing time
let processedFrames = 0;
let lastFpsCheckTime = performance.now();
let totalFrameTime = 0;
let frameTimes = [];
let lastFrameEndTime = 0;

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

function updateFpsDisplay() {
  const now = performance.now();
  const timeSinceLastCheck = now - lastFpsCheckTime;
  
  // Update FPS display every 500ms (more responsive)
  if (timeSinceLastCheck >= 500) {
    // Calculate actual FPS based on frames processed in that time
    currentFps = Math.round((processedFrames * 1000) / timeSinceLastCheck);
    
    if (fpsCounter) {
      // Show frame timing info
      let avgFrameTime = 0;
      if (frameTimes.length > 0) {
        avgFrameTime = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      }
      
      const dropIndicator = totalFrameDrops > 0 ? ` [${totalFrameDrops} drops]` : '';
      const timingInfo = avgFrameTime > 0 ? ` (${avgFrameTime.toFixed(1)}ms)` : '';
      fpsCounter.textContent = `${currentFps} FPS${timingInfo}${dropIndicator}`;
      
      // Add color coding for performance
      fpsCounter.className = 'fps-counter';
      if (currentFps < 50) {
        fpsCounter.classList.add('fps-critical');
      } else if (currentFps < 58) {
        fpsCounter.classList.add('fps-warning');
      } else {
        fpsCounter.classList.add('fps-good');
      }
      
      console.log(`[Performance] FPS: ${currentFps}, Avg frame time: ${avgFrameTime.toFixed(2)}ms, Drops: ${totalFrameDrops}`);
    }
    
    // Reset counters
    lastFpsCheckTime = now;
    processedFrames = 0;
    frameTimes = [];
  }
}

function gameLoop(timestamp) {
  const frameStartTime = performance.now();
  
  // Cancel previous frame if we're running behind
  if (lastFrameId) {
    cancelAnimationFrame(lastFrameId);
  }
  
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  
  const scene = getScene();
  if (scene) {
    try {
      // Profile scene update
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
      
      // Profile scene render
      if (scene.render) {
        const renderStart = performance.now();
        const timeRemaining = FRAME_TIME_BUDGET - (renderStart - frameStartTime);
        
        if (timeRemaining > 2) { // At least 2ms remaining
          profileRender(() => {
            scene.render();
          });
        }
      }
    } catch (err) {
      console.error('[Render] Scene error:', err);
    }
  }

  // Calculate actual frame processing time
  const frameEndTime = performance.now();
  const frameProcessingTime = frameEndTime - frameStartTime;
  
  // Track frame times for performance monitoring
  if (frameProcessingTime > 0) {
    frameTimes.push(frameProcessingTime);
    if (frameTimes.length > 60) {
      frameTimes.shift();
    }
    
    // Check for frame drops
    if (frameProcessingTime > frameDropThreshold) {
      totalFrameDrops++;
      consecutiveSlowFrames++;
    } else {
      consecutiveSlowFrames = Math.max(0, consecutiveSlowFrames - 1);
    }
  }
  
  // Count this as a processed frame
  processedFrames++;
  frameCount++;
  
  // Update FPS display regularly
  updateFpsDisplay();
  
  // Track memory periodically
  if (frameCount % 60 === 0) {
    profiler.trackMemory(timestamp);
  }
  
  // Performance monitoring
  if (frameCount % PERFORMANCE_CHECK_INTERVAL === 0) {
    checkPerformanceMode();
  }

  // Schedule next frame with rate limiting
  scheduleNextFrame(frameEndTime);
}

function scheduleNextFrame(frameEndTime) {
  const frameDuration = frameEndTime ? frameEndTime - lastFrameEndTime : 0;
  lastFrameEndTime = frameEndTime || performance.now();
  
  // Always request next frame immediately to maintain 60 FPS
  // requestAnimationFrame is designed to maintain optimal frame rate
  lastFrameId = requestAnimationFrame(gameLoop);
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
