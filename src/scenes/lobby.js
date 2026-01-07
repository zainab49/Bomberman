import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import GameScene from './game.js';
import NicknameScene, { playerNickname } from './nickname.js';

const LobbyScene = {
  players: [],
  countdown: 0,
  isCountingDown: false,
  chatMessages: [],
  socket: null,
  playerId: null,
  mode: 'coop',
  timerPhase: null,

  init() {
    const root = getRoot();
    clear(root);
    
    // Initialize with no players until server assigns an id
    this.players = [];
    
    this.createUI();
    this.bindEvents();
    this.mode = null;
    this.setMode('coop');
  },

  createUI() {
    const root = getRoot();
    
    // Main container
    const container = create("div", {
      classes: "lobby-page",
      parent: root
    });

    // Header
    const header = create("div", {
      classes: "lobby-header",
      parent: container
    });

    const topRow = create("div", {
      classes: "lobby-top-row",
      parent: header
    });

    this.backButton = create("button", {
      text: "<-",
      classes: "lobby-back-button",
      parent: topRow,
      events: {
        click: () => {
          this.disconnectSocket();
          setScene(NicknameScene);
        }
      }
    });

    this.modeToggle = create("div", {
      classes: "mode-toggle",
      parent: topRow
    });

    this.soloButton = create("button", {
      text: "Solo",
      classes: ["mode-button", "is-active"],
      parent: this.modeToggle,
      events: {
        click: () => this.setMode('solo')
      }
    });

    this.coopButton = create("button", {
      text: "Co-Op",
      classes: "mode-button",
      parent: this.modeToggle,
      events: {
        click: () => this.setMode('coop')
      }
    });

    create("h1", {
      text: "GAME LOBBY",
      classes: "lobby-title",
      parent: header
    });

    create("p", {
      text: "Ready to test the game!",
      classes: "lobby-subtitle",
      parent: header
    });

    // Simple test start button
    const testButton = create("button", {
      text: "🎮 START GAME (TEST MODE)",
      classes: "test-start-button",
      parent: header,
      events: {
        click: () => {
          console.log("Starting game in test mode...");
          setScene(GameScene);
        }
      }
    });

    // Main content
    const content = create("div", {
      classes: "lobby-content",
      parent: container
    });

    // Left panel
    const mainPanel = create("div", {
      classes: "lobby-main",
      parent: content
    });

    // Players panel
    this.createPlayersPanel(mainPanel);

    // Status panel
    this.createStatusPanel(mainPanel);

    // Right panel - Chat
    this.createChatPanel(content);
  },

  createPlayersPanel(parent) {
    const playersPanel = create("div", {
      classes: "players-panel",
      parent: parent
    });

    create("h2", {
      text: "Players",
      classes: "panel-title",
      parent: playersPanel
    });

    this.playersGrid = create("div", {
      classes: "players-grid",
      parent: playersPanel
    });

    this.updatePlayersDisplay();
  },

  createStatusPanel(parent) {
    this.statusPanel = create("div", {
      classes: "lobby-status",
      parent: parent
    });

    this.updateStatusDisplay();
  },

  createChatPanel(parent) {
    const chatPanel = create("div", {
      classes: "chat-panel",
      parent: parent
    });

    // Chat header
    const chatHeader = create("div", {
      classes: "chat-header",
      parent: chatPanel
    });

    create("h3", {
      text: "Chat",
      classes: "panel-title",
      parent: chatHeader
    });

    // Messages area
    this.chatMessagesContainer = create("div", {
      classes: "chat-messages",
      parent: chatPanel
    });

    // Input area
    const inputArea = create("div", {
      classes: "chat-input-area",
      parent: chatPanel
    });

    this.chatInput = create("input", {
      attributes: {
        type: "text",
        placeholder: "Type a message...",
        maxlength: "100"
      },
      classes: "chat-input",
      parent: inputArea
    });

    this.addChatMessage("System", "Connecting to server...");
  },

  bindEvents() {
    // Chat input
    this.chatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && this.chatInput.value.trim()) {
        this.sendChatMessage(this.chatInput.value.trim());
        this.chatInput.value = '';
      }
    });
  },

  setMode(mode) {
    if (this.mode === mode) {
      return;
    }

    this.mode = mode;
    this.isCountingDown = false;
    this.countdown = 0;
    this.timerPhase = null;

    this.soloButton.classList.toggle('is-active', mode === 'solo');
    this.coopButton.classList.toggle('is-active', mode === 'coop');

    if (mode === 'solo') {
      this.disconnectSocket();
      this.players = [{ nickname: playerNickname, id: 1, ready: true }];
      this.addChatMessage("System", "Solo mode active.");
      this.updatePlayersDisplay();
      this.updateStatusDisplay();
      return;
    }

    this.players = [];
    this.addChatMessage("System", "Connecting to server...");
    this.connectSocket();
  },

  connectSocket() {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${protocol}://${window.location.host}`;
    this.socket = new WebSocket(wsUrl);

    this.socket.addEventListener('open', () => {
      this.addChatMessage("System", "Connected to server.");
      this.sendSocket({ type: 'join', nickname: playerNickname });
    });

    this.socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      if (message.type === 'welcome') {
        this.playerId = message.id;
        this.upsertPlayer({ id: message.id, nickname: playerNickname, ready: true });
        this.updatePlayersDisplay();
        this.updateStatusDisplay();
        return;
      }

      if (message.type === 'player_joined' || message.type === 'player-joined') {
        this.upsertPlayer({
          id: message.id,
          nickname: message.nickname || `Player ${message.id}`,
          ready: true
        });
        this.addChatMessage("System", `${message.nickname || `Player ${message.id}`} joined the lobby!`);
        this.updatePlayersDisplay();
        this.updateStatusDisplay();
        return;
      }

      if (message.type === 'player_left' || message.type === 'player-left') {
        this.removePlayer(message.id);
        this.addChatMessage("System", `${message.nickname || `Player ${message.id}`} left the lobby.`);
        this.updatePlayersDisplay();
        this.updateStatusDisplay();
        return;
      }

      if (message.type === 'playerCount') {
        this.updateStatusDisplay();
        return;
      }

      if (message.type === 'lobby_timer') {
        this.timerPhase = message.phase;
        this.isCountingDown = message.phase === 'countdown';
        this.countdown = typeof message.seconds === 'number' ? message.seconds : this.countdown;
        this.updateStatusDisplay();
        return;
      }

      if (message.type === 'countdown_complete') {
        this.timerPhase = null;
        this.isCountingDown = false;
        this.updateStatusDisplay();
        return;
      }

      if (message.type === 'broadcast-test') {
        this.addChatMessage("Server", message.message);
        return;
      }

      if (message.type === 'chat') {
        const sender = message.nickname || `Player ${message.id}`;
        this.addChatMessage(sender, message.text);
      }
    });

    this.socket.addEventListener('close', () => {
      this.addChatMessage("System", "Disconnected from server.");
    });

    this.socket.addEventListener('error', () => {
      this.addChatMessage("System", "WebSocket error.");
    });
  },

  disconnectSocket() {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.timerPhase = null;
    this.isCountingDown = false;
    this.countdown = 0;
  },

  sendSocket(payload) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
    }
  },

  updatePlayersDisplay() {
    // Clear existing slots
    clear(this.playersGrid);

    // Create 4 player slots
    for (let i = 0; i < 4; i++) {
      const player = this.players[i];
      const slot = create("div", {
        classes: player ? "player-slot occupied" : "player-slot empty",
        parent: this.playersGrid
      });

      if (player) {
        create("div", {
          text: player.nickname,
          classes: "player-name",
          parent: slot
        });
        create("div", {
          text: player.ready ? "Ready" : "Not Ready",
          classes: "player-status",
          parent: slot
        });
      } else {
        create("div", {
          text: "Waiting for player...",
          classes: "player-status",
          parent: slot
        });
      }
    }
  },

  updateStatusDisplay() {
    clear(this.statusPanel);

    const playerCount = this.players.length;
    const readyCount = this.players.filter(p => p.ready).length;

    create("div", {
      text: this.mode === 'solo' ? "Solo Mode" : `${playerCount}/4 Players`,
      classes: "player-count",
      parent: this.statusPanel
    });

    if (this.mode === 'solo') {
      create("div", {
        text: "Play solo or switch to Co-Op.",
        classes: "countdown-text",
        parent: this.statusPanel
      });
    } else if (this.timerPhase === 'countdown') {
      create("div", {
        text: Math.ceil(this.countdown).toString(),
        classes: "countdown-timer",
        parent: this.statusPanel
      });
      create("div", {
        text: "Game starting...",
        classes: "countdown-text",
        parent: this.statusPanel
      });
    } else if (this.timerPhase === 'waiting') {
      create("div", {
        text: `Waiting window: ${Math.ceil(this.countdown)}s`,
        classes: "countdown-text",
        parent: this.statusPanel
      });
    } else if (playerCount >= 2) {
      create("div", {
        text: "Ready to start!",
        classes: "countdown-text",
        parent: this.statusPanel
      });
    } else {
      create("div", {
        text: `Waiting for ${2 - playerCount} more players...`,
        classes: "waiting-text",
        parent: this.statusPanel
      });
    }

    // Always show start button for development
    create("button", {
      text: "Start Game",
      classes: "debug-button",
      parent: this.statusPanel,
      events: {
        click: () => {
          console.log("Start Game button clicked");
          try {
            setScene(GameScene);
            console.log("Scene change attempted");
          } catch (error) {
            console.error("Error starting game:", error);
            alert("Error starting game: " + error.message);
          }
        }
      }
    });
  },

  addChatMessage(sender, message) {
    const msgDiv = create("div", {
      classes: "chat-message",
      parent: this.chatMessagesContainer
    });

    create("span", {
      text: sender + ":",
      classes: "sender",
      parent: msgDiv
    });

    create("span", {
      text: message,
      classes: "text",
      parent: msgDiv
    });

    // Scroll to bottom
    this.chatMessagesContainer.scrollTop = this.chatMessagesContainer.scrollHeight;
  },

  sendChatMessage(message) {
    if (this.mode === 'solo') {
      this.addChatMessage(playerNickname, message);
      return;
    }

    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendSocket({ type: 'chat', text: message });
    } else {
      this.addChatMessage(playerNickname, message);
    }
  },

  upsertPlayer(player) {
    const index = this.players.findIndex(p => p.id === player.id);
    if (index === -1) {
      this.players.push(player);
    } else {
      this.players[index] = { ...this.players[index], ...player };
    }
  },

  removePlayer(playerId) {
    this.players = this.players.filter(player => player.id !== playerId);
  },

  startCountdown() {
    this.isCountingDown = true;
    this.countdown = 10;
    this.addChatMessage("System", "Game starting in 10 seconds!");
  },

  update(dt) {
    if (this.mode === 'solo') {
      return;
    }
  },

  render() {
    // Static scene - no continuous rendering needed
  }
};

export default LobbyScene;
