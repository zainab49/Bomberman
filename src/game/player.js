import { isKeyDown } from '../framework/input.js';
import { isWalkable } from './map.js';

export class Player {
  constructor(row = 1, col = 1) {
    this.row = row;
    this.col = col;
  }

  update(dt, map) {
    let newRow = this.row;
    let newCol = this.col;

    if (isKeyDown('ArrowUp')) {
      newRow--;
    }
    if (isKeyDown('ArrowDown')) {
      newRow++;
    }
    if (isKeyDown('ArrowLeft')) {
      newCol--;
    }
    if (isKeyDown('ArrowRight')) {
      newCol++;
    }

    // Only apply movement if the new position is walkable
    if (isWalkable(map, newRow, newCol)) {
      this.row = newRow;
      this.col = newCol;
    }
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }
}