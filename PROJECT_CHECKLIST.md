# ✅ Bomberman Project – Full Task List (From Start to Finish)

## ✅ PHASE 0 — Project Setup & Rules (DO THIS FIRST)

- [x] Re-read project instructions carefully
- [x] Confirm no canvas / no WebGL / no external frameworks
- [x] Confirm must use your mini-framework
- [x] Define target FPS = 60 FPS
- [x] Decide browser support (Chrome / Firefox)
- [x] Create project repository
- [x] Setup project folder structure
- [x] Add a simple README with project description

## ✅ PHASE 1 — Mini-Framework Preparation

(Before writing any game code)

- [x] Review your framework architecture
- [x] Verify DOM diffing / rendering works
- [x] Verify state updates don't re-render everything
- [x] Add timing utility (frame delta / FPS counter)
- [x] Add requestAnimationFrame game loop hook
- [x] Add event system for:
  - [x] Keyboard events
  - [ ] Network events
- [x] Add routing / scene system:
  - [x] Nickname page
  - [x] Lobby
  - [x] Game scene

✔️ **Checkpoint**: Can render a box and move it at 60fps.

## 🟥 PHASE 2 — WebSocket Backend (Minimal First)

(Multiplayer backbone)

- [ ] Create WebSocket server
- [ ] Handle client connections
- [ ] Assign player IDs
- [ ] Handle client disconnections
- [ ] Broadcast messages to clients
- [ ] Create message protocol:
  - [ ] JOIN
  - [ ] LEAVE
  - [ ] CHAT
  - [ ] GAME_UPDATE
  - [ ] START_GAME

✔️ **Checkpoint**: Two browsers can connect and exchange messages.

## � PHASE 3 — Nickname & Lobby System

(No game yet)

- [x] Create nickname input page
- [x] Validate nickname (non-empty, unique)
- [ ] Send nickname to server
- [x] Create lobby page
- [ ] Display connected players
- [ ] Player counter (2–4 players)
- [ ] Implement 20-second wait logic
- [ ] Implement 10-second countdown
- [ ] Auto-start game after countdown

✔️ **Checkpoint**: Game moves from Lobby → Game automatically.

## 🟥 PHASE 4 — Game Scene Setup

(Render before logic)

- [ ] Create game scene container
- [ ] Define tile grid system
- [ ] Set fixed map size
- [ ] Render empty grid (DOM only)
- [ ] Add CSS grid / absolute positioning
- [ ] Ensure full map visible on screen

✔️ **Checkpoint**: You see a grid, nothing interactive yet.

## ✅ PHASE 5 — Map Generation

(Static + Random)

- [x] Define wall positions (fixed)
- [x] Define destructible block logic
- [x] Generate random blocks
- [x] Clear safe spawn spaces
- [x] Store map as data structure
- [x] Render walls & blocks via framework
- [x] Prevent players from spawning inside blocks

✔️ **Checkpoint**: Map renders correctly and consistently.

## � PHASE 6 — Player System

(Core gameplay)

- [x] Create player entity model
  - [x] id
  - [x] nickname
  - [x] position
  - [x] speed
  - [x] lives (3)
- [x] Spawn players in corners
- [x] Handle keyboard movement
- [x] Implement collision detection
  - [x] Walls
  - [x] Blocks
  - [x] Bombs
- [ ] Sync player movement via WebSockets
- [x] Display player sprites
- [x] Handle player death
- [x] Remove dead players
- [x] Detect last player alive

✔️ **Checkpoint**: Players can move smoothly & collide correctly.

## � PHASE 7 — Bomb System

(Most critical system)

- [x] Add bomb placement input
- [x] Limit bombs per player
- [x] Place bomb on tile grid
- [x] Add bomb timer
- [ ] Trigger explosion
- [ ] Create flame propagation logic
- [ ] Stop flames on walls
- [ ] Destroy destructible blocks
- [ ] Damage players in explosion
- [ ] Remove bomb after explosion
- [ ] Sync bombs via WebSockets

✔️ **Checkpoint**: Bombs behave exactly like Bomberman.

## 🟥 PHASE 8 — Power-Up System

(After core bombs work)

- [ ] Define power-up types:
  - [ ] Extra Bomb
  - [ ] Flame Range
  - [ ] Speed
- [ ] Randomly spawn power-ups from blocks
- [ ] Render power-ups
- [ ] Detect player pickup
- [ ] Apply power-up effects
- [ ] Sync power-ups across clients

✔️ **Checkpoint**: Power-ups modify gameplay correctly.

## 🟥 PHASE 9 — Lives & Game End Logic

(Win / Lose rules)

- [ ] Reduce life when hit
- [ ] Add temporary invincibility (optional)
- [ ] Remove player at 0 lives
- [ ] Display remaining lives
- [ ] Detect game over
- [ ] Show winner screen
- [ ] Prevent input after game end

✔️ **Checkpoint**: Game ends correctly every time.

## 🟥 PHASE 10 — Chat System

(Multiplayer requirement)

- [ ] Add chat UI
- [ ] Send chat messages via WebSocket
- [ ] Display sender nickname
- [ ] Show messages in real-time
- [ ] Disable chat before nickname entry

✔️ **Checkpoint**: Chat works during lobby & gameplay.

## 🟥 PHASE 11 — Performance & Optimization

(Mandatory)

- [ ] Ensure game loop uses requestAnimationFrame
- [ ] Avoid unnecessary DOM updates
- [ ] Batch DOM writes
- [ ] Measure FPS
- [ ] Ensure 60 FPS stable
- [ ] Profile with DevTools
- [ ] Fix frame drops

✔️ **Checkpoint**: Smooth at all times.

## 🟥 PHASE 12 — Edge Cases & Stability

(Polish)

- [ ] Handle player disconnect mid-game
- [ ] Handle page refresh
- [ ] Prevent desync
- [ ] Handle simultaneous bomb explosions
- [ ] Prevent cheating (basic validation)
- [ ] Graceful server shutdown

## 🟥 PHASE 13 — Bonus Features (Optional)

(Only if base is 100% solid)

- [ ] AI opponent
- [ ] Team mode
- [ ] Extra power-ups
- [ ] Ghost mechanics
- [ ] Co-op win condition

## ✅ FINAL CHECKLIST BEFORE SUBMISSION

- [ ] Runs at 60fps ✅
- [ ] No canvas / WebGL ✅
- [ ] Multiplayer works ✅
- [ ] Chat works ✅
- [ ] Only one winner ✅
- [ ] Clean code ✅
- [ ] README updated ✅