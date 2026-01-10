import { GameState } from './GameState.js';

/**
 * Game server manager
 * Handles WebSocket connections, player management, lobby, and game loop
 */
export class GameServer {
  constructor() {
    this.gameState = new GameState();
    this.clients = new Map(); // playerId -> { ws, nickname, character, ready }
    this.nextPlayerId = 1;
    this.maxPlayers = 4;
    this.gameTickRate = 60; // FPS
    this.isRunning = false;
    this.inLobby = true;
    this.MIN_PLAYERS_TO_START = 1; // Allow single player with AI
  }

  /**
   * Handle new player connection
   */
  handleNewConnection(ws) {
    const playerId = this.nextPlayerId++;
    console.log(`[Server] New connection: Player ${playerId}`);

    // Add client to map
    this.addClient(playerId, ws);

    ws.on('message', (data) => {
      try {
        this.handleMessage(playerId, JSON.parse(data));
      } catch (err) {
        console.error(`[Server] Message parse error from Player ${playerId}:`, err);
      }
    });

    ws.on('close', () => {
      this.handleDisconnection(playerId);
    });

    ws.on('error', (err) => {
      console.error(`[Server] WebSocket error from Player ${playerId}:`, err);
    });

    return playerId;
  }

  /**
   * Add client before joining
   */
  addClient(playerId, ws) {
    this.clients.set(playerId, { ws, ready: false });
  }

  /**
   * Handle incoming messages from clients
   */
  handleMessage(playerId, message) {
    const { type, payload } = message;

    switch (type) {
      case 'join':
        this.playerJoin(playerId, payload.nickname, payload.character);
        break;
      case 'setReady':
        this.setPlayerReady(playerId, payload.ready);
        break;
      case 'move':
        if (!this.inLobby) this.gameState.movePlayer(playerId, payload.direction);
        break;
      case 'placeBomb':
        if (!this.inLobby) this.gameState.placeBomb(playerId);
        break;
      default:
        console.warn(`[Server] Unknown message type: ${type} from Player ${playerId}`);
    }
  }

