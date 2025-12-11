import { getRoot, clear, create } from '../framework/dom.js';

const GameScene = {
  init() {
    const root = getRoot();
    clear(root);
    create("h1", { text: "Game Scene (test)", parent: root });
  },

  update(dt) {},

  render() {}
};

export default GameScene;