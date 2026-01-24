# Bomberman DOM - TODO List

## 🔴 **Critical Requirements (Must Fix)**

### Performance & FPS Monitoring
- [x] **Implement visible FPS counter** - Display real-time FPS on screen
- [ ] **Add frame drop detection** - Monitor and alert for performance issues
- [ ] **Performance profiling integration** - Dev tools for measuring code speed
- [ ] **Ensure consistent 60 FPS** - Both client and server side
- [ ] **Server tick rate optimization** - Maintain 60fps server-side game loop

### Game Mechanics Gaps
- [ ] **Fix corner spawn positioning** - Verify players spawn in actual map corners
- [ ] **Implement safe spawn areas** - Ensure players can't be trapped by immediate bombs
- [ ] **Complete random block generation** - Verify blocks are truly randomized on map
- [ ] **Random power-up drop system** - Chance-based drops when blocks destroyed
- [ ] **Last man standing detection** - Proper game ending logic
- [ ] **Victory screen/announcement** - End game UI and winner display
- [ ] **Post-game lobby return** - Game restart mechanism

## 🟡 **Important Features (Should Add)**

### Server Performance
- [ ] **Server-side game state validation** - Anti-cheat measures
- [ ] **Lag compensation** - Better prediction/reconciliation
- [ ] **Reconnection handling** - Handle player disconnects gracefully

### User Experience
- [ ] **Improve game UI** - Better HUD, cleaner layouts
- [ ] **Add sound effects** - Audio feedback for actions
- [ ] **Enhanced visual feedback** - Better animations and effects
- [ ] **Error handling** - Better error recovery throughout app
- [ ] **Configuration management** - Make hard-coded values configurable

## 🟢 **Bonus Features (Nice to Have)**

### AI System
- [ ] **Complete AI Controller implementation** - Finish AI player logic
- [ ] **Solo + Co-Op mode** - AI opponents for single/coop play

### Advanced Power-ups
- [ ] **Bomb Push** - Ability to throw bombs after placement
- [ ] **Bomb Pass** - Ability to pass through bombs
- [ ] **Block Pass** - Ability to pass through blocks (not walls)
- [ ] **Detonator** - Choose when bomb explodes with key press
- [ ] **1 Up** - Extra life power-up
- [ ] **Power-up drops on death** - Players drop power-ups when killed

### Game Modes
- [ ] **Team mode (2v2)** - Two players vs two players
- [ ] **Ghost mode after death** - Dead players as ghosts who can revive others
- [ ] **Different maps** - Multiple map layouts/themes

### Code Quality
- [ ] **Add code documentation** - Better comments throughout codebase
- [ ] **Implement testing framework** - Unit tests for game logic
- [ ] **Code refactoring** - Clean up and optimize existing code

## ✅ **Completed Features**
- [x] DOM-based rendering framework
- [x] RequestAnimationFrame game loop
- [x] Input handling system
- [x] WebSocket networking
- [x] Multiplayer lobby system
- [x] Player movement and positioning
- [x] Basic bomb mechanics
- [x] Map generation with walls/blocks
- [x] Power-ups system (bombs, flames, speed)
- [x] Player lives system (3 lives)
- [x] Chat functionality
- [x] Server-client synchronization
- [x] Room codes and player waiting system