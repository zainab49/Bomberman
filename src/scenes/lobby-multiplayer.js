import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import { networkClient } from '../framework/network.js';
import GameSceneMultiplayer from './game-multiplayer.js';
import NicknameScene, { playerCharacter, playerNickname } from './nickname.js';

const LobbyScene = {
  players: [],
  isReady: false,
  gameState: null,

  async init() {
    const root = getRoot();
    clear(root);

    console.log('[Lobby] Initializing...');

    // Try to connect to server
    try {
      await networkClient.connect();
    } catch (err) {
      console.error('[Lobby] Failed to connect to server:', err);
      this.showError('Failed to connect to server');
      return;
    }

    // Set up message handlers
    this.setupMessageHandlers();

    // Create UI
    this.createUI();

    // Send join message
    networkClient.send('join', {
      nickname: playerNickname,
      character: playerCharacter,
    });
  },

  setupMessageHandlers() {
    networkClient.on('joinSuccess', (payload) => {
      console.log('[Lobby] Join successful:', payload);
      this.gameState = payload;
    });

    networkClient.on('lobbyState', (payload) => {
      console.log('[Lobby] Received lobby state:', payload);
      this.players = payload.players || [];
      this.updatePlayersDisplay();
    });

    networkClient.on('gameStart', (payload) => {
      console.log('[Lobby] Game starting!');
      this.startGame();
    });

    networkClient.on('error', (payload) => {
      console.error('[Lobby] Server error:', payload.message);
      this.showError(payload.message);
    });
  },

  createUI() {
    const root = getRoot();

    // Main container
    const container = create('div', {
      classes: 'lobby-page',
      parent: root,
    });

    // Header
    const header = create('div', {
      classes: 'lobby-header',
      parent: container,
    });

    create('h1', {
      text: 'GAME LOBBY',
      classes: 'lobby-title',
      parent: header,
    });

    create('p', {
      text: 'Waiting for players...',
      classes: 'lobby-subtitle',
      parent: header,
    });

    // Main content
    const content = create('div', {
      classes: 'lobby-content',
      parent: container,
    });

    // Players panel
    const mainPanel = create('div', {
      classes: 'lobby-main',
      parent: content,
    });

    create('h2', {
      text: 'Connected Players',
      classes: 'panel-title',
      parent: mainPanel,
    });

    this.playersGrid = create('div', {
      classes: 'players-grid',
      parent: mainPanel,
    });

    // Controls panel
    const controlsPanel = create('div', {
      classes: 'controls-panel',
      parent: mainPanel,
    });

    create('h2', {
      text: 'Ready?',
      classes: 'panel-title',
      parent: controlsPanel,
    });

    this.readyButton = create('button', {
      text: '⏱️ I am Ready',
      classes: 'ready-button',
      parent: controlsPanel,
      events: {
        click: () => this.toggleReady(),
      },
    });

    this.backButton = create('button', {
      text: '⬅️ Back',
      classes: 'back-button',
      parent: controlsPanel,
      events: {
        click: () => this.goBack(),
      },
    });

    this.errorDisplay = create('div', {
      classes: 'error-display',
      styles: { display: 'none' },
      parent: container,
    });
  },

  updatePlayersDisplay() {
    if (!this.playersGrid) return;

    this.playersGrid.innerHTML = '';

    for (const player of this.players) {
      const playerCard = create('div', {
        classes: ['player-card', player.ready ? 'ready' : 'not-ready'],
        parent: this.playersGrid,
      });

      create('div', {
        classes: 'player-name',
        text: player.nickname,
        parent: playerCard,
      });

      create('div', {
        classes: 'player-character',
        text: `Character: ${player.character}`,
        parent: playerCard,
      });

      create('div', {
        classes: 'player-status',
        text: player.ready ? '✅ Ready' : '⏳ Not Ready',
        parent: playerCard,
      });
    }

    // Update ready button state
    if (this.readyButton) {
      if (this.isReady) {
        this.readyButton.textContent = '✅ Ready (click to unready)';
        this.readyButton.classList.add('ready');
      } else {
        this.readyButton.textContent = '⏱️ I am Ready';
        this.readyButton.classList.remove('ready');
      }
    }
  },

  toggleReady() {
    this.isReady = !this.isReady;
    networkClient.send('setReady', { ready: this.isReady });
    this.updatePlayersDisplay();
  },

  startGame() {
    setScene(GameSceneMultiplayer);
  },

  goBack() {
    networkClient.disconnect();
    setScene(NicknameScene);
  },

  showError(message) {
    if (this.errorDisplay) {
      this.errorDisplay.textContent = `Error: ${message}`;
      this.errorDisplay.style.display = 'block';
    }
  },

  update(dt) {
    // Could add lobby countdown or other updates here
  },

  render() {
    // UI is handled by DOM elements
  },
};

export default LobbyScene;
