import { isKeyDown, isKeyJustPressed } from '../framework/input.js';
import { isWalkable } from './map.js';

export class Player {
  constructor(row = 1, col = 1) {
    this.row = row;
    this.col = col;
    this.moveDelay = 0.2;    // increased delay to see if it helps
    this.timeSinceLastMove = 0;
    this.lastBombPos = null;
  }

  update(dt, map, gameScene) {
    this.timeSinceLastMove += dt;
    
    // Only allow movement if enough time has passed
    if (this.timeSinceLastMove < this.moveDelay) {
      return;
    }

    let newRow = this.row;
    let newCol = this.col;

    // Simple input checking - one direction only
    if (isKeyDown('ArrowUp')) {
      newRow--;
    } else if (isKeyDown('ArrowDown')) {
      newRow++;
    } else if (isKeyDown('ArrowLeft')) {
      newCol--;
    } else if (isKeyDown('ArrowRight')) {
      newCol++;
    } else {
      // No input detected, don't move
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
}