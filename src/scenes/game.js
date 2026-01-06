import { getRoot, clear, create } from '../framework/dom.js';
import { createMap, TILE_WALL, TILE_EMPTY, TILE_BLOCK, ROWS, COLS } from '../game/map.js';
import { Player } from '../game/player.js';
import { Bomb } from '../game/bomb.js';
import { createRandomPowerup, POWERUP_BOMB, POWERUP_FLAME, POWERUP_SPEED } from '../game/powerup.js';
import { isKeyDown } from '../framework/input.js';
import { setScene } from '../framework/state.js';
import NicknameScene, { playerCharacter } from './nickname.js';

const PLAYER_CHARACTER_CLASSES = [
  'player-character-mystic',
  'player-character-frost',
  'player-character-aero',
  'player-character-chestnut',
  'player-character-sage',
  'player-character-ninja',
  'player-character-ivy',
  'player-character-violet',
  'player-character-mint',
  'player-character-goldie',
  'player-character-mocha',
  'player-character-aqua',
  'player-character-fox',
  'player-character-nova',
  'player-character-sky'
];

const GameScene = {
  init() {
    this.map = createMap();
    this.player = new Player(1, 1);
    this.bombs = [];
    this.powerups = [];  // Track power-ups on the map
    this.explosions = []; // Track active explosions
    this.tileElements = [];
    this.playerRow = 1;
    this.playerCol = 1;
    this.gameOver = false;
    this.animationTime = 0;
    this.frameDuration = 0.15; // 0.15 seconds per frame
    
    const root = getRoot();
    clear(root);
    
    create("h1", { text: "Game Scene (test)", parent: root });
    
    // Add lives display
    this.livesDisplay = create("div", {
      text: `Lives: ${this.player.lives}`,
      classes: "lives-display",
      parent: root
    });
    
    const mapContainer = create("div", {
      classes: "map",
      parent: root
    });
    this.mapContainer = mapContainer;
    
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
    
    // Create overlay player sprite for smooth movement
    this.playerSprite = create("div", {
      classes: [
        'player-sprite',
        `player-character-${playerCharacter}`,
        'player-dir-down',
        'frame-1'
      ],
      styles: { left: "0px", top: "0px" },
      parent: mapContainer
    });
    
    // Create game over modal (hidden initially)
    this.gameOverModal = create("div", {
      classes: "game-over-modal",
      styles: { display: "none" },
      parent: root
    });
    
    const gameOverContent = create("div", {
      classes: "game-over-content",
      parent: this.gameOverModal
    });
    
    create("h2", {
      text: "GAME OVER",
      classes: "game-over-title",
      parent: gameOverContent
    });
    
    create("p", {
      text: "You ran out of lives!",
      classes: "game-over-message",
      parent: gameOverContent
    });
    
    const buttonContainer = create("div", {
      classes: "button-container",
      parent: gameOverContent
    });
    
    create("button", {
      text: "Restart Game",
      classes: ["game-over-button", "restart-button"],
      parent: buttonContainer,
      events: {
        click: () => {
          this.restartGame();
        }
      }
    });
    
    create("button", {
      text: "Back to Home",
      classes: ["game-over-button", "home-button"],
      parent: buttonContainer,
      events: {
        click: () => {
          setScene(NicknameScene);
        }
      }
    });
  },

  isBombAt(row, col) {
    return this.bombs.some(bomb => bomb.row === row && bomb.col === col);
  },

  createExplosion(centerRow, centerCol) {
    const explosionRange = this.player.bombRange; // Use player's bomb range
    const directions = [
      { dr: -1, dc: 0 }, // up
      { dr: 1, dc: 0 },  // down
      { dr: 0, dc: -1 }, // left
      { dr: 0, dc: 1 }   // right
    ];

    // Explosion at center
    this.explodeTile(centerRow, centerCol);

    // Explosion in 4 directions
    for (let dir of directions) {
      for (let i = 1; i <= explosionRange; i++) {
        const row = centerRow + (dir.dr * i);
        const col = centerCol + (dir.dc * i);

        // Check bounds
        if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
          break;
        }

        // Check if we hit a wall (stops explosion)
        if (this.map[row][col] === TILE_WALL) {
          break;
        }

        // Explode this tile
        this.explodeTile(row, col);

        // If we hit a block, destroy it but stop the explosion
        if (this.map[row][col] === TILE_BLOCK) {
          this.map[row][col] = TILE_EMPTY;
          this.updateTileVisual(row, col);
          
          // 40% chance to spawn a power-up where block was destroyed
          if (Math.random() < 0.5) {
            const powerup = createRandomPowerup(row, col);
            this.powerups.push(powerup);
            console.log(`Created powerup ${powerup.getType()} at ${row},${col}`);
          } else {
            console.log(`No powerup spawned at ${row},${col}`);
          }
          
          break;
        }
      }
    }
  },

  explodeTile(row, col) {
    // Check if player is on this tile
    const playerPos = this.player.getPosition();
    if (playerPos.row === row && playerPos.col === col && this.player.isAlive) {
      this.player.takeDamage();
      
      // Check for game over
      if (this.player.isDead()) {
        this.gameOver = true;
        this.showGameOverModal();
        console.log("GAME OVER! Player has no lives left.");
      }
    }

    // Show fire animation effect
    if (this.tileElements[row] && this.tileElements[row][col]) {
      const tile = this.tileElements[row][col];
      // Remove bomb classes to prevent interference with fire display
      tile.classList.remove('bomb', 'bomb-black', 'bomb-red', 'exploding', 'frame-1', 'frame-2');
      // Track this explosion for animation
      this.explosions.push({
        row: row,
        col: col,
        timer: 0.6, // Show fire for 0.6 seconds
        tile: tile
      });
      tile.classList.add('fire', 'fire-1');
    }
  },

  updateTileVisual(row, col) {
    // Update the visual appearance when a block is destroyed
    if (this.tileElements[row] && this.tileElements[row][col]) {
      const tile = this.tileElements[row][col];
      tile.classList.remove('block');
      tile.classList.add('empty');
    }
  },
  
  showGameOverModal() {
    this.gameOverModal.style.display = "flex";
  },
  
  restartGame() {
    // Reset game state
    this.gameOver = false;
    this.bombs = [];
    
    // Reset player
    this.player = new Player(1, 1);
    this.playerRow = 1;
    this.playerCol = 1;
    
    // Regenerate map
    this.map = createMap();
    
    // Clear and rebuild tile elements
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const tile = this.tileElements[row][col];
        const tileType = this.map[row][col];
        
        // Remove all classes
        tile.className = 'tile';
        
        // Add appropriate class based on tile type
        if (tileType === TILE_WALL) {
          tile.classList.add('wall');
        } else if (tileType === TILE_BLOCK) {
          tile.classList.add('block');
        } else {
          tile.classList.add('empty');
        }
      }
    }
    
    // Add player to starting position
    this.tileElements[this.playerRow][this.playerCol].classList.add(
      'player',
      `player-character-${playerCharacter}`,
      'player-dir-down',
      'frame-1'
    );
    
    // Hide game over modal
    this.gameOverModal.style.display = "none";
  },

  update(dt) {
    // Don't update game logic if game is over
    if (this.gameOver) {
      return;
    }
    
    this.player.update(dt, this.map, this);
    
    // Update animation time based on actual movement state
    if (this.player.getIsMoving()) {
      this.animationTime += dt;
    } else {
      this.animationTime = 0; // Reset when not moving
    }
    
    // Update all bombs
    for (let bomb of this.bombs) {
      bomb.update(dt);
    }

    // Update explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const explosion = this.explosions[i];
      explosion.timer -= dt;
      if (explosion.timer <= 0) {
        // Remove fire animation
        explosion.tile.classList.remove('fire', 'fire-1', 'fire-2');
        this.explosions.splice(i, 1);
      } else {
        // Animate fire frames (alternate between fire-1 and fire-2 images)
        const frameProgress = (0.6 - explosion.timer) / 0.6;
        const fireImage = frameProgress < 0.5 ? 'fire-1' : 'fire-2';
        explosion.tile.classList.remove('fire-1', 'fire-2');
        explosion.tile.classList.add('fire', fireImage);
      }
    }
    
    // Check for expired bombs and create explosions
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      if (bomb.isExpired()) {
        // Create explosion at bomb position
        this.createExplosion(bomb.row, bomb.col);
        // Remove the expired bomb
        this.bombs.splice(i, 1);
        // Decrement player bomb count
        this.player.removeBomb();
      }
    }
    
    // Check for powerup collection
    const playerPos = this.player.getPosition();
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const powerup = this.powerups[i];
      const powerupPos = powerup.getPosition();
      
      if (playerPos.row === powerupPos.row && playerPos.col === powerupPos.col) {
        // Player collected the powerup
        this.player.collectPowerup(powerup.getType());
        this.powerups.splice(i, 1);
      }
    }
    
    // Handle bomb placement
    if (isKeyDown(" ")) {
      const { row, col } = this.player.getPosition();
      
      // Check if there's already a bomb at this position and if player can place more bombs
      if (!this.isBombAt(row, col) && this.player.canPlaceBomb()) {
        this.bombs.push(new Bomb(row, col));
        this.player.placeBomb(); // Track bomb count
        // Store the bomb position so player can step off it
        this.player.lastBombPos = { row, col };
      }
    }
  },

  render() {
    // Update lives display
    this.livesDisplay.textContent = `Lives: ${this.player.lives}`;
    
    const { row, col } = this.player.getPosition();
    const playerDir = this.player.getDirection();
    const playerMoving = this.player.getIsMoving();
    const totalFrames = 4;
    const frameIndex = playerMoving ? Math.floor((this.animationTime / this.frameDuration) % totalFrames) + 1 : 1;
    const frameClass = `frame-${frameIndex}`;
    const playerClasses = [
      'player-dir-up',
      'player-dir-down',
      'player-dir-left',
      'player-dir-right',
      frameClass,
      ...PLAYER_CHARACTER_CLASSES
    ];
    
    // Update overlay player sprite classes and position
    if (this.playerSprite) {
      // Remove previous direction/frame classes
      this.playerSprite.classList.remove('player-dir-up','player-dir-down','player-dir-left','player-dir-right','frame-1','frame-2','frame-3','frame-4');
      // Add current direction and frame class
      this.playerSprite.classList.add(`player-dir-${playerDir}`, frameClass);
      // Update pixel position
      const precise = this.player.getPrecisePosition();
      const left = precise.col * 45;
      const top = precise.row * 45;
      this.playerSprite.style.transform = `translate(${left}px, ${top}px)`;
    }
    
    // Clear old bomb and powerup classes from all tiles
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.tileElements[r] && this.tileElements[r][c]) {
          // Don't remove frame classes if tile has fire animation
          if (!this.tileElements[r][c].classList.contains('fire')) {
            this.tileElements[r][c].classList.remove('bomb', 'bomb-black', 'bomb-red', 'exploding', 'powerup-bomb', 'powerup-flame', 'powerup-speed', 'frame-1', 'frame-2', 'frame-3', 'frame-4');
          }
        }
      }
    }
    
    // Add bomb classes to current bomb positions
    for (let bomb of this.bombs) {
      const { row: bombRow, col: bombCol } = bomb.getPosition();
      if (this.tileElements[bombRow] && this.tileElements[bombRow][bombCol]) {
        const elapsed = 3 - bomb.timer; // Assuming default timer is 3
        if (elapsed < 2.5) {
          // Countdown phase: alternate between bomb-black and bomb-red every 0.5 seconds
          const cycleTime = elapsed % 1.0; // 0-1 second cycle
          const bombColor = cycleTime < 0.5 ? 'bomb-black' : 'bomb-red';
          this.tileElements[bombRow][bombCol].classList.add('bomb', bombColor);
        } else {
          // Explosion phase: show explosion frames in last 0.5 seconds
          const explodeProgress = (elapsed - 2.5) / 0.5;
          const frameIndex = explodeProgress < 0.5 ? 1 : 2;
          const frameClass = `frame-${frameIndex}`;
          this.tileElements[bombRow][bombCol].classList.add('bomb', 'exploding', frameClass);
        }
      }
    }
    
    // Add powerup classes to current powerup positions
    for (let powerup of this.powerups) {
      const { row: powerupRow, col: powerupCol } = powerup.getPosition();
      if (this.tileElements[powerupRow] && this.tileElements[powerupRow][powerupCol]) {
        this.tileElements[powerupRow][powerupCol].classList.add(`powerup-${powerup.getType()}`);
      }
    }
    
    // Player overlay handled above
    
    // Update tracked position
    this.playerRow = row;
    this.playerCol = col;
    
    // Display game over message if needed
    if (this.gameOver) {
      // Could add game over screen here
    }
  }
};

export default GameScene;
