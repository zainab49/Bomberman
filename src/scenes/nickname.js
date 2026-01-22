import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import LobbyScene from './lobby-multiplayer.js';
import LobbySceneSolo from './lobby.js';

// Global variables to store nickname, character choice, and game mode
let playerNickname = "";
let playerCharacter = "mystic";
let gameMode = "multiplayer"; // "multiplayer" or "solo"
let playerRoomCode = "";

const NicknameScene = {
  init() {
    const root = getRoot();
    clear(root);
    this.createUI();
    this.bindEvents();
  },

  createUI() {
    const root = getRoot();
    this.characters = [
      { id: "mystic", name: "Mystic", image: "characters/mystic.png" },
      { id: "frost", name: "Frost", image: "characters/frost.png" },
      { id: "aero", name: "Aero", image: "characters/aero.png" },
      { id: "chestnut", name: "Chestnut", image: "characters/chestnut.png" },
      { id: "sage", name: "Sage", image: "characters/sage.png" },
      { id: "ninja", name: "Ninja", image: "characters/ninja.png" },
      { id: "ivy", name: "Ivy", image: "characters/ivy.png" },
      { id: "violet", name: "Violet", image: "characters/violet.png" },
      { id: "mint", name: "Mint", image: "characters/mint.png" },
      { id: "goldie", name: "Goldie", image: "characters/goldie.png" },
      { id: "mocha", name: "Mocha", image: "characters/mocha.png" },
      { id: "aqua", name: "Aqua", image: "characters/aqua.png" },
      { id: "fox", name: "Fox", image: "characters/fox.png" },
      { id: "nova", name: "Nova", image: "characters/nova.png" },
      { id: "sky", name: "Sky", image: "characters/sky.png" }
    ];
    this.selectedCharacterId = this.characters[0].id;
    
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

    const roomCodeGroup = create("div", {
      classes: "input-group",
      parent: formContainer
    });

    this.roomCodeInput = create("input", {
      attributes: {
        type: "text",
        placeholder: "Room code (6 digits, leave blank to host)",
        maxlength: "6",
        autocomplete: "off"
      },
      classes: ["nickname-input", "room-code-input"],
      parent: roomCodeGroup
    });

    this.roomCodeError = create("div", {
      text: "Room code must be 6 digits",
      classes: "error-message",
      parent: roomCodeGroup
    });

    // Character select
    const characterSelect = create("div", {
      classes: "character-select",
      parent: formContainer
    });

    create("h3", {
      text: "Choose Your Character",
      classes: "character-title",
      parent: characterSelect
    });

    const characterOptions = create("div", {
      classes: "character-options",
      parent: characterSelect
    });

    this.characterButtons = this.characters.map((character, index) => {
      const classes = ["character-option"];
      if (index === 0) {
        classes.push("selected");
      }
      const button = create("button", {
        classes,
        attributes: { type: "button" },
        parent: characterOptions,
        events: {
          click: () => this.selectCharacter(character.id)
        }
      });

      create("div", {
        classes: ["character-preview", `character-${character.id}`],
        parent: button
      });

      create("div", {
        text: character.name,
        classes: "character-name",
        parent: button
      });

      return button;
    });

    // Button container for Join Lobby and Solo Mode
    const buttonContainer = create("div", {
      classes: "button-container",
      parent: formContainer
    });

    this.startButton = create("button", {
      text: "Join Lobby",
      classes: "start-button",
      parent: buttonContainer
    });

    this.soloButton = create("button", {
      text: "Solo Mode",
      classes: "solo-button",
      parent: buttonContainer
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
    // Start button click (Join Lobby)
    this.startButton.addEventListener('click', () => {
      gameMode = "multiplayer";
      this.handleStartGame();
    });

    // Solo button click
    this.soloButton.addEventListener('click', () => {
      gameMode = "solo";
      this.handleStartGame();
    });

    // Enter key on input
    this.nicknameInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        gameMode = "multiplayer"; // Default to multiplayer on Enter key
        this.handleStartGame();
      }
    });

    // Input validation on typing
    this.nicknameInput.addEventListener('input', () => {
      this.validateInput();
    });

    this.roomCodeInput.addEventListener('input', () => {
      this.validateRoomCode();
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

  validateRoomCode() {
    if (gameMode === "solo") {
      return true;
    }
    const rawCode = this.roomCodeInput.value.trim();
    const isValid = rawCode.length === 0 || (/^\d{6}$/.test(rawCode));

    if (this.roomCodeInput.value.length > 0 && !isValid) {
      this.roomCodeInput.classList.add('error');
      this.roomCodeError.classList.add('show');
    } else {
      this.roomCodeInput.classList.remove('error');
      this.roomCodeError.classList.remove('show');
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

  selectCharacter(characterId) {
    this.selectedCharacterId = characterId;
    this.characterButtons.forEach((button, index) => {
      const isSelected = this.characters[index].id === characterId;
      if (isSelected) {
        button.classList.add('selected');
      } else {
        button.classList.remove('selected');
      }
    });
  },

  handleStartGame() {
    const nickname = this.nicknameInput.value.trim();
    const roomCode = this.roomCodeInput.value.trim();
    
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

    if (gameMode === "multiplayer" && !this.validateRoomCode()) {
      this.roomCodeInput.focus();
      return;
    }

    // Disable buttons and show loading state
    this.startButton.disabled = true;
    this.soloButton.disabled = true;
    this.startButton.textContent = "Starting...";
    this.soloButton.textContent = "Starting...";
    
    playerNickname = nickname;
    playerCharacter = this.selectedCharacterId;
    playerRoomCode = roomCode;
    
    console.log(`[Nickname] Starting ${gameMode} mode with nickname: ${nickname}, character: ${this.selectedCharacterId}`);
    
    // Route to appropriate scene based on game mode
    const targetScene = gameMode === "solo" ? LobbySceneSolo : LobbyScene;
    
    // Small delay for better UX
    setTimeout(() => {
      setScene(targetScene);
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
export { playerNickname, playerCharacter, gameMode, playerRoomCode };
