import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import { networkClient } from '../framework/network.js';
import GameSceneMultiplayer from './game-multiplayer.js';
import NicknameScene, { playerCharacter, playerNickname, selectedMultiplayerMode } from './nickname.js';

const LobbyScene = {
  players: [],
  isReady: false,
  gameState: null,
  lastChatSentAt: 0,
  lastChatSentMessage: '',
  gameMode: '',
  pendingStart: false,
  isChatOpen: false,
  
  // Timer state
  lobbyStartTime: 0,        // When players first entered lobby
  waitingPhase: true,       // True = waiting for players (0-20s), False = ready phase
  waitingTimeRemaining: 20, // Countdown timer for waiting phase
  readyTimeRemaining: 10,   // Countdown timer for ready phase
  showReadyButton: false,   // Whether to show ready button

  async init() {
    const root = getRoot();
    clear(root);

    console.log('[Lobby] Initializing...');

    // Reset timer state for fresh lobby session
    this.resetTimerState();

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
    this.gameMode = selectedMultiplayerMode;
    this.updateModeDisplay();

    // Send join message
    networkClient.send('join', {
      nickname: playerNickname,
      character: playerCharacter,
      gameMode: selectedMultiplayerMode,
    });
  },

  resetTimerState() {
    console.log('[Lobby] Resetting timer state for fresh session');
    this.lobbyStartTime = 0;
    this.waitingPhase = true;
    this.waitingTimeRemaining = 20;
    this.readyTimeRemaining = 10;
    this.showReadyButton = false;
    this.isReady = false;
    this.pendingStart = false;
  },

  setupMessageHandlers() {
    networkClient.on('joinSuccess', (payload) => {
      console.log('[Lobby] Join successful:', payload);
      this.gameState = payload;
      if (payload?.gameMode) {
        this.gameMode = payload.gameMode;
        this.updateModeDisplay();
      }
    });

    networkClient.on('lobbyState', (payload) => {
      console.log('[Lobby] Received lobby state:', payload);
      const prevPlayerCount = this.players.length;
      this.players = payload.players || [];
      const newPlayerCount = this.players.length;
      
      if (payload?.gameMode) {
        this.gameMode = payload.gameMode;
      }
      
      // Reset timer if we drop below 2 players or if returning from a game
      if (newPlayerCount < 2 && this.lobbyStartTime > 0) {
        console.log('[Lobby] Player count dropped below 2, resetting timer');
        this.resetTimerState();
      }
      // Also reset if this is a fresh lobby state update (like after a game)
      else if (prevPlayerCount === 0 && newPlayerCount >= 2) {
        console.log('[Lobby] Fresh lobby state with 2+ players, ensuring clean timer');
        this.resetTimerState();
      }
      
      this.updatePlayersDisplay();
      this.updateModeDisplay();
    });

    networkClient.on('gameStart', (payload) => {
      console.log('[Lobby] Server sent gameStart');
      this.pendingStart = false;
      setScene(GameSceneMultiplayer);
    });

    networkClient.on('error', (payload) => {
      console.error('[Lobby] Server error:', payload.message);
      this.pendingStart = false;
      this.showError(payload.message);
    });

    networkClient.on('chat', (payload) => {
      const sender = payload?.nickname || 'Unknown';
      const message = payload?.message || '';
      this.addChatMessage(sender, message, payload?.system);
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

    // Player counter
    this.playerCounterDisplay = create('div', {
      text: 'Players: 0/4',
      classes: 'player-counter',
      parent: header,
    });

    this.statusDisplay = create('p', {
      text: 'Waiting for players...',
      classes: 'lobby-subtitle',
      parent: header,
    });

    this.modeDisplay = create('div', {
      text: 'Mode: --',
      classes: 'lobby-room-code',
      parent: header,
    });

    // Main content
    const content = create('div', {
      classes: ['lobby-content', 'lobby-content--chat-left'],
      parent: container,
    });
    this.content = content;

    this.createChatPanel(content);
    this.bindChatEvents();
    this.createChatToggle(container);
    this.bindResponsiveLayout();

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

    this.statusPanel = create('h2', {
      text: 'Waiting for players...',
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
      styles: { display: 'none' }, // Hidden during waiting phase
    });

    this.backButton = create('button', {
      text: '⬅️ Back',
      classes: ['back-button', 'back-button-top'],
      parent: container,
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
        classes: ['player-avatar', 'character-preview', `character-${player.character}`],
        parent: playerCard,
      });

      create('div', {
        classes: 'player-name',
        text: player.nickname,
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

    // Update player counter
    if (this.playerCounterDisplay) {
      this.playerCounterDisplay.textContent = `Players: ${this.players.length}/4`;
    }

    // Update status based on phase
    this.updateLobbyStatus();
  },

  updateModeDisplay() {
    if (!this.modeDisplay) return;
    const modeText = this.gameMode === 'teams' ? '2 vs 2' : 'P vs P';
    this.modeDisplay.textContent = `Mode: ${modeText}`;
  },

  updateLobbyStatus() {
    if (!this.statusPanel) return;

    const playerCount = this.players.length;

    if (this.waitingPhase) {
      // Waiting for players phase (0-20 seconds)
      const secondsRemaining = Math.ceil(this.waitingTimeRemaining);
      this.statusPanel.textContent = `⏳ Waiting for players... ${secondsRemaining}s`;
      this.readyButton.style.display = 'none';
      this.playerCounterDisplay.textContent = `Players: ${playerCount}/4`;
    } else {
      // Ready phase (players click ready, 10-second countdown)
      const secondsRemaining = Math.ceil(this.readyTimeRemaining);
      const readyCount = this.players.filter(p => p.ready).length;
      
      this.statusPanel.textContent = `🎮 Ready Phase - ${readyCount}/${playerCount} ready (${secondsRemaining}s)`;
      this.readyButton.style.display = 'block';
      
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
    console.log('[Lobby] Client-side timer triggered game start, notifying server...');
    // Tell server to start the game
    this.pendingStart = true;
    networkClient.send('startGame', {});
  },

  goBack() {
    networkClient.disconnect();
    setScene(NicknameScene);
  },

  createChatPanel(parent) {
    const chatPanel = create('div', {
      classes: ['chat-panel', 'chat-panel-corner', 'lobby-chat-panel', 'chat-context-lobby'],
      parent,
    });

    this.chatPanel = chatPanel;

    const chatHeader = create('div', {
      classes: 'chat-header',
      parent: chatPanel,
    });

    create('h3', {
      text: 'Lobby Chat',
      classes: 'panel-title',
      parent: chatHeader,
    });

    create('p', {
      text: 'Press Enter to send',
      classes: 'chat-header-subtitle',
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

    create('span', {
      text: '>',
      classes: 'chat-input-prompt',
      parent: inputArea,
    });

    this.chatInput = create('input', {
      attributes: {
        type: 'text',
        placeholder: 'Type to chat in lobby...',
        maxlength: '160',
      },
      classes: 'chat-input',
      parent: inputArea,
    });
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

  bindResponsiveLayout() {
    if (this.resizeHandler) return;
    this.resizeHandler = () => this.updateResponsiveLayout();
    window.addEventListener('resize', this.resizeHandler);
    this.updateResponsiveLayout();
  },

  isCompactLayout() {
    return window.innerWidth <= 1200;
  },

  toggleChatPanel() {
    this.isChatOpen = !this.isChatOpen;
    this.updateResponsiveLayout();
  },

  updateResponsiveLayout() {
    if (!this.content || !this.chatToggleButton) return;
    const isCompact = this.isCompactLayout();
    this.content.classList.toggle('compact-layout', isCompact);
    this.chatToggleButton.style.display = 'inline-flex';
    this.content.classList.toggle('chat-open', this.isChatOpen);
    this.chatToggleButton.textContent = this.isChatOpen ? 'Hide Chat' : 'Chat';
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
    const isLocal = !isSystem
      && typeof sender === 'string'
      && typeof playerNickname === 'string'
      && sender.toLowerCase() === playerNickname.toLowerCase();
    const msgDiv = create('div', {
      classes: ['chat-message', isSystem ? 'system' : '', isLocal ? 'local' : ''].filter(Boolean),
      parent: this.chatMessagesContainer,
    });

    create('span', {
      text: `[${isSystem ? 'SYSTEM' : 'LOBBY'}]`,
      classes: 'channel-tag',
      parent: msgDiv,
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

  showError(message) {
    if (this.errorDisplay) {
      this.errorDisplay.textContent = `Error: ${message}`;
      this.errorDisplay.style.display = 'block';
    }
  },

  update(dt) {
    const playerCount = this.players.length;

    if (this.gameMode === 'teams' && playerCount < 4) {
      return;
    }

    // Need at least 2 players to start the 20-second waiting timer
    if (playerCount < 2) {
      // Not enough players yet - reset timer if it was started
      if (this.lobbyStartTime > 0) {
        console.log('[Lobby] Player count dropped below 2, resetting timer');
        this.resetTimerState();
      }
      return;
    }

    // Initialize timer when we first reach 2+ players
    if (this.lobbyStartTime === 0) {
      this.lobbyStartTime = Date.now();
      this.waitingTimeRemaining = 20;
      console.log('[Lobby] 2+ players joined - starting 20-second waiting phase');
    }

    if (this.waitingPhase) {
      // PHASE 1: Waiting for more players (0-20 seconds)
      // Calculate time remaining based on actual elapsed time
      const elapsedSeconds = (Date.now() - this.lobbyStartTime) / 1000;
      this.waitingTimeRemaining = Math.max(0, 20 - elapsedSeconds);
      
      // If 4 players join before 20s, move to ready phase immediately
      if (playerCount === 4) {
        console.log('[Lobby] 4 players joined - entering ready phase');
        this.enterReadyPhase();
        return;
      }

      // If 20 seconds pass, move to ready phase
      if (this.waitingTimeRemaining <= 0) {
        console.log('[Lobby] 20 second wait complete - entering ready phase');
        this.enterReadyPhase();
        return;
      }

      this.updateLobbyStatus();
    } else {
      // PHASE 2: Ready phase (players click ready, 10-second countdown)
      this.readyTimeRemaining -= dt;

      const allReady = this.players.every(p => p.ready);

      // Game starts if all are ready OR timer ends
      if ((allReady || this.readyTimeRemaining <= 0) && !this.pendingStart) {
        console.log('[Lobby] Starting game - all ready or timer ended');
        this.startGame();
        return;
      }

      this.updateLobbyStatus();
    }
  },

  enterReadyPhase() {
    this.waitingPhase = false;
    this.readyTimeRemaining = 10;
    this.showReadyButton = true;
    console.log('[Lobby] Entered ready phase - showing ready button');
    this.updateLobbyStatus();
  },

  startCountdown() {
    if (!this.isCountingDown) {
      this.isCountingDown = true;
      this.countdownTime = 10;
      console.log('[Lobby] Starting 10-second countdown');
    }
  },

  render() {
    // UI is handled by DOM elements
  },
};

export default LobbyScene;
