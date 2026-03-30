import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import LobbySceneSolo from './lobby.js';
import LobbySceneMultiplayer from './lobby-multiplayer.js';

// Global variables to store nickname, character choice, and game mode
let playerNickname = "";
let playerCharacter = "mystic";
let gameMode = "multiplayer"; // "multiplayer" or "solo"
let selectedMultiplayerMode = "normal"; // "normal" or "teams"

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

    const menuSplit = create("div", {
      classes: "nickname-split",
      parent: formContainer
    });

    const leftPanel = create("div", {
      classes: "nickname-left-panel",
      parent: menuSplit
    });

    const rightPanel = create("div", {
      classes: "nickname-right-panel",
      parent: menuSplit
    });

    // Character select (left side)
    const characterSelect = create("div", {
      classes: "character-select",
      parent: leftPanel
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

    // Nickname + mode controls (right side)
    create("h2", {
      text: "Enter Your Nickname",
      classes: "form-title",
      parent: rightPanel
    });

    // Input group
    const inputGroup = create("div", {
      classes: "input-group",
      parent: rightPanel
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

    create("h3", {
      text: "Game Mode",
      classes: "mode-title",
      parent: rightPanel
    });

    // Button container for available modes
    const buttonContainer = create("div", {
      classes: "nickname-mode-buttons",
      parent: rightPanel
    });

    this.soloButton = create("button", {
      text: "SOLO",
      classes: ["solo-button", "mode-select-button"],
      parent: buttonContainer
    });

    this.pvpButton = create("button", {
      text: "P vs P",
      classes: ["start-button", "mode-select-button"],
      parent: buttonContainer
    });

    this.teamsButton = create("button", {
      text: "2 vs 2",
      classes: ["start-button", "mode-select-button"],
      parent: buttonContainer
    });

    const instructions = create("div", {
      classes: "game-instructions",
      parent: rightPanel
    });

    create("h4", {
      text: "Game Instructions",
      classes: "instructions-title",
      parent: instructions
    });

    create("p", {
      text: 'Use "W, A, S, D" to move',
      classes: "instruction-line",
      parent: instructions
    });

    create("p", {
      text: 'Use "Space" to place bomb',
      classes: "instruction-line",
      parent: instructions
    });

  },

  bindEvents() {
    this.soloButton.addEventListener('click', () => {
      gameMode = "solo";
      selectedMultiplayerMode = "normal";
      this.handleStartGame();
    });

    this.pvpButton.addEventListener('click', () => {
      gameMode = "multiplayer";
      selectedMultiplayerMode = "normal";
      this.handleStartGame();
    });

    this.teamsButton.addEventListener('click', () => {
      gameMode = "multiplayer";
      selectedMultiplayerMode = "teams";
      this.handleStartGame();
    });

    // Enter key on input
    this.nicknameInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        gameMode = "multiplayer";
        selectedMultiplayerMode = "normal";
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

    // Disable buttons and show loading state
    this.soloButton.disabled = true;
    this.pvpButton.disabled = true;
    this.teamsButton.disabled = true;
    this.soloButton.textContent = "Starting...";
    this.pvpButton.textContent = "Starting...";
    this.teamsButton.textContent = "Starting...";
    
    playerNickname = nickname;
    playerCharacter = this.selectedCharacterId;
    
    console.log(`[Nickname] Starting ${gameMode} mode with nickname: ${nickname}, character: ${this.selectedCharacterId}`);
    
    // Route to appropriate scene based on game mode
    const targetScene = gameMode === "solo" ? LobbySceneSolo : LobbySceneMultiplayer;
    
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
export { playerNickname, playerCharacter, gameMode, selectedMultiplayerMode };
