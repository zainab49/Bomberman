import { isKeyDown } from '../framework/input.js';
import { isWalkable } from './map.js';

export class Player {
  constructor(row = 1, col = 1) {
    this.row = row;
    this.col = col;
    this.moveDelay = 0.15;   // seconds between moves
    this.moveCooldown = 0;   // time left until next allowed move
    this.lastBombPos = null; // position of last bomb placed for stepping off
  }

  update(dt, map, gameScene) {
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
      // Check if target tile has proper terrain
      if (isWalkable(map, newRow, newCol)) {
        // Check bomb collision with special stepping rule
        const hasBomb = gameScene.isBombAt(newRow, newCol);
        
        if (!hasBomb) {
          // No bomb, free to move
          this.row = newRow;
          this.col = newCol;
          this.moveCooldown = this.moveDelay;
          
          // Clear lastBombPos if we've moved away from it
          if (this.lastBombPos && 
              (this.lastBombPos.row !== newRow || this.lastBombPos.col !== newCol)) {
            this.lastBombPos = null;
          }
        } else {
          // There's a bomb - only allow if it's the bomb we just placed and we're still on it
          if (this.lastBombPos && 
              this.lastBombPos.row === newRow && 
              this.lastBombPos.col === newCol &&
              this.row === this.lastBombPos.row && 
              this.col === this.lastBombPos.col) {
            // We're trying to stay on the bomb we just placed - allow it
            // (This case shouldn't normally happen but provides safety)
          } else {
            // Block movement onto bomb
            // Don't move, don't reset cooldown
          }
        }
      }
    }
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }
}