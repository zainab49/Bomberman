import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import GameScene from './game.js';
import { playerNickname } from './nickname.js';

const LobbyScene = {
  players: [],
  countdown: 0,
  isCountingDown: false,
  chatMessages: [],

  init() {
    const root = getRoot();
    clear(root);
    
    // Initialize with current player
    this.players = [{ nickname: playerNickname, id: 1, ready: true }];
    
    this.createUI();
    this.bindEvents();
    this.startPlayerSimulation(); // Simulate other players joining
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

    // Add welcome message
    this.addChatMessage("System", `${playerNickname} joined the lobby!`);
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
      text: `${playerCount}/4 Players`,
      classes: "player-count",
      parent: this.statusPanel
    });

    if (this.isCountingDown) {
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
    this.addChatMessage(playerNickname, message);
    // TODO: Send to server when WebSocket is implemented
  },

  startPlayerSimulation() {
    // Simulate players joining over time for demo
    const botNames = ["BombBot", "ExplosiveAI", "DetonatorPro"];
    let botIndex = 0;

    const addBot = () => {
      if (this.players.length < 4 && botIndex < botNames.length) {
        this.players.push({
          nickname: botNames[botIndex],
          id: this.players.length + 1,
          ready: true
        });
        botIndex++;
        
        this.addChatMessage("System", `${botNames[botIndex - 1]} joined the lobby!`);
        this.updatePlayersDisplay();
        this.updateStatusDisplay();

        if (this.players.length >= 2 && !this.isCountingDown) {
          this.startCountdown();
        }
      }
    };

    // Add bots at intervals
    setTimeout(() => addBot(), 3000);
    setTimeout(() => addBot(), 6000);
  },

  startCountdown() {
    this.isCountingDown = true;
    this.countdown = 10;
    this.addChatMessage("System", "Game starting in 10 seconds!");
  },

  update(dt) {
    if (this.isCountingDown) {
      this.countdown -= dt;
      
      if (this.countdown <= 0) {
        setScene(GameScene);
        return;
      }
      
      this.updateStatusDisplay();
    }
  },

  render() {
    // Static scene - no continuous rendering needed
  }
};

export default LobbyScene;