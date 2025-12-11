import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import LobbyScene from './lobby.js';

// Global variable to store nickname
let playerNickname = "";

const NicknameScene = {
  init() {
    const root = getRoot();
    clear(root);
    create("h1", { text: "Enter Your Nickname", parent: root });
    const input = create("input", { 
      attributes: { type: "text", placeholder: "Your nickname..." }, 
      parent: root 
    });
    create("button", { 
      text: "Start Game", 
      parent: root,
      events: {
        click: () => {
          playerNickname = input.value.trim();
          if (playerNickname) {
            setScene(LobbyScene);
          } else {
            alert("Please enter a nickname!");
          }
        }
      }
    });
  },

  update(dt) {},

  render() {}
};

export default NicknameScene;
