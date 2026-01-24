/**
 * Performance Profiler for Bomberman DOM
 * Integrates with browser dev tools and provides custom performance measurements
 */

export class PerformanceProfiler {
  constructor() {
    this.isEnabled = false;
    this.marks = new Map();
    this.measurements = new Map();
    this.memoryTracker = new Map();
    this.customTimers = new Map();
    this.profileData = [];
    this.lastMemoryCheck = 0;
    this.memoryInterval = 1000; // Check memory every 1 second
    
    // Check if Performance API is available
    this.supportsPerformance = typeof performance !== 'undefined' && 
                              performance.mark && 
                              performance.measure;
    
    // Check if PerformanceObserver is available
    this.supportsObserver = typeof PerformanceObserver !== 'undefined';
    
    this.init();
  }

  init() {
    // Enable profiling in development mode
    this.isEnabled = window.location.hostname === 'localhost' || 
                     window.location.search.includes('profile=true');
    
    if (this.isEnabled) {
      console.log('[Profiler] Performance profiling enabled');
      this.setupPerformanceObserver();
      this.createProfilerUI();
    }
  }

  setupPerformanceObserver() {
    if (!this.supportsObserver) return;
    
    try {
      // Observe user timing measurements
      const userTimingObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.entryType === 'measure') {
            this.recordMeasurement(entry.name, entry.duration);
          }
        }
      });
      userTimingObserver.observe({ entryTypes: ['measure'] });
      
      // Observe navigation timing
      const navigationObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          console.log('[Profiler] Navigation timing:', entry);
        }
      });
      navigationObserver.observe({ entryTypes: ['navigation'] });
      
    } catch (err) {
      console.warn('[Profiler] PerformanceObserver setup failed:', err);
    }
  }

  createProfilerUI() {
    // Create toggle button
    const toggleButton = document.createElement('button');
    toggleButton.id = 'profiler-toggle';
    toggleButton.className = 'profiler-toggle';
    toggleButton.textContent = '📊';
    toggleButton.title = 'Toggle Performance Profiler';
    document.body.appendChild(toggleButton);
    
    // Create profiler panel
    const panel = document.createElement('div');
    panel.id = 'profiler-panel';
    panel.className = 'profiler-panel hidden';
    panel.innerHTML = `
      <div class="profiler-header">
        <h3>Performance Profiler</h3>
        <button class="profiler-close">×</button>
      </div>
      <div class="profiler-content">
        <div class="profiler-section">
          <h4>Frame Timing</h4>
          <div id="frame-timing-data"></div>
        </div>
        <div class="profiler-section">
          <h4>Memory Usage</h4>
          <div id="memory-data"></div>
        </div>
        <div class="profiler-section">
          <h4>Custom Measurements</h4>
          <div id="custom-measurements"></div>
        </div>
        <div class="profiler-actions">
          <button id="clear-profile-data">Clear Data</button>
          <button id="download-profile">Download Report</button>
        </div>
      </div>
    `;
    document.body.appendChild(panel);
    
    this.bindProfilerEvents(toggleButton, panel);
  }

  bindProfilerEvents(toggleButton, panel) {
    toggleButton.addEventListener('click', () => {
      panel.classList.toggle('hidden');
      this.updateProfilerData();
    });
    
    panel.querySelector('.profiler-close').addEventListener('click', () => {
      panel.classList.add('hidden');
    });
    
    panel.querySelector('#clear-profile-data').addEventListener('click', () => {
      this.clearData();
    });
    
    panel.querySelector('#download-profile').addEventListener('click', () => {
      this.downloadReport();
    });
  }

  // Start timing a specific operation
  startTiming(name) {
    if (!this.isEnabled) return;
    
    const markName = `${name}-start`;
    
    if (this.supportsPerformance) {
      performance.mark(markName);
    }
    
    this.customTimers.set(name, {
      startTime: performance.now(),
      markName
    });
  }

  // End timing and record measurement
  endTiming(name) {
    if (!this.isEnabled) return;
    
    const timer = this.customTimers.get(name);
    if (!timer) {
      console.warn(`[Profiler] No timer found for: ${name}`);
      return;
    }
    
    const endTime = performance.now();
    const duration = endTime - timer.startTime;
    
    if (this.supportsPerformance) {
      const endMarkName = `${name}-end`;
      performance.mark(endMarkName);
      performance.measure(name, timer.markName, endMarkName);
    }
    
    this.recordMeasurement(name, duration);
    this.customTimers.delete(name);
    
    return duration;
  }

  // Record a measurement
  recordMeasurement(name, duration) {
    if (!this.measurements.has(name)) {
      this.measurements.set(name, {
        count: 0,
        total: 0,
        average: 0,
        min: Infinity,
        max: 0,
        recent: []
      });
    }
    
    const measurement = this.measurements.get(name);
    measurement.count++;
    measurement.total += duration;
    measurement.average = measurement.total / measurement.count;
    measurement.min = Math.min(measurement.min, duration);
    measurement.max = Math.max(measurement.max, duration);
    
    // Keep recent measurements (last 10)
    measurement.recent.push(duration);
    if (measurement.recent.length > 10) {
      measurement.recent.shift();
    }
    
    // Log slow operations
    if (duration > 16.67) { // Slower than 60fps frame
      console.warn(`[Profiler] Slow operation detected: ${name} took ${duration.toFixed(2)}ms`);
    }
  }

  // Track memory usage
  trackMemory(timestamp = performance.now()) {
    if (!this.isEnabled || timestamp - this.lastMemoryCheck < this.memoryInterval) return;
    
    this.lastMemoryCheck = timestamp;
    
    if (performance.memory) {
      const memoryInfo = {
        timestamp,
        used: performance.memory.usedJSHeapSize,
        total: performance.memory.totalJSHeapSize,
        limit: performance.memory.jsHeapSizeLimit
      };
      
      this.memoryTracker.set(timestamp, memoryInfo);
      
      // Keep only last 60 memory samples (1 minute)
      if (this.memoryTracker.size > 60) {
        const oldestKey = this.memoryTracker.keys().next().value;
        this.memoryTracker.delete(oldestKey);
      }
    }
  }

  // Get current performance summary
  getPerformanceSummary() {
    return {
      measurements: Object.fromEntries(this.measurements),
      memoryUsage: Array.from(this.memoryTracker.values()).slice(-5), // Last 5 samples
      timestamp: performance.now()
    };
  }

  // Update profiler UI
  updateProfilerData() {
    const frameTimingEl = document.getElementById('frame-timing-data');
    const memoryEl = document.getElementById('memory-data');
    const measurementsEl = document.getElementById('custom-measurements');
    
    if (!frameTimingEl) return;
    
    // Frame timing data
    const renderMeasurement = this.measurements.get('render-frame');
    if (renderMeasurement) {
      frameTimingEl.innerHTML = `
        <div>Average: ${renderMeasurement.average.toFixed(2)}ms</div>
        <div>Min: ${renderMeasurement.min.toFixed(2)}ms</div>
        <div>Max: ${renderMeasurement.max.toFixed(2)}ms</div>
        <div>Count: ${renderMeasurement.count}</div>
      `;
    }
    
    // Memory data
    if (performance.memory) {
      const latest = Array.from(this.memoryTracker.values()).slice(-1)[0];
      if (latest) {
        memoryEl.innerHTML = `
          <div>Used: ${(latest.used / 1024 / 1024).toFixed(2)} MB</div>
          <div>Total: ${(latest.total / 1024 / 1024).toFixed(2)} MB</div>
          <div>Limit: ${(latest.limit / 1024 / 1024).toFixed(2)} MB</div>
        `;
      }
    }
    
    // Custom measurements
    let measurementsHTML = '';
    for (const [name, data] of this.measurements) {
      if (name !== 'render-frame') {
        measurementsHTML += `
          <div class="measurement-item">
            <strong>${name}</strong>: ${data.average.toFixed(2)}ms avg 
            (${data.count} calls, ${data.min.toFixed(2)}-${data.max.toFixed(2)}ms)
          </div>
        `;
      }
    }
    measurementsEl.innerHTML = measurementsHTML || '<div>No custom measurements</div>';
  }

  // Clear all profiling data
  clearData() {
    this.measurements.clear();
    this.memoryTracker.clear();
    this.profileData = [];
    
    if (this.supportsPerformance) {
      performance.clearMarks();
      performance.clearMeasures();
    }
    
    console.log('[Profiler] All profiling data cleared');
    this.updateProfilerData();
  }

  // Download performance report
  downloadReport() {
    const report = {
      timestamp: new Date().toISOString(),
      summary: this.getPerformanceSummary(),
      userAgent: navigator.userAgent,
      url: window.location.href
    };
    
    const blob = new Blob([JSON.stringify(report, null, 2)], { 
      type: 'application/json' 
    });
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bomberman-performance-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Enable/disable profiling
  setEnabled(enabled) {
    this.isEnabled = enabled;
    console.log(`[Profiler] Profiling ${enabled ? 'enabled' : 'disabled'}`);
  }
}

// Create global profiler instance
export const profiler = new PerformanceProfiler();

// Convenience functions for common game operations
export function profileGameLoop(callback) {
  profiler.startTiming('game-loop');
  const result = callback();
  profiler.endTiming('game-loop');
  return result;
}

export function profileRender(callback) {
  profiler.startTiming('render-frame');
  const result = callback();
  profiler.endTiming('render-frame');
  return result;
}

export function profileUpdate(callback) {
  profiler.startTiming('update-frame');
  const result = callback();
  profiler.endTiming('update-frame');
  return result;
}

export function profileNetworking(operation, callback) {
  profiler.startTiming(`network-${operation}`);
  const result = callback();
  profiler.endTiming(`network-${operation}`);
  return result;
}