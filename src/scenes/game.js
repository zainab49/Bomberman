import { getRoot, clear, create } from '../framework/dom.js';
import { createMap, TILE_WALL, TILE_EMPTY, TILE_BLOCK, ROWS, COLS } from '../game/map.js';
import { Player } from '../game/player.js';
import { Bomb } from '../game/bomb.js';
import { createRandomPowerup, POWERUP_BOMB, POWERUP_FLAME, POWERUP_SPEED } from '../game/powerup.js';
import { AIController } from '../server/AIController.js';
import { isKeyDown } from '../framework/input.js';
import { setScene } from '../framework/state.js';
import NicknameScene, { playerCharacter } from './nickname.js';
import { getSoloAiCount } from './solo-settings.js';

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

const AI_CHARACTER_NAMES = ['frost', 'aero', 'chestnut', 'sage', 'ninja', 'ivy', 'violet', 'mint', 'goldie', 'mocha', 'aqua', 'fox', 'nova', 'sky'];
const SOLO_DYNAMIC_TILE_CLASSES = [
  'bomb',
  'bomb-black',
  'bomb-red',
  'exploding',
  'powerup-bomb',
  'powerup-flame',
  'powerup-speed',
  'frame-1',
  'frame-2',
  'frame-3',
  'frame-4',
];

