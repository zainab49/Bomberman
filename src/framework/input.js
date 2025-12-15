// Internal object to track pressed keys
const keys = {};
const justPressed = {};

export function initInput() {
  // Add keydown event listener
  document.addEventListener('keydown', (event) => {
    if (!keys[event.key]) {
      justPressed[event.key] = true;
    }
    keys[event.key] = true;
  });
  
  // Add keyup event listener
  document.addEventListener('keyup', (event) => {
    keys[event.key] = false;
    justPressed[event.key] = false;
  });
}

export function isKeyDown(key) {
  return !!keys[key];
}

export function isKeyJustPressed(key) {
  const result = !!justPressed[key];
  justPressed[key] = false; // Clear after reading
  return result;
}