import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import GameScene from './game.js';
import NicknameScene from './nickname.js';
import { playerNickname, playerCharacter } from './nickname.js';

const LobbyScene = {
  init() {
    const root = getRoot();
    clear(root);
    
    console.log(`[Solo Lobby] Initializing for player: ${playerNickname}, character: ${playerCharacter}`);
    
    this.createUI();
    this.bindEvents();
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
      text: "SOLO MODE",
      classes: "lobby-title",
      parent: header
    });

    create("p", {
      text: `Battle against AI - Good luck, ${playerNickname}!`,
      classes: "lobby-subtitle",
      parent: header
    });

    // Main content
    const content = create("div", {
      classes: "lobby-content",
      parent: container
    });

    // Main panel
    const mainPanel = create("div", {
      classes: "lobby-main",
      parent: content
    });

    // Game info section
    const infoSection = create("div", {
      classes: "solo-info-section",
      parent: mainPanel
    });

    create("h2", {
      text: "Ready to Play?",
      classes: "panel-title",
      parent: infoSection
    });

    create("div", {
      classes: "solo-player-info",
      parent: infoSection,
      text: `Player: ${playerNickname}`
    });

    create("div", {
      classes: "solo-difficulty-info",
      parent: infoSection,
      text: `Mode: Solo Practice`
    });

    // Start button
    this.startButton = create("button", {
      text: "🎮 Start Game",
      classes: "start-game-button",
      parent: infoSection,
      events: {
        click: () => this.handleStartGame()
      }
    });

    // Back button
    this.backButton = create("button", {
      text: "⬅️ Back",
      classes: "back-button",
      parent: infoSection,
      events: {
        click: () => this.goBack()
      }
    });
  },

  bindEvents() {
    // Events bound in createUI through create function
  },

  handleStartGame() {
    console.log('[Solo Lobby] Starting game...');
    this.startButton.disabled = true;
    this.startButton.textContent = "Starting...";
    
    setTimeout(() => {
      setScene(GameScene);
    }, 500);
  },

  goBack() {
    setScene(NicknameScene);
  },

  update(dt) {
    // No continuous updates needed for solo lobby
  },

  render() {
    // Static scene - no rendering needed after initialization
  }
};

export default LobbyScene;