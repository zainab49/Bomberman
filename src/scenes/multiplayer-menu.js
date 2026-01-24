import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import { networkClient } from '../framework/network.js';
import LobbyScene from './lobby-multiplayer.js';
import NicknameScene from './nickname.js';

let selectedMultiplayerMode = 'normal';
let joinRoomCode = '';

const MultiplayerMenuScene = {
  init() {
    const root = getRoot();
    clear(root);
    this.createUI();
  },

  createUI() {
    const root = getRoot();

    const container = create('div', {
      classes: 'mode-page',
      parent: root,
    });

    const header = create('div', {
      classes: 'lobby-header',
      parent: container,
    });

    create('h1', {
      text: 'MULTIPLAYER',
      classes: 'lobby-title',
      parent: header,
    });

    create('p', {
      text: 'Host a match or join with a room code',
      classes: 'lobby-subtitle',
      parent: header,
    });

    const content = create('div', {
      classes: 'mode-content',
      parent: container,
    });

    const hostPanel = create('div', {
      classes: 'mode-panel',
      parent: content,
    });

    create('h2', {
      text: 'Host Game',
      classes: 'panel-title',
      parent: hostPanel,
    });

    create('p', {
      text: 'Choose the game type to create.',
      classes: 'mode-text',
      parent: hostPanel,
    });

    create('button', {
      text: 'Host Normal (Free For All)',
      classes: 'mode-button',
      parent: hostPanel,
      events: {
        click: () => this.startHost('normal'),
      },
    });

    create('button', {
      text: 'Host 2 vs 2 Teams',
      classes: 'mode-button',
      parent: hostPanel,
      events: {
        click: () => this.startHost('teams'),
      },
    });

    const joinPanel = create('div', {
      classes: 'mode-panel',
      parent: content,
    });

    create('h2', {
      text: 'Join Game',
      classes: 'panel-title',
      parent: joinPanel,
    });

    this.roomCodeInput = create('input', {
      attributes: {
        type: 'text',
        placeholder: 'Enter 6-digit room code',
        maxlength: '6',
        autocomplete: 'off',
      },
      classes: 'mode-input',
      parent: joinPanel,
    });
    this.roomCodeInput.addEventListener('input', () => {
      this.roomCodeInput.classList.remove('error');
      this.roomCodeError.classList.remove('show');
    });

    this.roomCodeError = create('div', {
      text: 'Room code must be 6 digits',
      classes: 'error-message',
      parent: joinPanel,
    });

    create('button', {
      text: 'Join Match',
      classes: 'mode-button',
      parent: joinPanel,
      events: {
        click: () => this.startJoin(),
      },
    });

    create('button', {
      text: 'Back',
      classes: ['back-button', 'back-button-top'],
      parent: container,
      events: {
        click: () => setScene(NicknameScene),
      },
    });
  },

  startHost(mode) {
    selectedMultiplayerMode = mode;
    joinRoomCode = '';
    setScene(LobbyScene);
  },

  validateRoomCode(code) {
    return /^\d{6}$/.test(code);
  },

  startJoin() {
    const code = this.roomCodeInput.value.trim();
    if (!this.validateRoomCode(code)) {
      this.roomCodeInput.classList.add('error');
      this.roomCodeError.classList.add('show');
      this.roomCodeInput.focus();
      return;
    }
    this.roomCodeInput.classList.remove('error');
    this.roomCodeError.classList.remove('show');

    selectedMultiplayerMode = null;
    joinRoomCode = code;
    setScene(LobbyScene);
  },

  update() {},
  render() {},
};

export default MultiplayerMenuScene;
export { selectedMultiplayerMode, joinRoomCode };
