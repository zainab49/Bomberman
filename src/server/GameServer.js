import { GameState } from './GameState.js';
import { AIController } from './AIController.js';

/**
 * Game server manager
 * Handles WebSocket connections, player management, lobby, and game loop
 */
export class GameServer {
  constructor() {
    this.gameState = new GameState();
    this.aiController = new AIController(this.gameState);
    this.clients = new Map(); // playerId -> { ws, nickname, character, ready }
    this.nextPlayerId = 1;
    this.maxPlayers = 4;
    this.gameTickRate = 60; // FPS
    this.isRunning = false;
    this.inLobby = true;
    this.MIN_PLAYERS_TO_START = 1; // Allow games with any number of human players (no AI)
    this.hostId = null;
    this.roomCode = null;
    this.resetNonce = 0;
    this.gameMode = 'multiplayer'; // 'solo' or 'multiplayer'
    this.matchType = 'normal'; // 'normal' or 'teams'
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
      case 'setGameMode':
        this.setGameMode(payload.gameMode);
        break;
      case 'join':
        this.playerJoin(playerId, payload.nickname, payload.character, payload.roomCode, payload.gameMode);
        break;
      case 'setReady':
        this.setPlayerReady(playerId, payload.ready);
        break;
      case 'startGame':
        this.startGame(playerId);
        break;
      case 'resetGame':
        this.resetGame(playerId);
        break;
      case 'chat':
        this.handleChat(playerId, payload);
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
   * Set game mode (solo or multiplayer)
   */
  setGameMode(gameMode) {
    if (gameMode === 'solo' || gameMode === 'multiplayer') {
      this.gameMode = gameMode;
      console.log(`[Server] Game mode set to: ${gameMode}`);
    } else {
      console.warn(`[Server] Invalid game mode: ${gameMode}`);
    }
  }

  /**
   * Handle player join
   */
  playerJoin(playerId, nickname, character, roomCode, gameMode) {
    if (!this.isValidJoinCode(roomCode)) {
      const ws = this.clients.get(playerId)?.ws;
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'error', payload: { message: 'Invalid room code.' } }));
        ws.close();
      }
      return;
    }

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

    if (this.hostId === null) {
      this.hostId = playerId;
      if (!this.roomCode) {
        this.roomCode = this.generateRoomCode();
      }
      if (this.isValidMatchType(gameMode)) {
        this.matchType = gameMode;
      } else {
        this.matchType = 'normal';
      }
      this.broadcastHost();
    }

    const ws = this.clients.get(playerId)?.ws;

    if (ws && ws.readyState === 1) {
      // Send confirmation
      ws.send(JSON.stringify({
        type: 'joinSuccess',
        payload: { playerId, player, roomCode: this.roomCode, gameMode: this.matchType },
      }));

      // Broadcast updated lobby state
      this.broadcastLobbyState();
      this.broadcastSystemMessage(`${nickname} joined the lobby.`);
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

      // Game start is now controlled by client's lobby timer, not by ready status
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
  startGame(requesterId = null) {
    if (this.matchType === 'teams') {
      const humanCount = this.clients.size;
      if (humanCount < 4) {
        if (typeof requesterId === 'number') {
          this.sendToPlayer(requesterId, 'error', { message: '2 vs 2 needs 4 players.' });
        }
        return;
      }
    }

    console.log(`[Game Start Debug] Starting ${this.gameMode} game with ${this.gameState.players.size} human players`);

    // Add AI players only in solo mode
    this.addAIPlayers();

    if (this.matchType === 'teams') {
      this.assignTeams();
    }

    console.log(`[Game Start Debug] ${this.gameMode} mode: ${this.gameState.players.size} total players`);

    // Debug: Log all player states for verification
    this.logPlayerStates();

    this.inLobby = false;
    this.isRunning = true;
    this.gameState.resetNonce = this.resetNonce;
    console.log(`[Server] ${this.gameMode} game started with ${this.gameState.players.size} players`);

    // Send game state to all clients to ensure they see all players
    this.broadcastMessage('gameState', this.gameState.getState());
    this.broadcastMessage('gameStart', {});
    this.gameLoop();
  }

  /**
   * Add AI players to reach desired player count (called when game starts)
   */
  addAIPlayers() {
    // Only add AI players in solo mode
    if (this.gameMode !== 'solo') {
      console.log('[Server] Multiplayer mode - no AI players will be added');
      return;
    }
    
    const targetPlayerCount = 4; // Solo mode: 1 human + 3 AI
    const currentPlayers = this.gameState.players.size;
    const aiCharacters = ['frost', 'sage', 'ninja']; // Different characters for AI
    
    console.log(`[AI Debug] Solo mode - Current players: ${currentPlayers}, Target: ${targetPlayerCount}`);
    
    for (let i = currentPlayers; i < targetPlayerCount && i < this.maxPlayers; i++) {
      const aiId = -1000 - i; // Use negative IDs for AI players
      const aiNickname = `AI_${i}`;
      const aiCharacter = aiCharacters[i % aiCharacters.length];
      
      console.log(`[AI Debug] Creating AI player: ${aiNickname} with ID ${aiId}`);
      
      // Add AI player to game state only (not to lobby clients)
      const aiPlayer = this.gameState.addPlayer(aiId, aiNickname, aiCharacter);
      
      // Mark as AI and initialize AI state
      aiPlayer.isAI = true;
      this.initializeAIState(aiPlayer);
      
      console.log(`[Server] Added AI player: ${aiNickname} (${aiCharacter}) at position (${aiPlayer.row}, ${aiPlayer.col}) - Solo mode`);
    }
    
    console.log(`[AI Debug] Total players after adding AI: ${this.gameState.players.size}`);
  }

  /**
   * Initialize AI-specific state for an AI player
   */
  initializeAIState(player) {
    if (!player.isAI) return; // Safety check - only for AI players
    
    player.aiState = {
      currentDirection: null,        // Current intended direction ('up', 'down', 'left', 'right', null)
      decisionCooldown: 0,          // Time until next decision (seconds)
      bombCooldown: 0,              // Time until can consider placing bomb (seconds)
      targetTile: null,             // Optional target tile {row, col} or null
      lastDecisionTime: 0           // When the last decision was made (for debugging)
    };
    
    console.log(`[Server] AI state initialized for player ${player.id}:`, player.aiState);
  }

  /**
   * Log all player states for verification (debugging)
   */
  logPlayerStates() {
    console.log('\n=== PLAYER STATE VERIFICATION ===');
    for (const [playerId, player] of this.gameState.players.entries()) {
      const playerType = player.isAI ? 'AI' : 'HUMAN';
      const hasAIState = player.aiState ? 'YES' : 'NO';
      
      console.log(`Player ${playerId} (${player.nickname}):`);
      console.log(`  Type: ${playerType}`);
      console.log(`  Has AI State: ${hasAIState}`);
      
      if (player.isAI && player.aiState) {
        console.log(`  AI State:`, {
          currentDirection: player.aiState.currentDirection,
          decisionCooldown: player.aiState.decisionCooldown,
          bombCooldown: player.aiState.bombCooldown,
          targetTile: player.aiState.targetTile
        });
      }
      console.log('');
    }
    console.log('=== END VERIFICATION ===\n');
  }

  /**
   * Stop game loop
   */
  stopGame() {
    this.isRunning = false;
    this.inLobby = true;
    this.gameState = new GameState();
    this.aiController = new AIController(this.gameState); // Reset AI controller
  }

  /**
   * Handle player disconnection
   */
  handleDisconnection(playerId) {
    console.log(`[Server] Player ${playerId} disconnected`);
    const nickname = this.clients.get(playerId)?.nickname || this.gameState.players.get(playerId)?.nickname;
    this.gameState.removePlayer(playerId);
    this.clients.delete(playerId);
    this.refreshHost();

    // Broadcast updated state
    if (this.inLobby) {
      this.broadcastLobbyState();
    } else {
      this.broadcastGameState();
    }

    // Check win condition
    if (!this.inLobby) {
      if (this.matchType === 'teams') {
        const teamWinner = this.getTeamWinner();
        if (teamWinner) {
          this.broadcastMessage('gameOver', { winner: `Team ${teamWinner}` });
          this.stopGame();
        }
      } else {
        const winner = this.gameState.getWinner();
        if (winner) {
          this.broadcastMessage('gameOver', { winner: winner.nickname });
          this.stopGame();
        }
      }
    }

    if (nickname) {
      const location = this.inLobby ? 'lobby' : 'match';
      this.broadcastSystemMessage(`${nickname} left the ${location}.`);
    }
  }

  /**
   * Broadcast lobby state
   */
  broadcastLobbyState() {
    // Only show human players in lobby (filter out AI players)
    const players = Array.from(this.gameState.players.values())
      .filter(p => !p.isAI) // Only include human players
      .map(p => ({
        id: p.id,
        nickname: p.nickname,
        character: p.character,
        ready: this.clients.get(p.id)?.ready || false,
      }));

    const message = JSON.stringify({
      type: 'lobbyState',
      payload: { players, hostId: this.hostId, roomCode: this.roomCode, gameMode: this.matchType },
    });

    for (const [, client] of this.clients) {
      if (client.ws && client.ws.readyState === 1) {
        client.ws.send(message);
      }
    }
  }

  /**
   * Main game loop with high-precision timing
   */
  gameLoop() {
    const targetFrameTime = 1000 / this.gameTickRate; // 16.67ms for 60 FPS
    let lastTickTime = process.hrtime.bigint();
    let frameCount = 0;
    let lastFpsLog = Date.now();
    let tickTimes = [];
    
    const tick = () => {
      if (!this.isRunning) return;
      
      const tickStart = process.hrtime.bigint();
      const dt = 1 / this.gameTickRate;
      
      try {
        // Update AI behavior
        this.aiController.updateAllAI(dt);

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
        if (this.matchType === 'teams') {
          const teamWinner = this.getTeamWinner();
          if (teamWinner) {
            this.broadcastMessage('gameOver', { winner: `Team ${teamWinner}` });
            this.stopGame();
            return;
          }
        } else {
          const aliveCount = Array.from(this.gameState.players.values()).filter(p => p.lives > 0).length;
          if (aliveCount <= 1) {
            const winner = this.gameState.getWinner();
            if (winner) {
              this.broadcastMessage('gameOver', { winner: winner.nickname });
              this.stopGame();
              return;
            }
          }
        }

        // Broadcast state to all clients (limit to 30fps to reduce network load)
        if (frameCount % 2 === 0) {
          this.broadcastGameState();
        }
        
      } catch (err) {
        console.error('[Server] Game loop error:', err);
      }
      
      const tickEnd = process.hrtime.bigint();
      const tickDuration = Number(tickEnd - tickStart) / 1000000; // Convert to ms
      
      // Track performance
      tickTimes.push(tickDuration);
      if (tickTimes.length > 60) {
        tickTimes.shift();
      }
      
      frameCount++;
      
      // Log performance every 5 seconds
      if (Date.now() - lastFpsLog > 5000) {
        const avgTickTime = tickTimes.reduce((a, b) => a + b, 0) / tickTimes.length;
        const maxTickTime = Math.max(...tickTimes);
        console.log(`[Server Performance] Avg: ${avgTickTime.toFixed(2)}ms, Max: ${maxTickTime.toFixed(2)}ms, Target: ${targetFrameTime.toFixed(2)}ms`);
        lastFpsLog = Date.now();
      }
      
      // High-precision timing for next tick
      const nextTickTime = tickStart + BigInt(Math.round(targetFrameTime * 1000000)); // Convert to nanoseconds
      const now = process.hrtime.bigint();
      const delay = Math.max(0, Number(nextTickTime - now) / 1000000); // Convert back to ms
      
      if (delay > 0) {
        setTimeout(tick, delay);
      } else {
        // If we're behind, schedule immediately but warn
        if (tickDuration > targetFrameTime * 1.5) {
          console.warn(`[Server] Slow tick: ${tickDuration.toFixed(2)}ms (target: ${targetFrameTime.toFixed(2)}ms)`);
        }
        setImmediate(tick);
      }
    };

    tick();
  }

  /**
   * Broadcast full game state to all clients
   */
  broadcastGameState() {
    const state = {
      ...this.gameState.getState(),
      hostId: this.hostId,
      gameMode: this.matchType,
    };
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

  sendToPlayer(playerId, type, payload) {
    const client = this.clients.get(playerId);
    if (client?.ws && client.ws.readyState === 1) {
      client.ws.send(JSON.stringify({ type, payload }));
    }
  }

  broadcastHost() {
    this.broadcastMessage('hostChanged', { hostId: this.hostId });
  }

  refreshHost() {
    if (this.hostId !== null && this.clients.has(this.hostId)) {
      return;
    }
    if (this.clients.size === 0) {
      this.hostId = null;
      this.roomCode = null;
      this.matchType = 'normal';
      return;
    }
    this.hostId = this.clients.keys().next().value;
    this.broadcastHost();
  }

  resetGame(requesterId) {
    if (requesterId !== this.hostId) {
      this.sendToPlayer(requesterId, 'error', { message: 'Only the host can reset the game.' });
      return;
    }
    if (this.matchType === 'teams' && this.clients.size < 4) {
      this.sendToPlayer(requesterId, 'error', { message: '2 vs 2 needs 4 players.' });
      return;
    }

    const players = Array.from(this.clients.entries()).map(([id, client]) => ({
      id,
      nickname: client.nickname,
      character: client.character,
    }));

    this.resetNonce += 1;
    this.gameState = new GameState();
    this.gameState.resetNonce = this.resetNonce;
    this.aiController = new AIController(this.gameState);

    for (const player of players) {
      if (player.nickname && player.character) {
        this.gameState.addPlayer(player.id, player.nickname, player.character);
      }
    }

    // Add AI players only in solo mode
    this.addAIPlayers();
    if (this.matchType === 'teams') {
      this.assignTeams();
    }
    this.inLobby = false;
    const wasRunning = this.isRunning;
    this.isRunning = true;

    this.broadcastSystemMessage('Host reset the game.');
    this.broadcastGameState();

    if (!wasRunning) {
      this.gameLoop();
    }
  }

  assignTeams() {
    const humanPlayers = Array.from(this.gameState.players.values()).filter(p => !p.isAI);
    humanPlayers.forEach((player, index) => {
      player.teamId = index < 2 ? 1 : 2;
    });
  }

  getTeamWinner() {
    const aliveTeams = new Set();
    for (const player of this.gameState.players.values()) {
      if (player.lives > 0 && player.teamId) {
        aliveTeams.add(player.teamId);
      }
    }
    if (aliveTeams.size === 1) {
      return Array.from(aliveTeams)[0];
    }
    return null;
  }

  isValidMatchType(value) {
    return value === 'normal' || value === 'teams';
  }

  /**
   * Handle chat messages from clients
   */
  handleChat(playerId, payload) {
    const rawMessage = typeof payload?.message === 'string' ? payload.message : '';
    const message = rawMessage.trim().slice(0, 160);
    if (!message) return;

    const client = this.clients.get(playerId);
    const nickname = client?.nickname
      || this.gameState.players.get(playerId)?.nickname
      || `Player ${playerId}`;

    this.broadcastMessage('chat', {
      playerId,
      nickname,
      message,
      ts: Date.now(),
    });
  }

  /**
   * Broadcast a system chat line to all clients
   */
  broadcastSystemMessage(message) {
    if (!message) return;
    this.broadcastMessage('chat', {
      playerId: null,
      nickname: 'System',
      message,
      system: true,
      ts: Date.now(),
    });
  }

  generateRoomCode() {
    const min = 100000;
    const max = 999999;
    return String(Math.floor(Math.random() * (max - min + 1)) + min);
  }

  isValidJoinCode(roomCode) {
    if (this.hostId === null || !this.roomCode) {
      return true;
    }
    const code = typeof roomCode === 'string' ? roomCode.trim() : '';
    if (!code) {
      return false;
    }
    if (!/^\d{6}$/.test(code)) {
      return false;
    }
    return code === this.roomCode;
  }
}
