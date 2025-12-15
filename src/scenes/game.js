import { getRoot, clear, create } from '../framework/dom.js';
import { createMap, TILE_WALL, TILE_EMPTY, TILE_BLOCK, ROWS, COLS } from '../game/map.js';
import { Player } from '../game/player.js';
import { Bomb } from '../game/bomb.js';
import { isKeyDown } from '../framework/input.js';

const GameScene = {
  init() {
    this.map = createMap();
    this.player = new Player(1, 1);
    this.bombs = [];
    this.tileElements = [];
    this.playerRow = 1;
    this.playerCol = 1;
    
    const root = getRoot();
    clear(root);
    
    create("h1", { text: "Game Scene (test)", parent: root });
    
    const mapContainer = create("div", {
      classes: "map",
      parent: root
    });
    
    // Loop over rows and columns to create tiles
    for (let row = 0; row < ROWS; row++) {
      this.tileElements[row] = [];
      for (let col = 0; col < COLS; col++) {
        const tileType = this.map[row][col];
        let tileClass;
        
        if (tileType === TILE_WALL) {
          tileClass = "wall";
        } else if (tileType === TILE_BLOCK) {
          tileClass = "block";
        } else {
          tileClass = "empty";
        }
        
        const tileDiv = create("div", {
          classes: ["tile", tileClass],
          parent: mapContainer
        });
        
        this.tileElements[row][col] = tileDiv;
      }
    }
    
    // Add player class to initial position
    this.tileElements[this.playerRow][this.playerCol].classList.add('player');
  },

  isBombAt(row, col) {
    return this.bombs.some(bomb => bomb.row === row && bomb.col === col);
  },

  update(dt) {
    this.player.update(dt, this.map, this);
    
    // Update all bombs
    for (let bomb of this.bombs) {
      bomb.update(dt);
    }
    
    // Handle bomb placement
    if (isKeyDown(" ")) {
      const { row, col } = this.player.getPosition();
      
      // Check if there's already a bomb at this position
      if (!this.isBombAt(row, col)) {
        this.bombs.push(new Bomb(row, col));
        // Store the bomb position so player can step off it
        this.player.lastBombPos = { row, col };
      }
    }
  },

  render() {
    const { row, col } = this.player.getPosition();
    
    // Remove player class from previous position
    if (this.tileElements[this.playerRow] && this.tileElements[this.playerRow][this.playerCol]) {
      this.tileElements[this.playerRow][this.playerCol].classList.remove('player');
    }
    
    // Clear old bomb classes from all tiles
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.tileElements[r] && this.tileElements[r][c]) {
          this.tileElements[r][c].classList.remove('bomb');
        }
      }
    }
    
    // Add bomb classes to current bomb positions
    for (let bomb of this.bombs) {
      const { row: bombRow, col: bombCol } = bomb.getPosition();
      if (this.tileElements[bombRow] && this.tileElements[bombRow][bombCol]) {
        this.tileElements[bombRow][bombCol].classList.add('bomb');
      }
    }
    
    // Add player class to new position
    if (this.tileElements[row] && this.tileElements[row][col]) {
      this.tileElements[row][col].classList.add('player');
    }
    
    // Update tracked position
    this.playerRow = row;
    this.playerCol = col;
  }
};

export default GameScene;