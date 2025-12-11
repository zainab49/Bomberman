import { getRoot, clear, create } from '../framework/dom.js';
import { createMap, TILE_WALL, TILE_EMPTY, TILE_BLOCK, ROWS, COLS } from '../game/map.js';

const GameScene = {
  init() {
    this.map = createMap();
    
    const root = getRoot();
    clear(root);
    
    create("h1", { text: "Game Scene (test)", parent: root });
    
    const mapContainer = create("div", {
      classes: "map",
      parent: root
    });
    
    // Loop over rows and columns to create tiles
    for (let row = 0; row < ROWS; row++) {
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
        
        create("div", {
          classes: ["tile", tileClass],
          parent: mapContainer
        });
      }
    }
  },

  update(dt) {},

  render() {}
};

export default GameScene;