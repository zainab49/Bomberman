import { isKeyDown } from '../framework/input.js';
import { isWalkable } from './map.js';

export class Player {
  constructor(row = 1, col = 1, type = 'human') {
    // Player ID (for map compatibility with AIController)
    this.id = Math.random().toString(36).substr(2, 9);
    
    // Player type
    this.type = type; // 'human' or 'ai'
    
    // Grid position (fractional for smooth movement)
    this.row = row;
    this.col = col;
    this.rowPrecise = row;
    this.colPrecise = col;
    this.speedTilesPerSec = 3; // constant speed in tiles per second (slower)
    this.targetRow = null;
    this.targetCol = null;
    this.timeSinceLastMove = 0;
    
    // Input queuing for responsive movement
    this.queuedDirection = null; // Direction queued from player input
    this.lives = 3;          // Player starts with 3 lives
    this.isAlive = true;     // Track if player is currently alive
    this.respawnTimer = 0;   // Timer for respawn delay
    this.spawnRow = row;     // Remember spawn position
    this.spawnCol = col;     // Remember spawn position
    this.lastMoveDir = 'down';
    this.isMoving = false;
    
    // Power-up stats
    this.maxBombs = 1;       // How many bombs can be placed at once
    this.bombRange = 2;      // How far explosions reach
    this.bombCount = 0;      // Currently placed bombs
    this.speedBoosts = 0;    // Number of speed power-ups collected
    
    // Power-up timers (20 seconds each)
    this.powerupTimers = {
      bomb: 0,
      flame: 0,
      speed: 0
    };
    this.powerupDuration = 20; // 20 seconds
    
    // Base stats to reset to
    this.baseBombs = 1;
    this.baseRange = 2;
    this.baseSpeed = 3;
    
    // AI state (initialized by AIController)
    this.aiState = null;
  }

  isHuman() {
    return this.type === 'human';
  }

  isAI() {
    return this.type === 'ai';
  }

  update(dt, map, gameScene) {
    // Update powerup timers
    this.updatePowerupTimers(dt);
    
    // Handle respawn timer if player is dead
    if (!this.isAlive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.respawn();
      }
      return; // Don't process movement while dead
    }

    this.timeSinceLastMove += dt;
    
    // STEP 1: Read input and queue direction
    if (this.isHuman()) {
      // Human player: keyboard input
      if (isKeyDown('w')) {
        this.queuedDirection = 'up';
      } else if (isKeyDown('s')) {
        this.queuedDirection = 'down';
      } else if (isKeyDown('a')) {
        this.queuedDirection = 'left';
      } else if (isKeyDown('d')) {
        this.queuedDirection = 'right';
      } else {
        this.queuedDirection = null; // No input
      }
    } else if (this.isAI() && this.aiState && this.aiState.currentDirection) {
      // AI player: use AI controller decision
      this.queuedDirection = this.aiState.currentDirection;
    }

    // STEP 2: Try to start moving or continue with queued direction
    if (!this.targetRow && !this.targetCol && this.queuedDirection) {
      // No active target and we have a queued direction - try to set new target
      const targetCell = this._getTargetCell(this.queuedDirection);
      if (targetCell && isWalkable(map, targetCell.row, targetCell.col) && !gameScene.isBombAt(targetCell.row, targetCell.col)) {
        this.targetRow = targetCell.row;
        this.targetCol = targetCell.col;
        this.lastMoveDir = this.queuedDirection;
      }
    }

