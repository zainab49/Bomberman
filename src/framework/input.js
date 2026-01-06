// Internal object to track pressed keys
const keys = {};
const justPressed = {};

export function initInput() {
  // Add keydown event listener
  document.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (!keys[key]) {
      justPressed[key] = true;
    }
    keys[key] = true;
  });
  
  // Add keyup event listener
  document.addEventListener('keyup', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys[key] = false;
    justPressed[key] = false;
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
