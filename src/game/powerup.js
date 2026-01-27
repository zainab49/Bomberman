// Power-up type constants
export const POWERUP_BOMB = 'bomb';     // Increase bomb limit
export const POWERUP_FLAME = 'flame';   // Increase explosion range
export const POWERUP_SPEED = 'speed';   // Increase movement speed
export const POWERUP_BOMB_PUSH = 'bombPush'; // Ability to push bombs

const POWERUP_TYPES = [POWERUP_BOMB, POWERUP_FLAME, POWERUP_SPEED, POWERUP_BOMB_PUSH];

export class Powerup {
  constructor(row, col, type) {
    this.row = row;
    this.col = col;
    this.type = type;
  }

  getPosition() {
    return { row: this.row, col: this.col };
  }

  getType() {
    return this.type;
  }
}

// Helper function to create random powerup
export function createRandomPowerup(row, col) {
  const randomType = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
  return new Powerup(row, col, randomType);
}