# Bomberman DOM

A web-based Bomberman game built with DOM manipulation and WebSockets. Battle against other players or AI in real-time until only one player (or team) is left standing.

## Game Photos

<p align="center">
  <img src="./image1.png" alt="Bomberman game screenshot 1" width="49%" />
  <img src="./image2.png" alt="Bomberman game screenshot 2" width="49%" />
</p>

---

## Game Modes

| Mode | Description |
|------|-------------|
| **Solo** | 1 human player versus up to 3 AI opponents |
| **PvP** | 2–4 human players battle each other |
| **2v2** | 4 human players split into two teams of 2 |

---

## How to Run

### Prerequisites
- Node.js installed
- A modern browser (Chrome, Firefox, Safari, Edge)

### Setup

```bash
git clone https://learn.reboot01.com/git/mshaban/bomberman-dom.git
cd bomberman-dom
npm install
npm start
```

Then open `http://localhost:3000` in your browser.

---

## How to Play

1. Enter a **nickname** and pick a **character**
2. Select a game mode (Solo, PvP, or 2v2)
3. Wait in the lobby for players to join
4. Press **Ready** when the timer starts
5. Last player (or team) with lives remaining wins

### Controls

| Action | Key |
|--------|-----|
| Move Up | W |
| Move Down | S |
| Move Left | A |
| Move Right | D |
| Place Bomb | Space |
| Open Chat | Enter |
| Menu | Escape |

---

## Game Rules

- Each player starts with **3 lives** in a corner of the map
- Place bombs to destroy blocks and eliminate other players
- Last player (or last team in 2v2) with lives remaining wins
- In **Solo mode**: survive and eliminate all AI opponents

### Lobby Auto-Start

- **2–3 players joined**: 20-second wait, then a 10-second countdown begins
- **4 players joined**: 10-second countdown begins immediately

---

## Map

- **Walls**: permanent, indestructible, always in the same positions
- **Blocks**: randomly generated each game, can be destroyed by bombs
- **Safe zones**: guaranteed clear space around each player's spawn corner

---

## Power-ups

Destroying a block has a 40% chance to drop a power-up. Each power-up lasts **20 seconds**.

| Power-up | Effect |
|----------|--------|
| 💣 Bombs | +1 simultaneous bomb |
| 🔥 Flames | +1 explosion range in all 4 directions |
| ⚡ Speed | Increases movement speed |

---

## Chat

A real-time chat panel is available in both the lobby and during the game. Press **Enter** to open/send a message. Chat is powered by WebSockets.

---

## Architecture

```
bomberman-dom/
├── server.js                  # HTTP + WebSocket server (entry point)
├── main.js                    # Client entry point
├── public/                    # Static assets (HTML, CSS, images)
└── src/
    ├── framework/             # Custom mini-framework
    │   ├── dom.js             # DOM helpers (create, clear)
    │   ├── render.js          # Game loop (requestAnimationFrame)
    │   ├── state.js           # Scene manager
    │   ├── input.js           # Keyboard input
    │   ├── network.js         # WebSocket client
    │   └── profiler.js        # Performance profiling
    ├── game/                  # Shared game logic
    │   ├── player.js          # Player movement, power-ups (solo)
    │   ├── bomb.js            # Bomb logic (solo)
    │   ├── map.js             # Map generation
    │   └── powerup.js        # Power-up types
    ├── scenes/                # UI screens
    │   ├── nickname.js        # Nickname + mode selection
    │   ├── lobby.js           # Solo lobby
    │   ├── lobby-multiplayer.js
    │   ├── game.js            # Solo game scene
    │   └── game-multiplayer.js # Multiplayer game scene
    └── server/                # Server-side logic
        ├── GameServer.js      # Lobby, game loop, teams
        ├── GameState.js       # Server game state (movement, bombs, power-ups)
        └── AIController.js    # AI logic for solo mode
```

### Key Technical Points

- **No Canvas or WebGL** — all rendering is pure DOM manipulation
- **Custom framework** — built from scratch (`src/framework/`)
- **requestAnimationFrame** — drives the 60fps client render loop
- **Fixed timestep** — server game loop runs at 60 ticks/sec with stable `dt`
- **WebSockets** (`ws` library) — real-time state sync and chat
- **Client-side interpolation** — smooth player movement between server ticks
- **Performance monitor** — live FPS counter visible during gameplay

---

## Performance

The game targets **60 FPS at all times**:
- DOM updates are diffed — only changed elements are touched each frame
- Server broadcasts game state at 60fps (drops to 30fps only under extreme load)
- Frame drop detection and low-performance mode built into the render loop

---

## Browser Support

Chrome, Firefox, Safari, Edge — any modern browser with WebSocket support.