    // STEP 3: Smoothly move toward target if set
    if (this.targetRow !== null && this.targetCol !== null) {
      this.isMoving = true;
      const speed = this.speedTilesPerSec * dt; // tiles per frame
      
      if (this.targetRow !== this.rowPrecise) {
        const dir = this.targetRow > this.rowPrecise ? 1 : -1;
        const remaining = Math.abs(this.targetRow - this.rowPrecise);
        const step = Math.min(speed, remaining);
        this.rowPrecise += dir * step;
      } else if (this.targetCol !== this.colPrecise) {
        const dir = this.targetCol > this.colPrecise ? 1 : -1;
        const remaining = Math.abs(this.targetCol - this.colPrecise);
        const step = Math.min(speed, remaining);
        this.colPrecise += dir * step;
      }

      // STEP 4: Check if arrived at target
      if (Math.abs(this.rowPrecise - this.targetRow) < 0.0001 && Math.abs(this.colPrecise - this.targetCol) < 0.0001) {
        this.rowPrecise = this.targetRow;
        this.colPrecise = this.targetCol;
        this.row = this.targetRow;
        this.col = this.targetCol;
        this.targetRow = null;
        this.targetCol = null;
        // Queued input will be processed in next frame at STEP 2
      }
    } else {
      this.isMoving = false;
    }
  }

  /**
   * Get target cell for a given direction (grid-based)
   */
  _getTargetCell(direction) {
    let newRow = this.row;
    let newCol = this.col;

    if (direction === 'up') {
      newRow--;
    } else if (direction === 'down') {
      newRow++;
    } else if (direction === 'left') {
      newCol--;
    } else if (direction === 'right') {
      newCol++;
    }

    return { row: newRow, col: newCol };
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }

  getPrecisePosition() {
    return { row: this.rowPrecise, col: this.colPrecise };
  }

  getDirection() {
    return this.lastMoveDir;
  }

  getIsMoving() {
    return this.isMoving;
  }

  takeDamage() {
    if (!this.isAlive) return; // Already dead
    
    this.lives--;
    console.log(`Player hit! Lives remaining: ${this.lives}`);
    
    if (this.lives > 0) {
      // Player dies but has lives left - start respawn process
      this.isAlive = false;
      this.respawnTimer = 2.0; // 2 second respawn delay
      // Immediately reposition to spawn and show dead visual
      this.rowPrecise = this.spawnRow;
      this.colPrecise = this.spawnCol;
      this.row = this.spawnRow;
      this.col = this.spawnCol;
      this.lastMoveDir = 'down';
      this.targetRow = null;
      this.targetCol = null;
    } else {
      // Game over for this player
      console.log("Game Over!");
      this.isAlive = false;
    }
  }

  respawn() {
    if (this.lives <= 0) return; // Can't respawn if no lives left
    
    this.isAlive = true;
    this.row = this.spawnRow;
    this.col = this.spawnCol;
    this.rowPrecise = this.spawnRow;
    this.colPrecise = this.spawnCol;
    this.lastMoveDir = 'down';
    this.queuedDirection = null;
    this.targetRow = null;
    this.targetCol = null;
    console.log(`Player respawned! Lives: ${this.lives}`);
  }

  isDead() {
    return this.lives <= 0;
  }

  collectPowerup(type) {
    // Reset timer for this powerup type
    this.powerupTimers[type] = this.powerupDuration;
    
    // Apply the powerup effect
    this.applyPowerupEffects();
    
    console.log(`${type.charAt(0).toUpperCase() + type.slice(1)} power-up collected! Duration: ${this.powerupDuration}s`);
  }
  
  updatePowerupTimers(dt) {
    let anyTimerChanged = false;
    
    for (let type in this.powerupTimers) {
      if (this.powerupTimers[type] > 0) {
        this.powerupTimers[type] -= dt;
        if (this.powerupTimers[type] <= 0) {
          this.powerupTimers[type] = 0;
          anyTimerChanged = true;
          console.log(`${type.charAt(0).toUpperCase() + type.slice(1)} power-up expired!`);
        }
      }
    }
    
    // Reapply all active powerup effects
    if (anyTimerChanged) {
      this.applyPowerupEffects();
    }
  }
  
  applyPowerupEffects() {
    // Reset to base stats
    this.maxBombs = this.baseBombs;
    this.bombRange = this.baseRange;
    this.speedTilesPerSec = this.baseSpeed;
    this.speedBoosts = 0;
    
    // Apply active powerup effects
    if (this.powerupTimers.bomb > 0) {
      this.maxBombs++;
    }
    
    if (this.powerupTimers.flame > 0) {
      this.bombRange++;
    }
    
    if (this.powerupTimers.speed > 0) {
      this.speedBoosts = 1;
      this.speedTilesPerSec = Math.min(5, this.baseSpeed + 0.5);
    }
  }

  canPlaceBomb() {
    return this.bombCount < this.maxBombs;
  }

  placeBomb() {
    if (this.canPlaceBomb()) {
      this.bombCount++;
      return true;
    }
    return false;
  }

  removeBomb() {
    if (this.bombCount > 0) {
      this.bombCount--;
    }
  }
}
