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
    this.lastBombPos = null;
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
    this.hasBombPush = false; // Can push bombs
    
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
    // Handle respawn timer if player is dead
    if (!this.isAlive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.respawn();
      }
      return; // Don't process movement while dead
    }

    this.timeSinceLastMove += dt;
    
    let newRow = this.row;
    let newCol = this.col;
    let attemptedMove = false;

    // Movement input and target selection (one direction only)
    if (!this.targetRow && !this.targetCol) {
      if (this.isHuman()) {
        // Human player: keyboard input
        if (isKeyDown('w')) {
          newRow--;
          attemptedMove = true;
          this.lastMoveDir = 'up';
        } else if (isKeyDown('s')) {
          newRow++;
          attemptedMove = true;
          this.lastMoveDir = 'down';
        } else if (isKeyDown('a')) {
          newCol--;
          attemptedMove = true;
          this.lastMoveDir = 'left';
        } else if (isKeyDown('d')) {
          newCol++;
          attemptedMove = true;
          this.lastMoveDir = 'right';
        }
      } else if (this.isAI() && this.aiState && this.aiState.currentDirection) {
        // AI player: use AI controller decision
        const direction = this.aiState.currentDirection;
        if (direction === 'up') {
          newRow--;
          this.lastMoveDir = 'up';
        } else if (direction === 'down') {
          newRow++;
          this.lastMoveDir = 'down';
        } else if (direction === 'left') {
          newCol--;
          this.lastMoveDir = 'left';
        } else if (direction === 'right') {
          newCol++;
          this.lastMoveDir = 'right';
        }
        attemptedMove = true;
      }

      if (attemptedMove) {
        if (isWalkable(map, newRow, newCol) && !gameScene.isBombAt(newRow, newCol)) {
          this.targetRow = newRow;
          this.targetCol = newCol;
        }
      }
    }

    // Smoothly move toward target if set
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

      // Arrived at target
      if (Math.abs(this.rowPrecise - this.targetRow) < 0.0001 && Math.abs(this.colPrecise - this.targetCol) < 0.0001) {
        this.rowPrecise = this.targetRow;
        this.colPrecise = this.targetCol;
        this.row = this.targetRow;
        this.col = this.targetCol;
        this.targetRow = null;
        this.targetCol = null;

        // Clear lastBombPos if we've moved away
        if (this.lastBombPos && (this.lastBombPos.row !== this.row || this.lastBombPos.col !== this.col)) {
          this.lastBombPos = null;
        }

        // Next tick will handle continuing movement if input remains
      }
    } else {
      this.isMoving = false;
    }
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
    this.lastBombPos = null;
    this.lastMoveDir = 'down';
    console.log(`Player respawned! Lives: ${this.lives}`);
  }

  isDead() {
    return this.lives <= 0;
  }

  collectPowerup(type) {
    switch(type) {
      case 'bomb':
        this.maxBombs++;
        console.log(`Bomb power-up! Max bombs: ${this.maxBombs}`);
        break;
      case 'flame':
        this.bombRange++;
        console.log(`Flame power-up! Bomb range: ${this.bombRange}`);
        break;
      case 'speed':
        this.speedBoosts++;
        // Increase smooth movement speed modestly, cap to avoid being too fast
        const base = 3;
        const increment = 0.5;
        this.speedTilesPerSec = Math.min(5, base + this.speedBoosts * increment);
        console.log(`Speed power-up! Speed tiles/sec: ${this.speedTilesPerSec}`);
        break;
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
