// Tile type constants
export const TILE_EMPTY = 0;
export const TILE_WALL = 1;
export const TILE_BLOCK = 2;

// Grid dimensions
export const ROWS = 11;
export const COLS = 13;

export function createMap() {
  const tiles = [];
  
  for (let row = 0; row < ROWS; row++) {
    tiles[row] = [];
    for (let col = 0; col < COLS; col++) {
      // Put walls on the border
      if (row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1) {
        tiles[row][col] = TILE_WALL;
      } else {
        tiles[row][col] = TILE_EMPTY;
      }
    }
  }
  
  // Add blocks to non-border cells (except spawn areas)
  for (let row = 1; row < ROWS - 1; row++) {
    for (let col = 1; col < COLS - 1; col++) {
      // Keep corner spawn areas empty
      const isTopLeftSpawn = (row <= 2 && col <= 2);
      const isTopRightSpawn = (row <= 2 && col >= COLS - 3);
      const isBottomLeftSpawn = (row >= ROWS - 3 && col <= 2);
      const isBottomRightSpawn = (row >= ROWS - 3 && col >= COLS - 3);
      
      if (!isTopLeftSpawn && !isTopRightSpawn && !isBottomLeftSpawn && !isBottomRightSpawn) {
        // Create corridors by keeping certain rows/cols clear
        const isCorridor = (row % 2 === 0) || (col % 2 === 0);
        
        if (isCorridor) {
          // This is a corridor cell → always keep EMPTY
          tiles[row][col] = TILE_EMPTY;
        } else {
          // Non-corridor areas can optionally have blocks
          if (Math.random() < 0.4) {
            tiles[row][col] = TILE_BLOCK;
          }
        }
      }
    }
  }
  
  return tiles;
}

export function isWalkable(map, row, col) {
  // Check boundaries
  if (row < 0 || col < 0 || row >= ROWS || col >= COLS) {
    return false;
  }
  
  const tile = map[row][col];
  return tile === TILE_EMPTY;   // only empty is walkable for now
}