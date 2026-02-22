import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import GameScene from './game.js';
import NicknameScene from './nickname.js';
import { playerNickname, playerCharacter } from './nickname.js';
import { getSoloAiCount, setSoloAiCount } from './solo-settings.js';

const LobbyScene = {
  init() {
    const root = getRoot();
    clear(root);
    this.selectedAiCount = getSoloAiCount();
    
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

    // Player nickname
    create("div", {
      classes: "solo-player-info",
      parent: infoSection,
      text: `Player: ${playerNickname}`
    });

    // AI Opponents title
    create("h3", {
      text: "AI Opponents",
      classes: "solo-ai-title",
      parent: infoSection
    });

    // AI count buttons
    this.aiCountButtonsContainer = create("div", {
      classes: "ai-count-buttons",
      parent: infoSection
    });

    this.aiCountButtons = [1, 2, 3].map((count) => {
      const buttonClasses = ["ai-count-button"];
      if (count === this.selectedAiCount) buttonClasses.push("selected");
      return create("button", {
        text: `${count}`,
        classes: buttonClasses,
        attributes: { type: "button" },
        parent: this.aiCountButtonsContainer,
        events: {
          click: () => this.selectAiCount(count)
        }
      });
    });

    // Ready to play heading
    create("h2", {
      text: "Ready to Play?",
      classes: "solo-ready-title",
      parent: infoSection
    });

    // Button container for side-by-side layout
    const buttonContainer = create("div", {
      classes: "solo-button-group",
      parent: infoSection
    });

    // Start button
    this.startButton = create("button", {
      text: "🎮 Start Game",
      classes: "start-game-button",
      parent: buttonContainer,
      events: {
        click: () => this.handleStartGame()
      }
    });

    // Back button
    this.backButton = create("button", {
      text: "⬅️ Back",
      classes: "back-button",
      parent: buttonContainer,
      events: {
        click: () => this.goBack()
      }
    });
  },

  bindEvents() {
    // Events bound in createUI through create function
  },

  selectAiCount(count) {
    this.selectedAiCount = count;
    this.aiCountButtons.forEach((button, index) => {
      const buttonCount = index + 1;
      if (buttonCount === count) {
        button.classList.add('selected');
      } else {
        button.classList.remove('selected');
      }
    });
  },

  handleStartGame() {
    setSoloAiCount(this.selectedAiCount);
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