const GameScene = {
  init() {
    this.map = createMap();
    
    // Initialize players array
    this.players = [];
    this.initializePlayers();
    
    this.bombs = [];
    this.powerups = [];  // Track power-ups on the map
    this.explosions = []; // Track active explosions
    this.tileElements = [];
    this.gameOver = false;
    this.animationTime = 0;
    this.frameDuration = 0.11; // 0.11 seconds per frame (~9 FPS animation - balanced speed)
    this.isPaused = false;
    this.isMenuOpen = false;
    this.dynamicTileKeys = new Set();
    
    // Create gameState adapter for compatibility with friend's AIController
    this.createGameStateAdapter();
    
    // Initialize AI Controller with the adapted gameState
    this.aiController = new AIController(this.gameState);
    
    const root = getRoot();
    clear(root);
    
    // Create main game container
    const gameContainer = create("div", {
      classes: "solo-game-container",
      parent: root
    });
    
    // Add lives display inside game container
    this.livesDisplay = create("div", {
      classes: "lives-display",
      parent: gameContainer
    });
    this.lastLives = null;
    this.lastPlayersLives = new Map(); // Track all players' lives for changes
    this.updateLivesDisplay();
    this.frameCount = 0;
    this.createGameMenu(root);
    this.bindMenuShortcut();
    
    const mapContainer = create("div", {
      classes: "map",
      parent: gameContainer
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
    
    // Create overlay sprites for all players
    this.playerSprites = [];
    for (let i = 0; i < this.players.length; i++) {
      const player = this.players[i];
      const characterClass = player.isHuman() ? playerCharacter : AI_CHARACTER_NAMES[i % AI_CHARACTER_NAMES.length];
      
      const sprite = create("div", {
        classes: [
          'player-sprite',
          `player-character-${characterClass}`,
          'player-dir-down',
          'frame-1'
        ],
        styles: { left: "0px", top: "0px" },
        parent: mapContainer
      });
      
      this.playerSprites.push(sprite);
    }
    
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
    
    this.gameOverTitle = create("h2", {
      text: "GAME OVER",
      classes: "game-over-title",
      parent: gameOverContent
    });
    
    this.gameOverMessage = create("p", {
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
          this.resetGame();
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

  // Create adapter object to make gameScene compatible with AIController
  createGameStateAdapter() {
    const self = this;
    this.gameState = {
      get map() { return self.map; },
      get bombs() { return self.bombs; },
      get powerups() { return self.powerups || []; }, // Ensure powerups is always an array
      get players() { return this._players; },
      set players(val) { this._players = val; },
      _players: new Map(),
      get explosions() { return self.explosions; },
      
      // Initialize players map with array-to-map conversion
      initPlayers: (playerArray) => {
        this.gameState._players.clear();
        playerArray.forEach((player, index) => {
          this.gameState._players.set(player.id || index, player);
        });
      },
      
      // Check if bomb exists at position
      isBombAt: (row, col) => {
        return self.bombs.some(bomb => bomb.row === row && bomb.col === col);
      },
      
      // Place bomb for AI player
      placeBomb: (playerId) => {
        const player = Array.from(this.gameState._players.values()).find(p => p.id === playerId || (p.type === 'ai' && Array.from(this.gameState._players.values()).indexOf(p) === playerId));
        
        if (!player) return false;
        
        const bomb = new Bomb(player.row, player.col, player.id);
        self.bombs.push(bomb);
        player.placeBomb();
        return true;
      }
    };
    
    // Populate the players map
    this.gameState._players = new Map();
    this.gameState.initPlayers(this.players);
  },

  // Player management methods
  initializePlayers() {
    this.players = [];
    
    // Define spawn positions for up to 4 players (human + 3 AI) on an 11x13 map
    // Valid spawn areas: corners that are kept empty
    const spawnPositions = [
      { row: 1, col: 1 },                   // Human player - top-left
      { row: 1, col: COLS - 2 },            // AI 1 - top-right
      { row: ROWS - 2, col: 1 },            // AI 2 - bottom-left
      { row: ROWS - 2, col: COLS - 2 }      // AI 3 - bottom-right
    ];
    
    // Create 1 human player
    this.players.push(new Player(spawnPositions[0].row, spawnPositions[0].col, 'human'));

    // Create selected number of AI players (1-3)
    const aiCount = getSoloAiCount();
    for (let i = 1; i <= aiCount; i++) {
      const aiPlayer = new Player(spawnPositions[i].row, spawnPositions[i].col, 'ai');
      aiPlayer.aiState = {
        decisionCooldown: 0,
        bombCooldown: -1, // Ready immediately after grace period (starts at -1 so it's ready when timer counts down)
        currentDirection: null,
        lastDecisionTime: Date.now(),
        spawnTime: Date.now() // Track when player spawned
      };
      this.players.push(aiPlayer);
    }
  },

  getHumanPlayer() {
    return this.players.find(player => player.isHuman());
  },

  getAIPlayers() {
    return this.players.filter(player => player.isAI());
  },

  isBombAt(row, col) {
    return this.bombs.some(bomb => bomb.row === row && bomb.col === col);
  },

  createExplosion(centerRow, centerCol) {
    const humanPlayer = this.getHumanPlayer();
    const explosionRange = humanPlayer ? humanPlayer.bombRange : 2; // Use player's bomb range or default to 2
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

  applyExplosionDamage() {
    if (!this.explosions || this.explosions.length === 0) return;

    for (let player of this.players) {
      if (!player.isAlive || player.isInvulnerable()) continue;

      const playerPos = player.getPosition();
      const onFlame = this.explosions.some(explosion => (
        explosion.row === playerPos.row && explosion.col === playerPos.col
      ));

      if (onFlame) {
        player.takeDamage();
      }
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
  
  showGameOverModal(message = "You ran out of lives!", title = "GAME OVER!") {
    if (this.gameOverTitle) {
      this.gameOverTitle.textContent = title;
    }
    if (this.gameOverMessage) {
      this.gameOverMessage.textContent = message;
    }
    this.gameOverModal.style.display = "flex";
  },
  
  checkGameConditions() {
    const humanPlayer = this.getHumanPlayer();
    const aiPlayers = this.getAIPlayers();
    
    // Only debug log occasionally to avoid spam
    this.debugCounter = (this.debugCounter || 0) + 1;
    const shouldDebug = this.debugCounter % 180 === 0; // Log every 3 seconds at 60 FPS
    
    if (shouldDebug) {
      console.log("=== Game Condition Check ===");
      console.log("AI players count:", aiPlayers.length);
      console.log("Human player alive:", humanPlayer && !humanPlayer.isDead());
      aiPlayers.forEach((player, i) => {
        console.log(`AI Player ${i}: lives=${player.lives}, isDead=${player.isDead()}`);
      });
    }
    
    // Check if human player died
    if (humanPlayer && humanPlayer.isDead()) {
      this.gameOver = true;
      this.showGameOverModal("You ran out of lives!", "GAME OVER!");
      console.log("GAME OVER! Human player has no lives left.");
      return;
    }
    
    // Check if all AI players are dead (victory condition)
    const aliveAIPlayers = aiPlayers.filter(player => !player.isDead());
    
    if (shouldDebug) {
      console.log("Alive AI players:", aliveAIPlayers.length);
    }
    
    if (aiPlayers.length > 0 && aliveAIPlayers.length === 0 && humanPlayer && !humanPlayer.isDead()) {
      this.gameOver = true;
      this.showGameOverModal("Congratulations! You defeated all opponents!", "YOU WON!");
      console.log("VICTORY! All AI players have been eliminated.");
      return;
    }
  },
  
  createGameMenu(parent) {
    // Add menu info label at top-right corner
    this.menuInfo = create('div', {
      classes: 'menu-info',
      parent: parent,
      html: 'Menu <span class="key-hint">ESC</span>'
    });

    this.menu = create('div', { classes: 'game-menu', parent });
    this.startButton = create('button', {
      text: 'Start',
      classes: 'game-menu-button',
      parent: this.menu,
      events: { click: () => this.setPaused(false) },
    });
    this.pauseButton = create('button', {
      text: 'Pause',
      classes: 'game-menu-button',
      parent: this.menu,
      events: { click: () => this.setPaused(true) },
    });
    this.resetButton = create('button', {
      text: 'Reset',
      classes: 'game-menu-button',
      parent: this.menu,
      events: { click: () => this.resetGame() },
    });
    this.exitButton = create('button', {
      text: 'Exit',
      classes: 'game-menu-button',
      parent: this.menu,
      events: { click: () => this.exitGame() },
    });
    this.updateMenuState();
  },

  bindMenuShortcut() {
    if (this.menuKeyHandler) return;
    this.menuKeyHandler = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      this.toggleMenu();
    };
    window.addEventListener('keydown', this.menuKeyHandler);
  },

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
    if (this.isMenuOpen) {
      this.setPaused(true);
    }
    this.updateMenuState();
  },

  setPaused(shouldPause) {
    if (this.isPaused === shouldPause) return;
    this.isPaused = shouldPause;
    this.updateMenuState();
  },

  updateMenuState() {
    if (this.menu) {
      this.menu.classList.toggle('is-open', this.isMenuOpen);
    }
    if (this.startButton) this.startButton.disabled = !this.isPaused;
    if (this.pauseButton) this.pauseButton.disabled = this.isPaused;
  },

  resetGame() {
    setScene(GameScene);
  },

  exitGame() {
    setScene(NicknameScene);
  },

  update(dt) {
    // Don't update game logic if game is over
    if (this.gameOver || this.isPaused) {
      return;
    }
    
    // Update all players
    for (let player of this.players) {
      player.update(dt, this.map, this);
    }
    
    // Check win/lose conditions
    this.checkGameConditions();
    
    // Update AI players behavior
    this.aiController.updateAllAI(dt);
    
    // Update animation time based on any player's movement state (human or AI)
    let anyPlayerMoving = false;
    for (let player of this.players) {
      if (player.getIsMoving()) {
        anyPlayerMoving = true;
        break;
      }
    }
    
    if (anyPlayerMoving) {
      this.animationTime += dt;
    } else {
      this.animationTime = 0; // Reset when nobody is moving
    }
    
    // Update all bombs
    for (let bomb of this.bombs) {
      bomb.update(dt);
    }

    // Check for expired bombs and create explosions
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      if (bomb.isExpired()) {
        // Create explosion at bomb position
        this.createExplosion(bomb.row, bomb.col);
        // Remove the expired bomb
        this.bombs.splice(i, 1);
        
        // Decrement bomb count for the player who placed it
        const owner = this.players.find(p => p.id === bomb.ownerId);
        if (owner) {
          owner.removeBomb();
        }
      }
    }

    // Apply continuous damage while flames are active
    this.applyExplosionDamage();

    // Update explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const explosion = this.explosions[i];
      explosion.timer -= dt;
      if (explosion.timer <= 0) {
        // Remove fire animation and any bomb-related classes
        explosion.tile.classList.remove('fire', 'fire-1', 'fire-2', 'bomb', 'bomb-black', 'bomb-red', 'exploding', 'frame-1', 'frame-2');
        this.explosions.splice(i, 1);
      } else {
        // Animate fire frames (alternate between fire-1 and fire-2 images)
        const frameProgress = (0.6 - explosion.timer) / 0.6;
        const fireImage = frameProgress < 0.5 ? 'fire-1' : 'fire-2';
        explosion.tile.classList.remove('fire-1', 'fire-2');
        explosion.tile.classList.add('fire', fireImage);
      }
    }
    
    // Check for powerup collection by any player
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const powerup = this.powerups[i];
      const powerupPos = powerup.getPosition();
      
      for (let player of this.players) {
        const playerPos = player.getPosition();
        if (playerPos.row === powerupPos.row && playerPos.col === powerupPos.col) {
          // Player collected the powerup
          player.collectPowerup(powerup.getType());
          this.powerups.splice(i, 1);
          break; // Exit inner loop since powerup is consumed
        }
      }
    }
    
    // Handle bomb placement (only for human player)
    if (isKeyDown(" ")) {
      const humanPlayer = this.getHumanPlayer();
      if (humanPlayer) {
        const { row, col } = humanPlayer.getPosition();
        
        // Check if there's already a bomb at this position and if player can place more bombs
        if (!this.isBombAt(row, col) && humanPlayer.canPlaceBomb()) {
          this.bombs.push(new Bomb(row, col, humanPlayer.id));
          humanPlayer.placeBomb(); // Track bomb count
          // Store the bomb position so player can step off it
          humanPlayer.lastBombPos = { row, col };
        }
      }
    }
  },

  render() {
    // Update lives display for all players
    if (this.players && this.livesDisplay) {
      let livesChanged = false;
      
      // Check if any player's lives changed
      for (let i = 0; i < this.players.length; i++) {
        const player = this.players[i];
        if (!player) continue;
        
        const lastLives = this.lastPlayersLives.get(i);
        if (lastLives !== player.lives) {
          livesChanged = true;
          this.lastPlayersLives.set(i, player.lives);
        }
      }
      
      // Update display if any lives changed
      if (livesChanged) {
        this.updateLivesDisplay();
      }
    }
    
    // Render all players
    for (let i = 0; i < this.players.length; i++) {
      const player = this.players[i];
      const sprite = this.playerSprites[i];
      
      if (!sprite || !player) continue;
      
      // Hide sprite if player is dead (0 lives)
      if (player.isDead()) {
        sprite.style.display = 'none';
        continue;
      }
      
      // Show sprite if alive
      sprite.style.display = 'block';
      
      const { row, col } = player.getPosition();
      const playerDir = player.getDirection();
      const playerMoving = player.getIsMoving();
      const totalFrames = 4;
      const frameIndex = playerMoving ? Math.floor((this.animationTime / this.frameDuration) % totalFrames) + 1 : 1;
      const frameClass = `frame-${frameIndex}`;
      
      // Get character class for this player
      const characterClass = player.isHuman() ? playerCharacter : AI_CHARACTER_NAMES[i % AI_CHARACTER_NAMES.length];
      
      const playerClasses = [
        'player-sprite',
        `player-character-${characterClass}`,
        `player-dir-${playerDir}`,
        frameClass
      ];
      
      // Add blinking class during invulnerability
      if (player.isInvulnerable()) {
        playerClasses.push('invulnerable');
      }
      
      // Update sprite classes and position
      sprite.className = playerClasses.join(' ');
      
      // Update pixel position
      const precise = player.getPrecisePosition();
      const left = precise.col * 45;
      const top = precise.row * 45;
      sprite.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    }
    
    // Clear transient classes only on tiles that had them in previous frame.
    for (const tileKey of this.dynamicTileKeys) {
      const row = Math.floor(tileKey / COLS);
      const col = tileKey % COLS;
      const tile = this.tileElements[row]?.[col];
      if (!tile) continue;
      tile.classList.remove(...SOLO_DYNAMIC_TILE_CLASSES);
    }
    const nextDynamicTileKeys = new Set();
    
    // Add bomb classes to current bomb positions
    for (let bomb of this.bombs) {
      const { row: bombRow, col: bombCol } = bomb.getPosition();
      if (this.tileElements[bombRow] && this.tileElements[bombRow][bombCol]) {
        nextDynamicTileKeys.add((bombRow * COLS) + bombCol);
        // Don't render expired bombs (they should have been removed in update)
        if (bomb.timer > 0) {
          const elapsed = 3 - bomb.timer; // Assuming default timer is 3
          if (elapsed < 2.5) {
            // Countdown phase: alternate between bomb-black and bomb-red every 0.5 seconds
            const cycleTime = elapsed % 1.0; // 0-1 second cycle
            const bombColor = cycleTime < 0.5 ? 'bomb-black' : 'bomb-red';
            this.tileElements[bombRow][bombCol].classList.add('bomb', bombColor);
          } else if (elapsed < 3) {
            // Explosion phase: show explosion frames in last 0.5 seconds (only before it actually expires)
            const explodeProgress = (elapsed - 2.5) / 0.5;
            const frameIndex = explodeProgress < 0.5 ? 1 : 2;
            const frameClass = `frame-${frameIndex}`;
            this.tileElements[bombRow][bombCol].classList.add('bomb', 'exploding', frameClass);
          }
        }
      }
    }
    
    // Add powerup classes to current powerup positions
    for (let powerup of this.powerups) {
      const { row: powerupRow, col: powerupCol } = powerup.getPosition();
      if (this.tileElements[powerupRow] && this.tileElements[powerupRow][powerupCol]) {
        nextDynamicTileKeys.add((powerupRow * COLS) + powerupCol);
        this.tileElements[powerupRow][powerupCol].classList.add(`powerup-${powerup.getType()}`);
      }
    }
    this.dynamicTileKeys = nextDynamicTileKeys;
    
    // Player overlay handled above
    


  },

  updateLivesDisplay() {
    this.livesDisplay.innerHTML = '';

    // Create container for all players' lives
    const livesContainer = document.createElement('div');
    livesContainer.className = 'multiplayer-lives-container';
    
    // Add player count class for grid layout
    const playerCount = this.players.filter(p => p).length;
    livesContainer.classList.add(`players-${playerCount}`);
    
    // Sort players: human first, then AI players
    const sortedPlayers = [];
    
    // Add human player first
    for (let i = 0; i < this.players.length; i++) {
      const player = this.players[i];
      if (player && player.isHuman()) {
        sortedPlayers.push({ player, index: i, isHuman: true });
      }
    }
    
    // Add AI players
    for (let i = 0; i < this.players.length; i++) {
      const player = this.players[i];
      if (player && player.isAI()) {
        sortedPlayers.push({ player, index: i, isHuman: false });
      }
    }

    for (const { player, index, isHuman } of sortedPlayers) {
      const playerLivesDiv = document.createElement('div');
      playerLivesDiv.className = 'player-lives-row';
      
      // Add special styling for human player
      if (isHuman) {
        playerLivesDiv.classList.add('local-player');
      }
      
      // Add dead player styling if lives are 0
      if (player.isDead()) {
        playerLivesDiv.classList.add('dead-player');
      }
      
      // Player name/type
      const nameSpan = document.createElement('span');
      nameSpan.className = 'player-name';
      nameSpan.textContent = isHuman ? 'You: ' : `AI Player ${index}: `;
      playerLivesDiv.appendChild(nameSpan);
      
      // If player is dead, show skull emoji instead of hearts
      if (player.isDead()) {
        const skullSpan = document.createElement('span');
        skullSpan.className = 'dead-indicator';
        skullSpan.textContent = '💀';
        playerLivesDiv.appendChild(skullSpan);
      } else {
        // Lives count as text
        const livesSpan = document.createElement('span');
        livesSpan.className = 'lives-count';
        livesSpan.textContent = `${player.lives} ${player.lives === 1 ? 'life' : 'lives'}`;
        playerLivesDiv.appendChild(livesSpan);
        
        // Hearts visual
        const hearts = document.createElement('span');
        hearts.className = 'lives-hearts';
        for (let i = 0; i < Math.max(0, player.lives); i++) {
          const heart = document.createElement('span');
          heart.className = 'heart';
          hearts.appendChild(heart);
        }
        playerLivesDiv.appendChild(hearts);
      }
      
      livesContainer.appendChild(playerLivesDiv);
    }
    
    this.livesDisplay.appendChild(livesContainer);
  }
};

export default GameScene;
