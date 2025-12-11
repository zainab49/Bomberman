# Bomberman DOM 💣

A multiplayer web-based Bomberman game built with DOM manipulation and WebSockets. Battle against up to 4 players in real-time until only one survives!

## 🎮 Game Overview

This is a multiplayer implementation of the classic Bomberman game where 2-4 players battle in an arena until only one remains standing. Players can place bombs, collect power-ups, and strategically navigate through destructible blocks and permanent walls.

## ✨ Features

### Core Gameplay
- **Multiplayer Support**: 2-4 players can join and battle
- **Real-time Communication**: Built-in chat system using WebSockets
- **Lives System**: Each player starts with 3 lives
- **Dynamic Map**: Fixed walls with randomly generated destructible blocks
- **Power-ups**: Collect bombs, flames, and speed boosts
- **Safe Spawn**: Players start in corners with guaranteed escape routes

### Performance Requirements
- **60+ FPS**: Maintains smooth gameplay at all times
- **No Frame Drops**: Optimized for consistent performance
- **requestAnimationFrame**: Proper animation loop implementation
- **Performance Monitoring**: Built-in FPS measurement tools

### Technical Implementation
- **DOM-based Rendering**: No Canvas or WebGL - pure DOM manipulation
- **Custom Framework**: Built using mini-framework project architecture
- **WebSocket Integration**: Real-time multiplayer and chat functionality
- **Responsive Design**: Fixed map view for all players

## 🚀 Getting Started

### Prerequisites
- Modern web browser (Chrome, Firefox, Safari, Edge)
- Node.js (for WebSocket server)
- Your custom mini-framework from previous project

### Installation

1. **Clone the repository**
   ```bash
   git clone https://learn.reboot01.com/git/mshaban/bomberman-dom.git
   cd bomberman-dom
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the WebSocket server**
   ```bash
   npm run server
   ```

4. **Open the game**
   ```bash
   npm start
   ```
   Or open `index.html` in your browser

### Quick Start
1. Enter your nickname on the welcome screen
2. Wait in the lobby (2-4 players needed)
3. Game starts automatically when lobby conditions are met
4. Use arrow keys to move, spacebar to place bombs
5. Chat with other players using the chat panel

## 🎯 Game Mechanics

### Players
- **Player Count**: 2-4 players per game
- **Lives**: 3 lives per player
- **Starting Position**: Players spawn in map corners
- **Movement**: Arrow keys for navigation
- **Bomb Placement**: Spacebar to drop bombs

### Map Layout
- **Fixed Walls**: Permanent obstacles that cannot be destroyed
- **Destructible Blocks**: Randomly placed blocks that can be bombed
- **Safe Zones**: Starting areas guarantee bomb escape routes
- **Power-up Spawns**: Random chance after destroying blocks

### Power-ups
| Power-up | Effect |
|----------|--------|
| 💣 **Bombs** | Increases simultaneous bomb limit by 1 |
| 🔥 **Flames** | Extends explosion range by 1 block |
| ⚡ **Speed** | Increases movement speed |

### Lobby System
- **Nickname Entry**: Required before joining
- **Player Counter**: Shows current players (max 4)
- **Auto-Start Logic**:
  - 2+ players: 20-second wait, then 10-second countdown
  - 4 players: Immediate 10-second countdown
- **Real-time Updates**: Live player count and status

## 🎮 Controls

| Action | Key |
|--------|-----|
| Move Up | ↑ (Arrow Up) |
| Move Down | ↓ (Arrow Down) |
| Move Left | ← (Arrow Left) |
| Move Right | → (Arrow Right) |
| Place Bomb | Spacebar |
| Send Chat | Enter (after typing) |

## 🏗️ Architecture

### Core Components
- **Game Engine**: Custom mini-framework implementation
- **Render System**: DOM-based with requestAnimationFrame
- **Network Layer**: WebSocket client/server architecture
- **State Management**: Real-time game state synchronization
- **Performance Monitor**: Built-in FPS and performance tracking

### File Structure
```
bomberman-dom/
├── src/
│   ├── framework/          # Custom mini-framework
│   ├── game/              # Game logic and mechanics
│   ├── network/           # WebSocket implementation
│   ├── ui/                # Interface components
│   └── utils/             # Helper functions
├── assets/                # Game assets (images, sounds)
├── server/                # WebSocket server
├── tests/                 # Unit and integration tests
└── docs/                  # Additional documentation
```

## 🚀 Performance Optimization

### Key Optimizations
- **Efficient DOM Updates**: Minimal reflows and repaints
- **Object Pooling**: Reuse game objects to reduce GC pressure
- **Event Delegation**: Optimized event handling
- **RAF Implementation**: Proper animation timing
- **State Diffing**: Only update changed elements

### Performance Monitoring
```javascript
// Built-in FPS counter
const performanceMonitor = new PerformanceMonitor();
performanceMonitor.start();
```

## 🌟 Bonus Features (Optional)

### Advanced Game Modes
- **Solo + Co-Op**: AI opponents for single/cooperative play
- **Team Mode**: 2v2 battles
- **Ghost Mode**: Post-death revival mechanics

### Extended Power-ups
- **Bomb Push**: Throw placed bombs
- **Bomb Pass**: Walk through bombs
- **Block Pass**: Phase through destructible blocks
- **Detonator**: Manual bomb detonation
- **1 Up**: Extra life
- **Power Drop**: Release power-ups on death

## 🛠️ Development

### Running Tests
```bash
npm test
```

### Development Mode
```bash
npm run dev
```

### Building for Production
```bash
npm run build
```

### Performance Analysis
```bash
npm run analyze
```

## 📱 Browser Support

| Browser | Version | Status |
|---------|---------|--------|
| Chrome | 60+ | ✅ Fully Supported |
| Firefox | 55+ | ✅ Fully Supported |
| Safari | 11+ | ✅ Fully Supported |
| Edge | 79+ | ✅ Fully Supported |

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

### Development Guidelines
- Maintain 60+ FPS performance
- Follow existing code style
- Add tests for new features
- Update documentation as needed
- Test on multiple browsers

## 📝 License

This project is licensed under the MIT License - see the [LICENSE.md](LICENSE.md) file for details.

## 🎯 Learning Objectives

This project demonstrates mastery of:
- **Performance Optimization**: 60fps gameplay with requestAnimationFrame
- **Event Loop Understanding**: Efficient JavaScript execution
- **WebSocket Implementation**: Real-time multiplayer communication
- **DOM Manipulation**: Advanced techniques without Canvas/WebGL
- **Game Architecture**: Scalable and maintainable code structure
- **Browser DevTools**: Performance profiling and debugging

## 🙏 Acknowledgments

- Classic Bomberman game mechanics
- Modern web development best practices
- Community feedback and contributions
- Performance optimization techniques