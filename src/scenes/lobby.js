import { getRoot, clear, create } from '../framework/dom.js';
import { setScene } from '../framework/state.js';
import GameScene from './game.js';

const LobbyScene = {
  init() {
    const root = getRoot();
    clear(root);
    create("h1", { text: "Lobby", parent: root });
    create("button", {
      text: "Start Debug Game",
      parent: root,
      events: {
        click: () => {
          setScene(GameScene);
        }
      }
    });
  },

  update(dt) {},

  render() {}
};

export default LobbyScene;