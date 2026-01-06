import { isKeyDown } from '../framework/input.js';
import { isWalkable } from './map.js';

export class Player {
  constructor(row = 1, col = 1) {
    this.row = row;
    this.col = col;
    this.moveDelay = 0.2;    // increased delay to see if it helps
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

    // Simple input checking - one direction only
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
    } else {
      // No input detected, don't move
      this.isMoving = false;
      return;
    }
    this.isMoving = attemptedMove;

    // Only allow movement if enough time has passed
    if (this.timeSinceLastMove < this.moveDelay) {
      return;
    }

    // Try to move
    if (isWalkable(map, newRow, newCol) && !gameScene.isBombAt(newRow, newCol)) {
      this.row = newRow;
      this.col = newCol;
      this.timeSinceLastMove = 0; // Reset timer only on successful move
      
      // Clear lastBombPos if we've moved away
      if (this.lastBombPos && 
          (this.lastBombPos.row !== newRow || this.lastBombPos.col !== newCol)) {
        this.lastBombPos = null;
      }
    }
  }

  getPosition() {
    return { row: this.row, col: this.col };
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
    this.lastBombPos = null;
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
        this.moveDelay = Math.max(0.1, 0.2 - (this.speedBoosts * 0.03)); // Faster movement
        console.log(`Speed power-up! Speed level: ${this.speedBoosts}`);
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
