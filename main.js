import { setScene } from "./src/framework/state.js";
import { startLoop } from "./src/framework/render.js";
import { initInput } from "./src/framework/input.js";
import NicknameScene from "./src/scenes/nickname.js";

initInput();
setScene(NicknameScene);
startLoop();