  /**
   * Handle player join
   */
  playerJoin(playerId, nickname, character) {
    if (this.gameState.players.size >= this.maxPlayers) {
      console.log(`[Server] Game full, rejecting Player ${playerId}`);
      const ws = this.clients.get(playerId)?.ws;
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'error', payload: { message: 'Game is full' } }));
        ws.close();
      }
      return;
    }

    // Add to game state (lobby mode)
    const player = this.gameState.addPlayer(playerId, nickname, character);
    const client = this.clients.get(playerId);
    if (client) {
      client.nickname = nickname;
      client.character = character;
      client.ready = false;
    }

    const ws = this.clients.get(playerId)?.ws;

    if (ws && ws.readyState === 1) {
      // Send confirmation
      ws.send(JSON.stringify({
        type: 'joinSuccess',
        payload: { playerId, player },
      }));

      // Broadcast updated lobby state
      this.broadcastLobbyState();
    }
  }

  /**
   * Set player ready status
   */
  setPlayerReady(playerId, ready) {
    const client = this.clients.get(playerId);
    if (client) {
      client.ready = ready;
      console.log(`[Server] Player ${playerId} ready: ${ready}`);
      this.broadcastLobbyState();

      // Check if game should start
      this.checkGameStart();
    }
  }

  /**
   * Check if game should start
   */
  checkGameStart() {
    if (!this.inLobby) return;

    const readyPlayers = Array.from(this.clients.values()).filter(c => c.ready).length;
    const totalHumanPlayers = Array.from(this.clients.values()).length;

    console.log(`[Server] Ready: ${readyPlayers}/${totalHumanPlayers} human players`);

    // Start game when all human players are ready (AI players will be added automatically)
    if (readyPlayers >= this.MIN_PLAYERS_TO_START && readyPlayers === totalHumanPlayers) {
      console.log('[Server] All human players ready, starting game with AI!');
      this.startGame();
    }
  }

  /**
   * Start game
   */
  startGame() {
    // Add AI players to fill up to 4 total players
    this.addAIPlayers();
    
    this.inLobby = false;
    this.isRunning = true;
    console.log(`[Server] Game started with ${this.gameState.players.size} players`);
    this.broadcastMessage('gameStart', {});
    this.gameLoop();
  }

  /**
   * Add AI players to reach desired player count
   */
  addAIPlayers() {
    const targetPlayerCount = 3; // 1 human + 2 AI for testing
    const currentPlayers = this.gameState.players.size;
    const aiCharacters = ['frost', 'sage', 'ninja']; // Different characters for AI
    
    for (let i = currentPlayers; i < targetPlayerCount && i < this.maxPlayers; i++) {
      const aiId = -1000 - i; // Use negative IDs for AI players
      const aiNickname = `AI_${i}`;
      const aiCharacter = aiCharacters[i % aiCharacters.length];
      
      // Add AI player to game state
      const aiPlayer = this.gameState.addPlayer(aiId, aiNickname, aiCharacter);
      
      // Mark as AI for future reference (could be used for AI logic)
      aiPlayer.isAI = true;
      
      console.log(`[Server] Added AI player: ${aiNickname} (${aiCharacter})`);
    }
  }

  /**
   * Stop game loop
   */
  stopGame() {
    this.isRunning = false;
    this.inLobby = true;
    this.gameState = new GameState();
  }

  /**
   * Handle player disconnection
   */
  handleDisconnection(playerId) {
    console.log(`[Server] Player ${playerId} disconnected`);
    this.gameState.removePlayer(playerId);
    this.clients.delete(playerId);

    // Broadcast updated state
    if (this.inLobby) {
      this.broadcastLobbyState();
    } else {
      this.broadcastGameState();
    }

    // Check win condition
    const winner = this.gameState.getWinner();
    if (winner) {
      this.broadcastMessage('gameOver', { winner: winner.nickname });
      this.stopGame();
    }
  }

  /**
   * Broadcast lobby state
   */
  broadcastLobbyState() {
    const players = Array.from(this.gameState.players.values()).map(p => ({
      id: p.id,
      nickname: p.nickname,
      character: p.character,
      ready: this.clients.get(p.id)?.ready || false,
    }));

    const message = JSON.stringify({ type: 'lobbyState', payload: { players } });

    for (const [, client] of this.clients) {
      if (client.ws && client.ws.readyState === 1) {
        client.ws.send(message);
      }
    }
  }

  /**
   * Main game loop
   */
  gameLoop() {
    const dt = 1 / this.gameTickRate;

    const tick = () => {
      if (!this.isRunning) return;

      // Update player movement
      for (const [playerId] of this.gameState.players) {
        this.gameState.updatePlayerMovement(playerId, dt);
      }

      // Update bombs
      this.gameState.updateBombs(dt);

      // Update explosions
      this.gameState.updateExplosions(dt);

      // Update respawns
      this.gameState.updateRespawns(dt);

      // Check powerup collection
      this.gameState.checkPowerupCollection();

      // Check win condition
      const aliveCount = Array.from(this.gameState.players.values()).filter(p => p.lives > 0).length;
      if (aliveCount <= 1) {
        const winner = this.gameState.getWinner();
        if (winner) {
          this.broadcastMessage('gameOver', { winner: winner.nickname });
          this.stopGame();
          return;
        }
      }

      // Broadcast state to all clients
      this.broadcastGameState();

      // Next tick
      setTimeout(tick, 1000 / this.gameTickRate);
    };

    tick();
  }

  /**
   * Broadcast full game state to all clients
   */
  broadcastGameState() {
    const state = this.gameState.getState();
    const message = JSON.stringify({ type: 'gameState', payload: state });

    for (const [, client] of this.clients) {
      if (client.ws && client.ws.readyState === 1) { // OPEN
        client.ws.send(message);
      }
    }
  }

  /**
   * Broadcast message to all clients
   */
  broadcastMessage(type, payload) {
    const message = JSON.stringify({ type, payload });

    for (const [, client] of this.clients) {
      if (client.ws && client.ws.readyState === 1) { // OPEN
        client.ws.send(message);
      }
    }
  }
}
