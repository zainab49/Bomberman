import { isKeyDown } from '../framework/input.js';
import { isWalkable } from './map.js';

export class Player {
  constructor(row = 1, col = 1) {
    this.row = row;
    this.col = col;
    this.moveDelay = 0.15;   // seconds between moves
    this.moveCooldown = 0;   // time left until next allowed move
  }

  update(dt, map) {
    // Reduce movement cooldown
    this.moveCooldown -= dt;
    if (this.moveCooldown > 0) {
      return; // still waiting, no movement this frame
    }

    let newRow = this.row;
    let newCol = this.col;

    // Check input with priority order (only one direction at a time)
    if (isKeyDown('ArrowUp')) {
      newRow--;
    } else if (isKeyDown('ArrowDown')) {
      newRow++;
    } else if (isKeyDown('ArrowLeft')) {
      newCol--;
    } else if (isKeyDown('ArrowRight')) {
      newCol++;
    }

    // Only apply movement if position changed and target is walkable
    if (newRow !== this.row || newCol !== this.col) {
      if (isWalkable(map, newRow, newCol)) {
        this.row = newRow;
        this.col = newCol;
        this.moveCooldown = this.moveDelay;
      }
    }
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }
}