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
    
    // Advanced tick rate optimization
    this.tickOptimizer = {
      targetFrameTime: 1000 / this.gameTickRate,
      tickBuffer: new Array(120).fill(0), // 2 seconds of history at 60fps
      bufferIndex: 0,
      averageTickTime: 0,
      lastOptimizationCheck: 0,
      adaptiveMode: false,
      skipFrames: 0,
      loadFactor: 0,
      priorityUpdates: [],
      lowPriorityTasks: []
    };
    
    // Performance monitoring
    this.performanceMetrics = {
      totalTicks: 0,
      droppedFrames: 0,
      averageCpuUsage: 0,
      peakMemoryUsage: 0,
      networkLatency: new Map(), // playerId -> latency
      lastGCTime: 0
    };
    
    // Anti-cheat and validation system
    this.antiCheat = {
      playerActions: new Map(), // playerId -> { lastMoveTime, lastBombTime, moveCount, violations }
      maxMovesPerSecond: 10, // Reasonable limit for human players
      maxBombsPerSecond: 2,
      moveSpeedLimit: 4, // tiles per second (slightly above normal speed)
      violationThreshold: 5,
      bannedPlayers: new Set(),
      sequenceNumbers: new Map(), // playerId -> expectedSequence
      positionHistory: new Map() // playerId -> [{pos, timestamp}]
    };
    
    // Reconnection handling system
    this.reconnection = {
      disconnectedPlayers: new Map(), // playerId -> { playerData, disconnectTime, roomCode }
      reconnectionTimeoutMs: 30000, // 30 seconds to reconnect
      playerSessions: new Map(), // sessionId -> playerId (for reconnection)
      sessionCounter: 1
    };
  }

  /**
   * Initialize anti-cheat tracking for a player
   */
  initializeAntiCheat(playerId) {
    this.antiCheat.playerActions.set(playerId, {
      lastMoveTime: 0,
      lastBombTime: 0,
      moveCount: 0,
      bombCount: 0,
      violations: 0,
      windowStart: Date.now()
    });
    this.antiCheat.sequenceNumbers.set(playerId, 0);
    this.antiCheat.positionHistory.set(playerId, []);
  }

  /**
   * Validate move action for anti-cheat
   */
  validateMoveAction(playerId, direction, clientTimestamp = null) {
    // Check if player is banned
    if (this.antiCheat.bannedPlayers.has(playerId)) {
      console.warn(`[Anti-cheat] Blocked action from banned player ${playerId}`);
      return false;
    }

    const playerData = this.antiCheat.playerActions.get(playerId);
    if (!playerData) {
      this.initializeAntiCheat(playerId);
      return this.validateMoveAction(playerId, direction, clientTimestamp);
    }

    const now = Date.now();
    const timeDelta = now - playerData.lastMoveTime;

    // Rate limiting: prevent move spam
    if (timeDelta < (1000 / this.antiCheat.maxMovesPerSecond)) {
      playerData.violations++;
      console.warn(`[Anti-cheat] Player ${playerId} moving too fast: ${timeDelta}ms between moves`);
      
      if (playerData.violations >= this.antiCheat.violationThreshold) {
        this.banPlayer(playerId, 'Move spam detected');
        return false;
      }
      return false;
    }

    // Sliding window move count tracking
    if (now - playerData.windowStart > 1000) {
      playerData.moveCount = 0;
      playerData.windowStart = now;
    }

    playerData.moveCount++;
    if (playerData.moveCount > this.antiCheat.maxMovesPerSecond) {
      playerData.violations++;
      console.warn(`[Anti-cheat] Player ${playerId} exceeded move limit: ${playerData.moveCount} moves/sec`);
      
      if (playerData.violations >= this.antiCheat.violationThreshold) {
        this.banPlayer(playerId, 'Excessive move rate');
        return false;
      }
      return false;
    }

    // Position validation
    if (!this.validatePlayerPosition(playerId, direction)) {
      playerData.violations++;
      console.warn(`[Anti-cheat] Player ${playerId} attempted invalid position`);
      
      if (playerData.violations >= this.antiCheat.violationThreshold) {
        this.banPlayer(playerId, 'Position manipulation');
        return false;
      }
      return false;
    }

    playerData.lastMoveTime = now;
    return true;
  }

  /**
   * Validate bomb placement action
   */
  validateBombAction(playerId, clientTimestamp = null) {
    if (this.antiCheat.bannedPlayers.has(playerId)) {
      return false;
    }

    const playerData = this.antiCheat.playerActions.get(playerId);
    if (!playerData) {
      this.initializeAntiCheat(playerId);
      return this.validateBombAction(playerId, clientTimestamp);
    }

    const now = Date.now();
    const timeDelta = now - playerData.lastBombTime;

    // Rate limiting for bomb placement
    if (timeDelta < (1000 / this.antiCheat.maxBombsPerSecond)) {
      playerData.violations++;
      console.warn(`[Anti-cheat] Player ${playerId} placing bombs too fast`);
      
      if (playerData.violations >= this.antiCheat.violationThreshold) {
        this.banPlayer(playerId, 'Bomb spam detected');
        return false;
      }
      return false;
    }

    // Sliding window bomb count tracking
    if (now - playerData.windowStart > 1000) {
      playerData.bombCount = 0;
    }

    playerData.bombCount++;
    if (playerData.bombCount > this.antiCheat.maxBombsPerSecond) {
      playerData.violations++;
      
      if (playerData.violations >= this.antiCheat.violationThreshold) {
        this.banPlayer(playerId, 'Excessive bomb rate');
        return false;
      }
      return false;
    }

    playerData.lastBombTime = now;
    return true;
  }

  /**
   * Validate player position and movement speed
   */
  validatePlayerPosition(playerId, direction) {
    const player = this.gameState.players.get(playerId);
    if (!player) return false;

    const posHistory = this.antiCheat.positionHistory.get(playerId) || [];
    const now = Date.now();

    // Add current position to history
    posHistory.push({
      row: player.row,
      col: player.col,
      timestamp: now,
      direction
    });

    // Keep only last 10 positions (last 1-2 seconds)
    if (posHistory.length > 10) {
      posHistory.shift();
    }

    this.antiCheat.positionHistory.set(playerId, posHistory);

    // Validate movement speed over time
    if (posHistory.length >= 2) {
      const recent = posHistory.slice(-3); // Last 3 positions
      let totalDistance = 0;
      let totalTime = 0;

      for (let i = 1; i < recent.length; i++) {
        const prev = recent[i - 1];
        const curr = recent[i];
        const distance = Math.abs(curr.row - prev.row) + Math.abs(curr.col - prev.col);
        const timeMs = curr.timestamp - prev.timestamp;
        
        totalDistance += distance;
        totalTime += timeMs;
      }

      if (totalTime > 0) {
        const speedTilesPerSecond = (totalDistance * 1000) / totalTime;
        
        if (speedTilesPerSecond > this.antiCheat.moveSpeedLimit) {
          console.warn(`[Anti-cheat] Player ${playerId} moving too fast: ${speedTilesPerSecond.toFixed(2)} tiles/sec`);
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Ban a player for cheating
   */
  banPlayer(playerId, reason) {
    console.error(`[Anti-cheat] BANNING Player ${playerId}: ${reason}`);
    
    this.antiCheat.bannedPlayers.add(playerId);
    
    // Disconnect the player
    const client = this.clients.get(playerId);
    if (client?.ws) {
      client.ws.send(JSON.stringify({
        type: 'banned',
        payload: { reason }
      }));
      
      setTimeout(() => {
        if (client.ws.readyState === 1) {
          client.ws.close();
        }
      }, 1000);
    }
    
    // Remove from game
    this.handleDisconnection(playerId);
    
    // Cleanup anti-cheat data
    this.antiCheat.playerActions.delete(playerId);
    this.antiCheat.sequenceNumbers.delete(playerId);
    this.antiCheat.positionHistory.delete(playerId);
  }

  /**
   * Reset violations for a player (good behavior)
   */
  resetViolations(playerId) {
    const playerData = this.antiCheat.playerActions.get(playerId);
    if (playerData && playerData.violations > 0) {
      playerData.violations = Math.max(0, playerData.violations - 1);
    }
  }

  /**
   * Handle player reconnection attempt
   */
  handleReconnection(playerId, ws, sessionId = null) {
    // Check if player is in disconnected players
    const disconnectedData = this.reconnection.disconnectedPlayers.get(playerId);
    
    if (!disconnectedData) {
      console.log(`[Reconnection] No disconnected data found for player ${playerId}`);
      return false;
    }
    
    // Check if reconnection window has expired
    const timeSinceDisconnect = Date.now() - disconnectedData.disconnectTime;
    if (timeSinceDisconnect > this.reconnection.reconnectionTimeoutMs) {
      console.log(`[Reconnection] Reconnection timeout expired for player ${playerId}`);
      this.reconnection.disconnectedPlayers.delete(playerId);
      return false;
    }
    
    console.log(`[Reconnection] Player ${playerId} (${disconnectedData.playerData.nickname}) reconnecting after ${timeSinceDisconnect}ms`);
    
    // Restore player data
    this.gameState.players.set(playerId, disconnectedData.playerData);
    
    // Update client connection
    const client = this.clients.get(playerId) || {};
    client.ws = ws;
    client.nickname = disconnectedData.playerData.nickname;
    client.character = disconnectedData.playerData.character;
    client.ready = true; // Assume ready on reconnect
    this.clients.set(playerId, client);
    
    // Generate new session for this reconnection
    const newSessionId = this.reconnection.sessionCounter++;
    this.reconnection.playerSessions.set(newSessionId, playerId);
    
    // Remove from disconnected players
    this.reconnection.disconnectedPlayers.delete(playerId);
    
    // Reinitialize anti-cheat
    this.initializeAntiCheat(playerId);
    
    // Send reconnection success with current game state
    ws.send(JSON.stringify({
      type: 'reconnectSuccess',
      payload: {
        playerId,
        sessionId: newSessionId,
        player: disconnectedData.playerData,
        roomCode: this.roomCode,
        gameState: this.inLobby ? null : this.gameState.getState()
      }
    }));
    
    // Broadcast player reconnection
    if (this.inLobby) {
      this.broadcastLobbyState();
      this.broadcastSystemMessage(`${disconnectedData.playerData.nickname} reconnected.`);
    } else {
      this.broadcastGameState();
      this.broadcastSystemMessage(`${disconnectedData.playerData.nickname} rejoined the game.`);
    }
    
    return true;
  }
  
  /**
   * Store disconnected player for potential reconnection
   */
  storeDisconnectedPlayer(playerId) {
    const player = this.gameState.players.get(playerId);
    const client = this.clients.get(playerId);
    
    if (!player) {
      return false;
    }
    
    console.log(`[Reconnection] Storing disconnected player ${playerId} (${player.nickname})`);
    
    // Store player data for reconnection
    this.reconnection.disconnectedPlayers.set(playerId, {
      playerData: { ...player }, // Deep copy player state
      disconnectTime: Date.now(),
      roomCode: this.roomCode,
      clientData: client ? {
        nickname: client.nickname,
        character: client.character,
        ready: client.ready
      } : null
    });
    
    // Set up cleanup timer
    setTimeout(() => {
      const stillDisconnected = this.reconnection.disconnectedPlayers.has(playerId);
      if (stillDisconnected) {
        console.log(`[Reconnection] Cleaning up expired disconnection for player ${playerId}`);
        this.reconnection.disconnectedPlayers.delete(playerId);
      }
    }, this.reconnection.reconnectionTimeoutMs);
    
    return true;
  }
  
  /**
   * Check for pending reconnections
   */
  checkPendingReconnections() {
    const now = Date.now();
    const expired = [];
    
    for (const [playerId, data] of this.reconnection.disconnectedPlayers) {
      if (now - data.disconnectTime > this.reconnection.reconnectionTimeoutMs) {
        expired.push(playerId);
      }
    }
    
    // Clean up expired reconnection windows
    for (const playerId of expired) {
      console.log(`[Reconnection] Expiring reconnection window for player ${playerId}`);
      this.reconnection.disconnectedPlayers.delete(playerId);
    }
  }
  
  /**
   * Handle reconnection request message
   */
  handleReconnectionRequest(ws, payload) {
    const { sessionId, nickname, lastPlayerId } = payload;
    
    // Try to reconnect by session ID first
    if (sessionId && this.reconnection.playerSessions.has(sessionId)) {
      const playerId = this.reconnection.playerSessions.get(sessionId);
      return this.handleReconnection(playerId, ws, sessionId);
    }
    
    // Try to reconnect by player ID and nickname
    if (lastPlayerId && nickname) {
      const disconnectedData = this.reconnection.disconnectedPlayers.get(lastPlayerId);
      if (disconnectedData && disconnectedData.playerData.nickname === nickname) {
        return this.handleReconnection(lastPlayerId, ws);
      }
    }
    
    // Try to find by nickname only (fallback)
    for (const [playerId, data] of this.reconnection.disconnectedPlayers) {
      if (data.playerData.nickname === nickname) {
        return this.handleReconnection(playerId, ws);
      }
    }
    
    // No reconnection possible
    ws.send(JSON.stringify({
      type: 'reconnectFailed',
      payload: { reason: 'No valid reconnection found' }
    }));
    
    return false;
  }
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
   * Handle incoming messages from clients with validation
   */
  handleMessage(playerId, message) {
    const { type, payload } = message;

    // Handle reconnection requests specially
    if (type === 'reconnect') {
      const ws = this.clients.get(playerId)?.ws;
      if (ws) {
        return this.handleReconnectionRequest(ws, payload);
      }
      return;
    }

    // Initialize anti-cheat for new players
    if (!this.antiCheat.playerActions.has(playerId)) {
      this.initializeAntiCheat(playerId);
    }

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
        if (!this.inLobby) {
          // Validate move action
          if (this.validateMoveAction(playerId, payload.direction, payload.timestamp)) {
            const success = this.gameState.movePlayer(playerId, payload.direction);
            if (success) {
              // Reward good behavior by reducing violations
              this.resetViolations(playerId);
            }
          }
        }
        break;
      case 'placeBomb':
        if (!this.inLobby) {
          // Validate bomb placement
          if (this.validateBombAction(playerId, payload.timestamp)) {
            const success = this.gameState.placeBomb(playerId);
            if (success) {
              // Reward good behavior
              this.resetViolations(playerId);
            }
          }
        }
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
   * Handle player disconnection with reconnection support
   */
  handleDisconnection(playerId) {
    console.log(`[Server] Player ${playerId} disconnected`);
    const nickname = this.clients.get(playerId)?.nickname || this.gameState.players.get(playerId)?.nickname;
    
    // Store player for potential reconnection
    const stored = this.storeDisconnectedPlayer(playerId);
    
    if (stored) {
      console.log(`[Reconnection] Player ${playerId} can reconnect within ${this.reconnection.reconnectionTimeoutMs / 1000} seconds`);
    }
    
    // Cleanup anti-cheat data
    this.antiCheat.playerActions.delete(playerId);
    this.antiCheat.sequenceNumbers.delete(playerId);
    this.antiCheat.positionHistory.delete(playerId);
    
    // Remove from active game state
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
   * Optimized game loop with adaptive tick rate and load balancing
   */
  gameLoop() {
    const optimizer = this.tickOptimizer;
    const metrics = this.performanceMetrics;
    let frameCount = 0;
    let lastPerformanceLog = Date.now();
    let nextGCCheck = Date.now() + 5000; // Check GC every 5 seconds
    
    const tick = () => {
      if (!this.isRunning) return;
      
      const tickStart = process.hrtime.bigint();
      const dt = 1 / this.gameTickRate;
      metrics.totalTicks++;
      
      try {
        // Adaptive load balancing - prioritize critical updates
        this.executeFrameUpdates(dt, frameCount);
        
        // Execute high-priority updates every frame
        this.executePriorityUpdates(dt);
        
        // Execute low-priority updates on alternate frames
        if (frameCount % 2 === 0) {
          this.executeLowPriorityUpdates(dt);
        }
        
        // Game state broadcasting (adaptive frequency)
        this.adaptiveBroadcast(frameCount);
        
      } catch (err) {
        console.error('[Server] Game loop error:', err);
      }
      
      const tickEnd = process.hrtime.bigint();
      const tickDuration = Number(tickEnd - tickStart) / 1000000;
      
      // Update performance tracking
      this.updatePerformanceMetrics(tickDuration, frameCount);
      
      frameCount++;
      
      // Performance logging every 10 seconds
      if (Date.now() - lastPerformanceLog > 10000) {
        this.logPerformanceMetrics();
        lastPerformanceLog = Date.now();
      }
      
      // Garbage collection hint
      if (Date.now() > nextGCCheck) {
        this.optimizeMemory();
        nextGCCheck = Date.now() + 5000;
      }
      
      // Adaptive timing for next tick
      this.scheduleNextTick(tick, tickDuration, tickStart);
    };

    tick();
  }
  
  /**
   * Execute frame-critical updates
   */
  executeFrameUpdates(dt, frameCount) {
    // Critical updates that must happen every frame
    
    // Update AI behavior (can be optimized)
    if (frameCount % 2 === 0 || this.tickOptimizer.adaptiveMode) {
      this.aiController.updateAllAI(dt);
    }

    // Update player movement (critical - every frame)
    for (const [playerId] of this.gameState.players) {
      this.gameState.updatePlayerMovement(playerId, dt);
    }

    // Update bombs (critical timing)
    this.gameState.updateBombs(dt);

    // Update explosions (critical timing)
    this.gameState.updateExplosions(dt);
  }
  
  /**
   * Execute high-priority updates
   */
  executePriorityUpdates(dt) {
    // Updates that affect gameplay but can tolerate slight delays
    
    // Update respawns
    this.gameState.updateRespawns(dt);

    // Check powerup collection
    this.gameState.checkPowerupCollection();

    // Check win condition (important but not every frame)
    this.checkWinCondition();
  }
  
  /**
   * Execute low-priority updates
   */
  executeLowPriorityUpdates(dt) {
    // Non-critical updates that can run at lower frequency
    
    // Performance metrics collection
    this.collectDetailedMetrics();
    
    // Client connection health checks
    this.checkClientConnections();
    
    // Reconnection maintenance
    this.checkPendingReconnections();
  }
  
  /**
   * Adaptive broadcasting based on server performance
   */
  adaptiveBroadcast(frameCount) {
    const optimizer = this.tickOptimizer;
    
    // Adaptive broadcast frequency based on performance
    let broadcastFrequency = 2; // Default: every 2nd frame (30fps)
    
    if (optimizer.loadFactor > 0.8) {
      broadcastFrequency = 4; // High load: 15fps
    } else if (optimizer.loadFactor > 0.6) {
      broadcastFrequency = 3; // Medium load: 20fps
    } else if (optimizer.loadFactor < 0.3) {
      broadcastFrequency = 1; // Low load: 60fps
    }
    
    if (frameCount % broadcastFrequency === 0) {
      this.broadcastGameState();
    }
  }
  
  /**
   * Check win conditions (separated for optimization)
   */
  checkWinCondition() {
    if (this.matchType === 'teams') {
      const teamWinner = this.getTeamWinner();
      if (teamWinner) {
        this.broadcastMessage('gameOver', { winner: `Team ${teamWinner}` });
        this.stopGame();
        return true;
      }
    } else {
      const aliveCount = Array.from(this.gameState.players.values()).filter(p => p.lives > 0).length;
      if (aliveCount <= 1) {
        const winner = this.gameState.getWinner();
        if (winner) {
          this.broadcastMessage('gameOver', { winner: winner.nickname });
          this.stopGame();
          return true;
        }
      }
    }
    return false;
  }
  
  /**
   * Update performance metrics and adaptive behavior
   */
  updatePerformanceMetrics(tickDuration, frameCount) {
    const optimizer = this.tickOptimizer;
    const metrics = this.performanceMetrics;
    
    // Update tick time buffer
    optimizer.tickBuffer[optimizer.bufferIndex] = tickDuration;
    optimizer.bufferIndex = (optimizer.bufferIndex + 1) % optimizer.tickBuffer.length;
    
    // Calculate running average
    const validTicks = optimizer.tickBuffer.filter(t => t > 0);
    optimizer.averageTickTime = validTicks.reduce((a, b) => a + b, 0) / validTicks.length;
    
    // Calculate load factor (0-1, where 1 = at target frame time)
    optimizer.loadFactor = Math.min(1, optimizer.averageTickTime / optimizer.targetFrameTime);
    
    // Enable adaptive mode if consistently over budget
    if (frameCount % 60 === 0) { // Check every second
      const recentOverbudget = optimizer.tickBuffer
        .slice(-60)
        .filter(t => t > optimizer.targetFrameTime * 1.2).length;
      
      optimizer.adaptiveMode = recentOverbudget > 10; // >10 frames over budget in last second
      
      if (optimizer.adaptiveMode && !this._wasAdaptive) {
        console.warn(`[Server] Enabling adaptive mode - load factor: ${optimizer.loadFactor.toFixed(2)}`);
        this._wasAdaptive = true;
      } else if (!optimizer.adaptiveMode && this._wasAdaptive) {
        console.log(`[Server] Disabling adaptive mode - performance recovered`);
        this._wasAdaptive = false;
      }
    }
    
    // Track dropped frames
    if (tickDuration > optimizer.targetFrameTime * 1.5) {
      metrics.droppedFrames++;
    }
  }
  
  /**
   * Schedule next tick with high-precision adaptive timing
   */
  scheduleNextTick(tick, tickDuration, tickStart) {
    const optimizer = this.tickOptimizer;
    
    // Calculate ideal next tick time
    const targetNext = tickStart + BigInt(Math.round(optimizer.targetFrameTime * 1000000));
    const now = process.hrtime.bigint();
    const delay = Math.max(0, Number(targetNext - now) / 1000000);
    
    // Adaptive scheduling
    if (optimizer.adaptiveMode && tickDuration > optimizer.targetFrameTime) {
      // If we're running slow, use setImmediate for next frame
      setImmediate(tick);
    } else if (delay < 1) {
      // Very small delay - use setImmediate
      setImmediate(tick);
    } else if (delay > optimizer.targetFrameTime) {
      // Large delay - something is wrong, schedule for next frame time
      setTimeout(tick, optimizer.targetFrameTime);
    } else {
      // Normal delay - use precise setTimeout
      setTimeout(tick, delay);
    }
  }
  
  /**
   * Collect detailed performance metrics
   */
  collectDetailedMetrics() {
    const metrics = this.performanceMetrics;
    
    // Memory usage
    if (process.memoryUsage) {
      const memUsage = process.memoryUsage();
      metrics.peakMemoryUsage = Math.max(metrics.peakMemoryUsage, memUsage.heapUsed);
    }
  }
  
  /**
   * Check client connection health
   */
  checkClientConnections() {
    const now = Date.now();
    
    for (const [playerId, client] of this.clients) {
      if (client.ws && client.ws.readyState !== 1) {
        console.warn(`[Server] Detected disconnected client: Player ${playerId}`);
        this.handleDisconnection(playerId);
      }
    }
  }
  
  /**
   * Optimize memory usage
   */
  optimizeMemory() {
    const metrics = this.performanceMetrics;
    
    // Trigger garbage collection hint (Node.js specific)
    if (global.gc && Date.now() - metrics.lastGCTime > 10000) {
      try {
        global.gc();
        metrics.lastGCTime = Date.now();
        console.log('[Server] Manual garbage collection triggered');
      } catch (err) {
        // GC not available
      }
    }
    
    // Clear old performance data
    if (metrics.totalTicks % 3600 === 0) { // Every hour
      this.resetPerformanceMetrics();
    }
  }
  
  /**
   * Log comprehensive performance metrics with anti-cheat stats
   */
  logPerformanceMetrics() {
    const optimizer = this.tickOptimizer;
    const metrics = this.performanceMetrics;
    const antiCheatStats = this.getAntiCheatStats();
    
    const memUsage = process.memoryUsage();
    const dropRate = (metrics.droppedFrames / metrics.totalTicks) * 100;
    
    console.log('\n=== SERVER PERFORMANCE METRICS ===');
    console.log(`Avg Tick Time: ${optimizer.averageTickTime.toFixed(2)}ms (target: ${optimizer.targetFrameTime.toFixed(2)}ms)`);
    console.log(`Load Factor: ${(optimizer.loadFactor * 100).toFixed(1)}%`);
    console.log(`Dropped Frames: ${metrics.droppedFrames} (${dropRate.toFixed(2)}%)`);
    console.log(`Total Ticks: ${metrics.totalTicks}`);
    console.log(`Memory: ${(memUsage.heapUsed / 1024 / 1024).toFixed(2)}MB / ${(memUsage.heapTotal / 1024 / 1024).toFixed(2)}MB`);
    console.log(`Adaptive Mode: ${optimizer.adaptiveMode ? 'ENABLED' : 'disabled'}`);
    console.log(`Connected Clients: ${this.clients.size}`);
    console.log(`\n=== ANTI-CHEAT METRICS ===`);
    console.log(`Tracked Players: ${antiCheatStats.totalPlayers}`);
    console.log(`Banned Players: ${antiCheatStats.bannedPlayers}`);
    console.log(`Total Violations: ${antiCheatStats.violations}`);
    console.log('=====================================\n');
  }
  
  /**
   * Reset performance metrics
   */
  resetPerformanceMetrics() {
    this.performanceMetrics.totalTicks = 0;
    this.performanceMetrics.droppedFrames = 0;
    this.performanceMetrics.peakMemoryUsage = 0;
    this.tickOptimizer.tickBuffer.fill(0);
    this.tickOptimizer.bufferIndex = 0;
    console.log('[Server] Performance metrics reset');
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
