import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import LobbyScene from './lobby.js';

// Global variable to store nickname
let playerNickname = "";

const NicknameScene = {
  init() {
    const root = getRoot();
    clear(root);
    this.createUI();
    this.bindEvents();
  },

  createUI() {
    const root = getRoot();
    
    // Main container
    const container = create("div", {
      classes: "nickname-page",
      parent: root
    });

    // Game title
    create("h1", {
      text: "BOMBERMAN",
      classes: "game-title",
      parent: container
    });

    create("p", {
      text: "Battle until only one survives!",
      classes: "game-subtitle",
      parent: container
    });

    // Form container
    const formContainer = create("div", {
      classes: "nickname-form",
      parent: container
    });

    create("h2", {
      text: "Enter Your Nickname",
      classes: "form-title",
      parent: formContainer
    });

    // Input group
    const inputGroup = create("div", {
      classes: "input-group",
      parent: formContainer
    });

    this.nicknameInput = create("input", {
      attributes: {
        type: "text",
        placeholder: "Enter your nickname...",
        maxlength: "12",
        autocomplete: "off"
      },
      classes: "nickname-input",
      parent: inputGroup
    });

    this.errorMessage = create("div", {
      text: "Please enter a valid nickname (2-12 characters)",
      classes: "error-message",
      parent: inputGroup
    });

    this.startButton = create("button", {
      text: "Start Game",
      classes: "start-button",
      parent: formContainer
    });

    // Game features
    const features = create("div", {
      classes: "game-features",
      parent: formContainer
    });

    create("h3", {
      text: "Game Features",
      classes: "features-title",
      parent: features
    });

    const featuresList = create("ul", {
      classes: "features-list",
      parent: features
    });

    const featuresData = [
      "Multiplayer battles (2-4 players)",
      "Real-time chat system",
      "Power-ups and explosions",
      "Smooth 60 FPS gameplay"
    ];

    featuresData.forEach(feature => {
      create("li", {
        text: feature,
        parent: featuresList
      });
    });
  },

  bindEvents() {
    // Start button click
    this.startButton.addEventListener('click', () => {
      this.handleStartGame();
    });

    // Enter key on input
    this.nicknameInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.handleStartGame();
      }
    });

    // Input validation on typing
    this.nicknameInput.addEventListener('input', () => {
      this.validateInput();
    });

    // Focus input on load
    setTimeout(() => {
      this.nicknameInput.focus();
    }, 100);
  },

  validateInput() {
    const nickname = this.nicknameInput.value.trim();
    const isValid = nickname.length >= 2 && nickname.length <= 12 && /^[a-zA-Z0-9_]+$/.test(nickname);
    
    if (this.nicknameInput.value.length > 0 && !isValid) {
      this.showError(true);
    } else {
      this.showError(false);
    }
    
    return isValid;
  },

  showError(show) {
    if (show) {
      this.nicknameInput.classList.add('error');
      this.errorMessage.classList.add('show');
    } else {
      this.nicknameInput.classList.remove('error');
      this.errorMessage.classList.remove('show');
    }
  },

  handleStartGame() {
    const nickname = this.nicknameInput.value.trim();
    
    if (!nickname) {
      this.errorMessage.textContent = "Please enter a nickname";
      this.showError(true);
      this.nicknameInput.focus();
      return;
    }

    if (!this.validateInput()) {
      this.errorMessage.textContent = "Nickname must be 2-12 characters (letters, numbers, underscore only)";
      this.showError(true);
      this.nicknameInput.focus();
      return;
    }

    // Disable button and show loading state
    this.startButton.disabled = true;
    this.startButton.textContent = "Starting...";
    
    playerNickname = nickname;
    
    // Small delay for better UX
    setTimeout(() => {
      setScene(LobbyScene);
    }, 500);
  },

  update(dt) {
    // This scene doesn't need continuous updates
  },

  render() {
    // Static scene - no rendering needed after initialization
  }
};

export default NicknameScene;
export { playerNickname };
