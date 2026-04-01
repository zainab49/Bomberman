import { getRoot, clear, create } from '../framework/dom.js';
import { ROWS, COLS, TILE_WALL, TILE_BLOCK, TILE_EMPTY } from '../game/map.js';
import { isKeyDown } from '../framework/input.js';
import { setScene } from '../framework/state.js';
import { networkClient } from '../framework/network.js';
import NicknameScene from './nickname.js';
import LobbySceneMultiplayer from './lobby-multiplayer.js';

const TILE_SIZE = 45;

const GameSceneMultiplayer = {
  init() {
    this.tileElements = [];
    this.playerSprites = new Map(); // id -> element
    this.lastState = null;
    this.localPlayerId = networkClient.playerId;
    this.animationTime = new Map(); // id -> animationTime (per-player)
    this.frameDuration = 0.11; // 9 FPS animation (balanced speed, same as single-player)
    this.lastInputs = { dir: null, space: false };
    this.lastMoveSentAt = 0;
    this.prevPlayerPositions = new Map(); // id -> {rowPrecise, colPrecise}
    this.serverPositions = new Map(); // id -> {rowPrecise, colPrecise, lastMoveDir}
    this.displayPositions = new Map(); // id -> {rowPrecise, colPrecise}
    this.speedTilesPerSec = 3; // Same as original player.js
    this.pendingMove = null; // Track pending client-side move for local player
    this.lastChatSentAt = 0;
    this.lastChatSentMessage = '';
    // Performance optimization: track previous visual states
    this.prevVisualStates = new Map(); // id -> {dir, frame, transform}
    this.lastLives = null;
    this.lastPlayersLives = new Map(); // Track all players' lives for changes
    this.lastFpsSampleAt = performance.now();
    this.frameCount = 0;
    this.isPaused = false;
    this.hostId = null;
    this.lastResetNonce = null;
    this.isMenuOpen = false;
    this.isChatOpen = false;

    const root = getRoot();
    clear(root);

    this.createGameMenu(root);
    this.bindMenuShortcut();
    this.bindGameplayKeyGuards();

    // Layout container
    this.layout = create('div', { classes: 'game-layout', parent: root });

    // Game content wrapper
    this.gameContent = create('div', { classes: ['game-content', 'multiplayer-game-content'], parent: this.layout });

    // Header/HUD (anchored above map in game content like solo)
    this.hud = create('div', { classes: 'lives-display', parent: this.gameContent });

    // Map container
    this.mapContainer = create('div', { classes: 'map', parent: this.gameContent });

    this.createChatPanel(this.layout);
    this.bindChatEvents();
    this.createChatToggle(root);
    this.bindResponsiveLayout();

    // Game Over modal
    this.gameOverModal = create('div', { classes: 'game-over-modal', styles: { display: 'none' }, parent: root });
    const content = create('div', { classes: 'game-over-content', parent: this.gameOverModal });
    create('h2', { text: 'GAME OVER', classes: 'game-over-title', parent: content });
    this.gameOverMsg = create('p', { text: 'Winner: --', classes: 'game-over-message', parent: content });
    const btns = create('div', { classes: 'button-container', parent: content });
    
    create('button', { 
      text: 'Back to Lobby', 
      classes: ['game-over-button','lobby-button'], 
      parent: btns, 
      events: { 
        click: () => {
          setScene(LobbySceneMultiplayer);
        }
      } 
    });
    
    create('button', { 
      text: 'Back to Home', 
      classes: ['game-over-button','home-button'], 
      parent: btns, 
      events: { 
        click: () => {
          networkClient.disconnect();
          setScene(NicknameScene);
        }
      } 
    });

    // Network handlers
    networkClient.on('gameState', (payload) => {
      this.onGameState(payload);
    });
    networkClient.on('gameStart', (payload) => {
      // Handle game start synchronization
      console.log('[Game] Game started!');
      this.isPaused = false;
      this.isMenuOpen = false;
      if (this.gameOverModal) {
        this.gameOverModal.style.display = 'none';
      }
    });
    networkClient.on('gameOver', (payload) => {
      this.onGameOver(payload);
    });
    networkClient.on('chat', (payload) => {
      const sender = payload?.nickname || 'Unknown';
      const message = payload?.message || '';
      this.addChatMessage(sender, message, payload?.system);
    });
    networkClient.on('hostChanged', (payload) => {
      if (payload && typeof payload.hostId === 'number') {
        this.hostId = payload.hostId;
        this.updateMenuState();
      }
    });
    
    networkClient.on('banned', (payload) => {
      alert(`You have been banned: ${payload.reason}`);
      setScene(NicknameScene);
    });
  },

  buildMapIfNeeded(map) {
    if (this.tileElements.length) return;
    for (let r = 0; r < ROWS; r++) {
      this.tileElements[r] = [];
      for (let c = 0; c < COLS; c++) {
        const t = map[r][c];
        let cls = 'empty';
        if (t === TILE_WALL) cls = 'wall';
        else if (t === TILE_BLOCK) cls = 'block';
        const tile = create('div', { classes: ['tile', cls], parent: this.mapContainer });
        this.tileElements[r][c] = tile;
      }
    }
  },

  updateMapBlocks(map) {
    // Update blocks that were destroyed by explosions
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tile = this.tileElements[r]?.[c];
        if (!tile) continue;
        const tileType = map[r][c];
        if (tileType === TILE_EMPTY) {
          tile.classList.remove('block', 'wall');
          tile.classList.add('empty');
        }
      }
    }
  },

  onGameState(state) {
    if (typeof state?.hostId === 'number') {
      this.hostId = state.hostId;
      this.updateMenuState();
    }
    if (typeof state?.resetNonce === 'number' && state.resetNonce !== this.lastResetNonce) {
      this.resetForState(state);
    }
    this.lastState = state;
    this.buildMapIfNeeded(state.map);
    this.updateMapBlocks(state.map); // Update blocks in case any were destroyed

    // HUD lives for all players in multiplayer
    if (state.players && this.hud) {
      let livesChanged = false;
      
      // Check if any player's lives changed
      for (const player of state.players) {
        const lastLives = this.lastPlayersLives.get(player.id);
        if (lastLives !== player.lives) {
          livesChanged = true;
          this.lastPlayersLives.set(player.id, player.lives);
        }
      }
      
      // Update display if any lives changed
      if (livesChanged) {
        this.updateLivesDisplay(state.players);
      }
    }

    // Clear transient classes per tile (bomb/powerups/explosion frames) but keep fire animation if present
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const el = this.tileElements[r][c];
        if (!el) continue;
        el.classList.remove('bomb', 'bomb-black', 'bomb-red', 'exploding', 'fire', 'fire-1', 'fire-2', 'powerup-bomb', 'powerup-flame', 'powerup-speed', 'frame-1', 'frame-2');
      }
    }

    // Bombs
    for (const b of state.bombs) {
      const el = this.tileElements[b.row]?.[b.col];
      if (!el) continue;
      const elapsed = 3 - b.timer;
      if (elapsed < 2.5) {
        const cycle = elapsed % 1.0;
        const color = cycle < 0.5 ? 'bomb-black' : 'bomb-red';
        el.classList.add('bomb', color);
      } else {
        const explodeProgress = (elapsed - 2.5) / 0.5;
        const frameIdx = explodeProgress < 0.5 ? 1 : 2;
        el.classList.add('bomb', 'exploding', `frame-${frameIdx}`);
      }
    }

    // Explosions (animate fire-1/fire-2 locally)
    const fireToggle = (Date.now() >> 7) % 2 === 0 ? 'fire-1' : 'fire-2';
    for (const e of state.explosions) {
      const el = this.tileElements[e.row]?.[e.col];
      if (!el) continue;
      el.classList.remove('fire-1', 'fire-2');
      el.classList.add('fire', fireToggle);
    }

    // Powerups
    for (const p of state.powerups) {
      const el = this.tileElements[p.row]?.[p.col];
      if (!el) continue;
      el.classList.add(`powerup-${p.type}`);
    }

    // Players sprites - store server positions for interpolation
    for (const p of state.players) {
      // Update server positions for smooth interpolation in update()
      this.serverPositions.set(p.id, {
        rowPrecise: p.rowPrecise,
        colPrecise: p.colPrecise,
        lastMoveDir: p.lastMoveDir,
        invulnerabilityTimer: p.invulnerabilityTimer || 0,
        isAlive: p.isAlive
      });

      // Create sprite element if new player
      if (!this.playerSprites.has(p.id)) {
        const el = create('div', {
          classes: ['player-sprite', `player-character-${p.character}`, 'player-dir-down', 'frame-1'],
          styles: { left: '0px', top: '0px' },
          parent: this.mapContainer,
        });
        this.playerSprites.set(p.id, el);
        this.displayPositions.set(p.id, { rowPrecise: p.rowPrecise, colPrecise: p.colPrecise });
      }

      // Immediately snap dead players to spawn position (no interpolation)
      if (!p.isAlive) {
        this.displayPositions.set(p.id, { rowPrecise: p.rowPrecise, colPrecise: p.colPrecise });
      }
    }

    // Hide sprites for players missing from state (disconnected)
    for (const [id, el] of this.playerSprites.entries()) {
      if (!state.players.find(p => p.id === id)) {
        el.remove();
        this.playerSprites.delete(id);
        this.serverPositions.delete(id);
        this.displayPositions.delete(id);
        this.animationTime.delete(id);
        this.prevVisualStates.delete(id);
      }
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
      const isChatFocused = this.chatInput && document.activeElement === this.chatInput;
      if (isChatFocused) return;
      event.preventDefault();
      this.toggleMenu();
    };
    window.addEventListener('keydown', this.menuKeyHandler);
  },

  bindGameplayKeyGuards() {
    if (this.gameplayKeyHandler) return;
    this.gameplayKeyHandler = (event) => {
      if (event.code !== 'Space') return;
      const isChatFocused = this.chatInput && document.activeElement === this.chatInput;
      if (isChatFocused) return;
      event.preventDefault();
    };
    window.addEventListener('keydown', this.gameplayKeyHandler);
  },

  bindResponsiveLayout() {
    if (this.resizeHandler) return;
    this.resizeHandler = () => this.updateResponsiveLayout();
    window.addEventListener('resize', this.resizeHandler);
    this.updateResponsiveLayout();
  },

  isCompactLayout() {
    return window.innerWidth <= 1200;
  },

  createChatToggle(parent) {
    this.chatToggleButton = create('button', {
      text: 'Chat',
      classes: 'chat-toggle-button',
      parent,
      events: {
        click: () => this.toggleChatPanel(),
      },
    });
  },

  toggleChatPanel() {
    if (!this.isCompactLayout()) return;
    this.isChatOpen = !this.isChatOpen;
    this.updateResponsiveLayout();
  },

  updateResponsiveLayout() {
    if (!this.layout || !this.chatToggleButton) return;
    const isCompact = this.isCompactLayout();
    this.layout.classList.toggle('compact-layout', isCompact);

    if (!isCompact) {
      this.layout.classList.remove('chat-open');
      this.chatToggleButton.style.display = 'none';
      this.isChatOpen = false;
      return;
    }

    this.chatToggleButton.style.display = 'inline-flex';
    this.layout.classList.toggle('chat-open', this.isChatOpen);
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
    if (this.resetButton) this.resetButton.disabled = !this.isHost();
  },

  isHost() {
    return this.hostId !== null && this.hostId === this.localPlayerId;
  },

  resetGame() {
    if (!this.isHost()) return;
    networkClient.send('resetGame', {});
  },

  exitGame() {
    networkClient.disconnect();
    setScene(NicknameScene);
  },

  resetForState(state) {
    this.lastResetNonce = state.resetNonce;
    this.isPaused = false;
    this.isMenuOpen = false;
    this.gameOverModal.style.display = 'none';
    this.lastLives = null;
    this.lastPlayersLives.clear();
    this.lastInputs = { dir: null, space: false };

    if (this.mapContainer) {
      this.mapContainer.innerHTML = '';
    }
    this.tileElements = [];
    for (const [, el] of this.playerSprites.entries()) {
      el.remove();
    }
    this.playerSprites.clear();
    this.serverPositions.clear();
    this.displayPositions.clear();
    this.animationTime.clear();
    this.prevPlayerPositions.clear();
    this.prevVisualStates.clear();
    this.updateMenuState();
  },

  updateLivesDisplay(players) {
    this.hud.innerHTML = '';

    // Create container for all players' lives
    const livesContainer = document.createElement('div');
    livesContainer.className = 'multiplayer-lives-container';
    const playerCount = players.length;
    livesContainer.classList.add(`players-${playerCount}`);
    
    // Sort players: local player first, then by ID
    const sortedPlayers = [...players].sort((a, b) => {
      if (a.id === this.localPlayerId) return -1;
      if (b.id === this.localPlayerId) return 1;
      return a.id - b.id;
    });

    for (const player of sortedPlayers) {
      const playerLivesDiv = document.createElement('div');
      playerLivesDiv.className = 'player-lives-row';
      
      // Add special styling for local player
      if (player.id === this.localPlayerId) {
        playerLivesDiv.classList.add('local-player');
      }

      // Add dead player styling if lives are 0
      const isDead = player.lives <= 0;
      if (isDead) {
        playerLivesDiv.classList.add('dead-player');
      }
      
      // Player name/nickname
      const nameSpan = document.createElement('span');
      nameSpan.className = 'player-name';
      nameSpan.textContent = player.id === this.localPlayerId
        ? 'You: '
        : `${player.nickname || `Player ${player.id}`}: `;
      playerLivesDiv.appendChild(nameSpan);

      if (isDead) {
        // Dead player indicator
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
    
    this.hud.appendChild(livesContainer);
  },

  createChatPanel(parent) {
    const chatPanel = create('div', {
      classes: ['chat-panel', 'game-chat-panel', 'chat-panel-corner'],
      parent,
    });

    const chatHeader = create('div', {
      classes: 'chat-header',
      parent: chatPanel,
    });

    create('h3', {
      text: 'Match Chat',
      classes: 'panel-title',
      parent: chatHeader,
    });

    this.chatMessagesContainer = create('div', {
      classes: 'chat-messages',
      parent: chatPanel,
    });

    const inputArea = create('div', {
      classes: 'chat-input-area',
      parent: chatPanel,
    });

    this.chatInput = create('input', {
      attributes: {
        type: 'text',
        placeholder: 'Type a message...',
        maxlength: '160',
      },
      classes: 'chat-input',
      parent: inputArea,
    });
  },

  bindChatEvents() {
    if (!this.chatInput) return;
    this.chatInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.repeat) {
        event.preventDefault();
        const message = this.chatInput.value.trim();
        if (!message) return;
        this.sendChatMessage(message);
        this.chatInput.value = '';
      }
    });
  },

  addChatMessage(sender, message, isSystem = false) {
    if (!this.chatMessagesContainer || !message) return;
    const msgDiv = create('div', {
      classes: isSystem ? ['chat-message', 'system'] : 'chat-message',
      parent: this.chatMessagesContainer,
    });

    create('span', {
      text: `${sender}:`,
      classes: 'sender',
      parent: msgDiv,
    });

    create('span', {
      text: message,
      classes: 'text',
      parent: msgDiv,
    });

    this.chatMessagesContainer.scrollTop = this.chatMessagesContainer.scrollHeight;
  },

  sendChatMessage(message) {
    const now = Date.now();
    if (message === this.lastChatSentMessage && (now - this.lastChatSentAt) < 400) {
      return;
    }
    this.lastChatSentMessage = message;
    this.lastChatSentAt = now;
    networkClient.send('chat', { message });
  },

  update(dt) {
    if (this.isPaused) {
      return;
    }
    const isChatFocused = this.chatInput && document.activeElement === this.chatInput;

    // Get local player's current display position
    const localPlayer = this.playerSprites.get(this.localPlayerId);
    const localDisplayPos = this.displayPositions.get(this.localPlayerId);
    
    // Check if local player is grid-aligned (at tile center)
    let isGridAligned = true;
    if (localDisplayPos) {
      const rowOffset = Math.abs(localDisplayPos.rowPrecise - Math.round(localDisplayPos.rowPrecise));
      const colOffset = Math.abs(localDisplayPos.colPrecise - Math.round(localDisplayPos.colPrecise));
      isGridAligned = rowOffset < 0.0001 && colOffset < 0.0001;
    }

    // Detect all currently pressed directions
    const dirsPressed = {
      w: !isChatFocused && isKeyDown('w'),
      s: !isChatFocused && isKeyDown('s'),
      a: !isChatFocused && isKeyDown('a'),
      d: !isChatFocused && isKeyDown('d')
    };

    // Determine direction based on grid alignment and key presses
    let dir = null;
    let alternateDir = null;
    if (isGridAligned) {
      // Grid-aligned: detect all pressed and allow alternates
      dir = dirsPressed.w ? 'up'
        : dirsPressed.s ? 'down'
        : dirsPressed.a ? 'left'
        : dirsPressed.d ? 'right'
        : null;

      // Determine alternate direction (for two-button presses)
      if (dir) {
        // Primary direction detected, check for secondary
        if (dir !== 'up' && dirsPressed.w) alternateDir = 'up';
        else if (dir !== 'down' && dirsPressed.s) alternateDir = 'down';
        else if (dir !== 'left' && dirsPressed.a) alternateDir = 'left';
        else if (dir !== 'right' && dirsPressed.d) alternateDir = 'right';
      }
    } else {
      // Mid-tile: maintain current direction if still pressed, otherwise no input
      if (this.lastInputs.dir === 'up' && dirsPressed.w) dir = 'up';
      else if (this.lastInputs.dir === 'down' && dirsPressed.s) dir = 'down';
      else if (this.lastInputs.dir === 'left' && dirsPressed.a) dir = 'left';
      else if (this.lastInputs.dir === 'right' && dirsPressed.d) dir = 'right';
      else dir = null; // Stop if momentum key is released
    }

    const now = performance.now();
    const shouldSend = dir && (dir !== this.lastInputs.dir || (now - this.lastMoveSentAt) > 40);
    if (shouldSend) {
      // Send primary direction and alternate if different
      const movePayload = { direction: dir };
      if (alternateDir && alternateDir !== dir) {
        movePayload.alternateDirection = alternateDir;
      }
      networkClient.send('move', movePayload);
      this.lastInputs.dir = dir;
      this.lastMoveSentAt = now;
    }
    if (!dir) {
      this.lastInputs.dir = null;
    }

    const spaceDown = !isChatFocused && isKeyDown(' ');
    if (spaceDown && !this.lastInputs.space) {
      networkClient.send('placeBomb', {});
    }
    this.lastInputs.space = spaceDown;

    // Client-side smooth movement: interpolate toward server positions using 3 tiles/sec speed
    // Track if any direction key is currently held
    const currentDir = isChatFocused ? null
      : isKeyDown('w') ? 'up'
        : isKeyDown('s') ? 'down'
        : isKeyDown('a') ? 'left'
        : isKeyDown('d') ? 'right'
        : null;

    for (const [id, el] of this.playerSprites.entries()) {
      const target = this.serverPositions.get(id);
      if (!target) continue;

      const current = this.displayPositions.get(id) || { rowPrecise: target.rowPrecise, colPrecise: target.colPrecise };
      const speed = this.speedTilesPerSec * dt;
      let newRow = current.rowPrecise;
      let newCol = current.colPrecise;

      // Smooth interpolation toward target (same logic as player.js)
      if (Math.abs(newRow - target.rowPrecise) > 0.0001) {
        const dir = target.rowPrecise > newRow ? 1 : -1;
        const remaining = Math.abs(target.rowPrecise - newRow);
        const step = Math.min(speed, remaining);
        newRow += dir * step;
      } else if (Math.abs(newCol - target.colPrecise) > 0.0001) {
        const dir = target.colPrecise > newCol ? 1 : -1;
        const remaining = Math.abs(target.colPrecise - newCol);
        const step = Math.min(speed, remaining);
        newCol += dir * step;
      }

      // Check if player is moving (position hasn't reached target yet)
      const isMoving = Math.abs(newRow - target.rowPrecise) > 0.0001 || Math.abs(newCol - target.colPrecise) > 0.0001;
      
      // Also check if player is between grid cells (not on a whole number position)
      // This catches cases where the server just sent an update
      const isBetweenCells = (Math.abs(target.rowPrecise - Math.round(target.rowPrecise)) > 0.0001) ||
                             (Math.abs(target.colPrecise - Math.round(target.colPrecise)) > 0.0001);
      
      // For local player: animate if input is being held OR moving
      // For remote players: animate if they're moving OR between cells (smooth movement indicator)
      const shouldAnimate = (id === this.localPlayerId && currentDir) || isMoving || isBetweenCells;
      
      // Update per-player animation time
      if (shouldAnimate) {
        const currentAnimTime = this.animationTime.get(id) || 0;
        this.animationTime.set(id, currentAnimTime + dt);
      } else {
        this.animationTime.set(id, 0);
      }

      const animTime = this.animationTime.get(id) || 0;
      const totalFrames = 4;
      const frameIndex = shouldAnimate ? Math.floor((animTime / this.frameDuration) % totalFrames) + 1 : 1;

      // Performance optimization: only update DOM if visual state changed
      const newTransform = `translate(${newCol * TILE_SIZE}px, ${newRow * TILE_SIZE}px)`;
      const isInvulnerable = target.invulnerabilityTimer > 0;
      const isDead = !target.isAlive;
      const prevState = this.prevVisualStates.get(id);
      
      if (!prevState || 
          prevState.dir !== target.lastMoveDir || 
          prevState.frame !== frameIndex || 
          prevState.transform !== newTransform ||
          prevState.invuln !== isInvulnerable ||
          prevState.dead !== isDead) {
        
        // Hide dead players (death animation phase)
        if (!prevState || prevState.dead !== isDead) {
          if (isDead) {
            el.style.display = 'none';
          } else {
            el.style.display = 'block';
          }
        }
        
        // Only remove/add classes that actually changed
        if (!prevState || prevState.dir !== target.lastMoveDir) {
          el.classList.remove('player-dir-up','player-dir-down','player-dir-left','player-dir-right');
          el.classList.add(`player-dir-${target.lastMoveDir}`);
        }
        
        if (!prevState || prevState.frame !== frameIndex) {
          el.classList.remove('frame-1','frame-2','frame-3','frame-4');
          el.classList.add(`frame-${frameIndex}`);
        }
        
        if (!prevState || prevState.transform !== newTransform) {
          el.style.transform = newTransform;
        }

        // Add/remove invulnerability blinking class
        if (!prevState || prevState.invuln !== isInvulnerable) {
          if (isInvulnerable) {
            el.classList.add('invulnerable');
          } else {
            el.classList.remove('invulnerable');
          }
        }
        
        // Cache the new visual state
        this.prevVisualStates.set(id, {
          dir: target.lastMoveDir,
          frame: frameIndex,
          transform: newTransform,
          invuln: isInvulnerable,
          dead: isDead
        });
      }

      this.prevPlayerPositions.set(id, { rowPrecise: newRow, colPrecise: newCol });
      this.displayPositions.set(id, { rowPrecise: newRow, colPrecise: newCol });
    }
  },

  onGameOver(payload) {
    // Handle game over
    if (payload && payload.winner) {
      this.gameOverMsg.textContent = `Winner: ${payload.winner}`;
    } else {
      this.gameOverMsg.textContent = 'Game Over';
    }
    this.gameOverModal.style.display = 'flex';
    
    // If this is a true game end (not just a reset), disconnect and go home after a delay
    if (payload && payload.endGame) {
      setTimeout(() => {
        networkClient.disconnect();
        setScene(NicknameScene);
      }, 3000); // Give 3 seconds to see the winner message
    }
  },

  render() {
    // Visuals are updated in onGameState; we keep this for future effects.
  },

};

export default GameSceneMultiplayer;
