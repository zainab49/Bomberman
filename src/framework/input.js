// Internal object to track pressed keys
const keys = {};

export function initInput() {
  // Add keydown event listener
  document.addEventListener('keydown', (event) => {
    keys[event.key] = true;
  });
  
  // Add keyup event listener
  document.addEventListener('keyup', (event) => {
    keys[event.key] = false;
  });
}

export function isKeyDown(key) {
  return !!keys[key];
}