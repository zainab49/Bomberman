export class Bomb {
  constructor(row, col, ownerId, timer = 3) {
    this.row = row;
    this.col = col;
    this.ownerId = ownerId;
    this.timer = timer;
  }

  update(dt) {
    this.timer -= dt;
  }

  isExpired() {
    return this.timer <= 0;
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }
}