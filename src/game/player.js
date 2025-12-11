import { isKeyDown } from '../framework/input.js';

export class Player {
  constructor(row = 1, col = 1) {
    this.row = row;
    this.col = col;
  }

  update(dt) {
    if (isKeyDown('ArrowUp')) {
      this.row--;
    }
    if (isKeyDown('ArrowDown')) {
      this.row++;
    }
    if (isKeyDown('ArrowLeft')) {
      this.col--;
    }
    if (isKeyDown('ArrowRight')) {
      this.col++;
    }
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }
}