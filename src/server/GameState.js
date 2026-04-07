import { createMap, TILE_EMPTY, TILE_WALL, TILE_BLOCK, ROWS, COLS } from '../../src/game/map.js';

/**
 * Server-side game state manager
 * Tracks all players, bombs, explosions, powerups, and game progress
 */
export class GameState {
  constructor() {
    this.players = new Map(); // playerId -> ServerPlayer
    this.map = createMap();
    this.bombs = []; // { row, col, timer, playerId }
    this.explosions = []; // { row, col, timer }
    this.powerups = []; // { row, col, type }
    this.gameRunning = false;
    this.gameOverPlayer = null; // playerId of last remaining player
    
    // Clear safe zones around all spawn points
    this.clearAllSpawnSafeZones();
  }

  /**
   * Add a new player to the game
   */
  addPlayer(playerId, nickname, character) {
    const { spawnRow, spawnCol } = this.getSpawnPosition(this.players.size);
    
    // console.log(`[Spawn Debug] Adding player ${playerId} (${nickname}) at spawn position (${spawnRow}, ${spawnCol}), player index: ${this.players.size}`);
    
    const player = {
      id: playerId,
      nickname: nickname,
      character: character,
      row: spawnRow,
      col: spawnCol,
      rowPrecise: spawnRow,
      colPrecise: spawnCol,
      lives: 3,
      isAlive: true,
      isAI: false, // Default to human player
      respawnTimer: 0,
      invulnerabilityTimer: 0, // Post-respawn protection timer
      maxBombs: 1,
      bombRange: 2,
      bombCount: 0,
      speedBoosts: 0,
      // Base stats (reset target when powerup expires)
      baseBombs: 1,
      baseRange: 2,
      baseSpeed: 3,
      // Per-powerup countdown timers (seconds). 0 = not active.
      powerupTimers: { bomb: 0, flame: 0, speed: 0 },
      lastMoveDir: 'down',
      isMoving: false,
      targetRow: null,
      targetCol: null,
      queuedDirection: null, // Input queuing for responsive movement
      alternateQueuedDirection: null, // Fallback direction if primary is blocked
      teamId: null,
    };

    this.players.set(playerId, player);
    // console.log(`[Spawn Debug] Player ${playerId} added at final position (${player.row}, ${player.col})`);
    return player;
  }

  /**
   * Get spawn position based on player count
   * Corners: top-left, top-right, bottom-left, bottom-right
   */
  getSpawnPosition(playerIndex) {
    const spawns = [
      { spawnRow: 1, spawnCol: 1 },           // top-left
      { spawnRow: 1, spawnCol: COLS - 2 },    // top-right
      { spawnRow: ROWS - 2, spawnCol: 1 },    // bottom-left
      { spawnRow: ROWS - 2, spawnCol: COLS - 2 }, // bottom-right
    ];
    return spawns[playerIndex % spawns.length];
  }

  /**
   * Clear safe zones around all spawn points
   */
  clearAllSpawnSafeZones() {
    const spawns = [
      { row: 1, col: 1 },           // top-left
      { row: 1, col: COLS - 2 },    // top-right
      { row: ROWS - 2, col: 1 },    // bottom-left
      { row: ROWS - 2, col: COLS - 2 }, // bottom-right
    ];

    for (const spawn of spawns) {
      this.clearSafeZone(spawn.row, spawn.col);
    }
  }

  /**
   * Clear a safe zone around a spawn point
   * Ensures the player has escape paths and won't be trapped
   */
  clearSafeZone(centerRow, centerCol) {
    // Clear a 3x3 area around the spawn point
    for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
      for (let colOffset = -1; colOffset <= 1; colOffset++) {
        const row = centerRow + rowOffset;
        const col = centerCol + colOffset;
        
        // Check bounds
        if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
          // Only clear destructible blocks, never walls
          if (this.map[row][col] === TILE_BLOCK) {
            this.map[row][col] = TILE_EMPTY;
          }
        }
      }
    }
    
    // Ensure additional escape paths in cardinal directions
    const escapeDirections = [
      { dr: -2, dc: 0 },  // up
      { dr: 2, dc: 0 },   // down  
      { dr: 0, dc: -2 },  // left
      { dr: 0, dc: 2 }    // right
    ];
    
    for (const dir of escapeDirections) {
      const row = centerRow + dir.dr;
      const col = centerCol + dir.dc;
      
      if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
        if (this.map[row][col] === TILE_BLOCK) {
          this.map[row][col] = TILE_EMPTY;
        }
      }
    }
  }

  /**
   * Remove player from game
   */
  removePlayer(playerId) {
    this.players.delete(playerId);
  }

  /**
   * Update player smooth movement
   */
  updatePlayerMovement(playerId, dt) {
    const player = this.players.get(playerId);
    if (!player || !player.isAlive) return;

    const speedTilesPerSec = 3 + (player.speedBoosts * 0.5);
    const speed = speedTilesPerSec * dt;

    if (player.targetRow !== null && player.targetCol !== null) {
      if (player.targetRow !== player.rowPrecise) {
        const dir = player.targetRow > player.rowPrecise ? 1 : -1;
        const remaining = Math.abs(player.targetRow - player.rowPrecise);
        const step = Math.min(speed, remaining);
        player.rowPrecise += dir * step;
      } else if (player.targetCol !== player.colPrecise) {
        const dir = player.targetCol > player.colPrecise ? 1 : -1;
        const remaining = Math.abs(player.targetCol - player.colPrecise);
        const step = Math.min(speed, remaining);
        player.colPrecise += dir * step;
      }

      // Arrived at target
      if (Math.abs(player.rowPrecise - player.targetRow) < 0.0001 && 
          Math.abs(player.colPrecise - player.targetCol) < 0.0001) {
        player.rowPrecise = player.targetRow;
        player.colPrecise = player.targetCol;
        player.row = player.targetRow;
        player.col = player.targetCol;
        player.targetRow = null;
        player.targetCol = null;
        player.isMoving = false;
      }
    }
  }

  /**
   * Move player toward target tile if walkable
   */
  movePlayer(playerId, direction, alternateDirection = null) {
    const player = this.players.get(playerId);
    if (!player || !player.isAlive) return false;

    // Only update queue if:
    // 1. Not currently moving, OR
    // 2. Direction is different from the current movement direction
    const isMoving = player.targetRow !== null || player.targetCol !== null;
    const isDifferentDirection = direction !== player.lastMoveDir;
    
    if (isMoving && !isDifferentDirection) {
      // Same direction while already moving - ignore to prevent double execution
      return false;
    }

    // Queue the primary direction and alternate for responsive movement with fallback
    player.queuedDirection = direction;
    player.alternateQueuedDirection = alternateDirection;
    return true;
  }

  /**
   * Process queued movement for a player
   * Called during game tick to execute queued directions
   * Tries alternate direction if primary is blocked
   */
  processPlayerMovement(playerId) {
    const player = this.players.get(playerId);
    if (!player || !player.isAlive || !player.queuedDirection) return false;

    // Only attempt move if we've arrived at the previous target
    if (player.targetRow !== null || player.targetCol !== null) {
      return false; // Still moving, can't queue another
    }

    // Try primary direction first
    let direction = player.queuedDirection;
    if (!this._tryMoveInDirection(player, direction)) {
      // Primary direction blocked, try alternate if available
      if (player.alternateQueuedDirection && player.alternateQueuedDirection !== direction) {
        direction = player.alternateQueuedDirection;
        if (!this._tryMoveInDirection(player, direction)) {
          // Both directions blocked, clear the queue
          player.queuedDirection = null;
          player.alternateQueuedDirection = null;
          return false;
        }
      } else {
        // No alternate or same as primary, just fail
        player.queuedDirection = null;
        player.alternateQueuedDirection = null;
        return false;
      }
    }

    // Clear queue after successful move
    player.queuedDirection = null;
    player.alternateQueuedDirection = null;
    return true;
  }

  /**
   * Helper: Try to move player in a specific direction
   * Returns true if move was executed, false if blocked
   */
  _tryMoveInDirection(player, direction) {
    let newRow = player.row;
    let newCol = player.col;

    switch (direction) {
      case 'up': newRow--; break;
      case 'down': newRow++; break;
      case 'left': newCol--; break;
      case 'right': newCol++; break;
      default: return false;
    }

    // Check bounds
    if (newRow < 0 || newRow >= ROWS || newCol < 0 || newCol >= COLS) {
      return false;
    }

    // Check if tile is walkable
    if (this.map[newRow][newCol] !== TILE_EMPTY) {
      return false;
    }

    // Check if bomb at target
    if (this.isBombAt(newRow, newCol)) {
      return false;
    }

    // Move is valid, execute it
    player.targetRow = newRow;
    player.targetCol = newCol;
    player.lastMoveDir = direction;
    player.isMoving = true;
    return true;
  }

  /**
   * Check if bomb exists at position
   */
  isBombAt(row, col) {
    return this.bombs.some(b => b.row === row && b.col === col);
  }

  /**
   * Place bomb at player position
   */
  placeBomb(playerId) {
    const player = this.players.get(playerId);
    if (!player || !player.isAlive || player.bombCount >= player.maxBombs) {
      return false;
    }

    if (this.isBombAt(player.row, player.col)) {
      return false;
    }

    this.bombs.push({
      row: player.row,
      col: player.col,
      timer: 3.0,
      playerId: playerId,
    });

    player.bombCount++;
    return true;
  }

  /**
   * Update bombs and handle explosions
   */
  updateBombs(dt) {
    const explosions = [];

    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      bomb.timer -= dt;

      if (bomb.timer <= 0) {
        // Explode
        explosions.push(...this.createExplosion(bomb.row, bomb.col, bomb.playerId));
        this.bombs.splice(i, 1);

        const player = this.players.get(bomb.playerId);
        if (player) {
          player.bombCount--;
        }
      }
    }

    return explosions;
  }

  /**
   * Create explosion pattern and return explosion data
   */
  createExplosion(centerRow, centerCol, playerId) {
    const player = this.players.get(playerId);
    const explosionRange = player ? player.bombRange : 2;
    const explosions = [];
    const directions = [
      { dr: -1, dc: 0 }, // up
      { dr: 1, dc: 0 },  // down
      { dr: 0, dc: -1 }, // left
      { dr: 0, dc: 1 }   // right
    ];

    // Center explosion
    explosions.push({ row: centerRow, col: centerCol, timer: 0.6 });

    // Directional explosions
    for (let dir of directions) {
      for (let i = 1; i <= explosionRange; i++) {
        const row = centerRow + (dir.dr * i);
        const col = centerCol + (dir.dc * i);

        // Bounds check
        if (row < 0 || row >= ROWS || col < 0 || col >= COLS) break;

        // Hit wall
        if (this.map[row][col] === TILE_WALL) break;

        explosions.push({ row, col, timer: 0.6 });

        // Hit block
        if (this.map[row][col] === TILE_BLOCK) {
          this.map[row][col] = TILE_EMPTY;
          // Spawn powerup (40% chance)
          if (Math.random() < 0.4) {
            const types = ['bomb', 'flame', 'speed'];
            const type = types[Math.floor(Math.random() * types.length)];
            this.powerups.push({ row, col, type });
          }
          break;
        }
      }
    }

    this.explosions.push(...explosions);
    return explosions;
  }

  /**
   * Apply continuous flame damage while explosions are active
   */
  applyExplosionDamage() {
    if (this.explosions.length === 0) return;

    for (const [, player] of this.players) {
      if (!player.isAlive || this.isPlayerInvulnerable(player)) continue;

      const onFlame = this.explosions.some(explosion => (
        explosion.row === player.row && explosion.col === player.col
      ));

      if (onFlame) {
        this.damagePlayer(player.id);
      }
    }
  }

  /**
   * Check if a player is invulnerable (post-respawn protection)
   */
  isPlayerInvulnerable(player) {
    return player.invulnerabilityTimer > 0;
  }

  /**
   * Damage a player (lose life)
   */
  damagePlayer(playerId) {
    const player = this.players.get(playerId);
    if (!player) return;

    player.lives--;
    if (player.lives > 0) {
      // Start death animation phase (0.5 seconds)
      player.isAlive = false;
      player.respawnTimer = 0.5;

      // Reposition to spawn
      const { spawnRow, spawnCol } = this.getSpawnPosition(
        Array.from(this.players.values()).findIndex(p => p.id === playerId)
      );
      player.row = spawnRow;
      player.col = spawnCol;
      player.rowPrecise = spawnRow;
      player.colPrecise = spawnCol;
      player.targetRow = null;
      player.targetCol = null;
      player.queuedDirection = null;
      player.alternateQueuedDirection = null;
      player.lastMoveDir = 'down';
    } else {
      player.isAlive = false;
    }
  }

  /**
   * Update respawn timers and invulnerability
   */
  updateRespawns(dt) {
    for (const [, player] of this.players) {
      // Phase 1: Death animation (respawnTimer > 0, player not alive)
      if (!player.isAlive && player.lives > 0) {
        player.respawnTimer -= dt;
        if (player.respawnTimer <= 0) {
          // Transition to Phase 2: Respawn with invulnerability (1.5 seconds of blinking protection)
          player.isAlive = true;
          player.invulnerabilityTimer = 1.5;
          player.respawnTimer = 0;
          player.queuedDirection = null; // Clear queued input on respawn
        }
      }
      
      // Phase 2: Invulnerability countdown (post-respawn protection)
      if (player.isAlive && player.invulnerabilityTimer > 0) {
        player.invulnerabilityTimer -= dt;
      }
    }
  }
  /**
   * Update and clear expired explosions
   */
  updateExplosions(dt) {
    // Continuous damage for full flame lifetime
    this.applyExplosionDamage();

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].timer -= dt;
      if (this.explosions[i].timer <= 0) {
        this.explosions.splice(i, 1);
      }
    }
  }

  /**
   * Check powerup collection
   */
  checkPowerupCollection() {
    for (const [, player] of this.players) {
      if (!player.isAlive) continue;

      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const powerup = this.powerups[i];
        if (powerup.row === player.row && powerup.col === player.col) {
          this.collectPowerup(player.id, powerup.type);
          this.powerups.splice(i, 1);
        }
      }
    }
  }

  /**
   * Collect a powerup
   */
  collectPowerup(playerId, type) {
    const player = this.players.get(playerId);
    if (!player) return;

    // Set/refresh the 20-second timer for this powerup type
    player.powerupTimers[type] = 20;
    this._applyPowerupEffects(player);
  }

  /**
   * Tick powerup timers and expire them when they run out
   */
  updatePowerupTimers(dt) {
    for (const [, player] of this.players) {
      let changed = false;
      for (const type of ['bomb', 'flame', 'speed']) {
        if (player.powerupTimers[type] > 0) {
          player.powerupTimers[type] -= dt;
          if (player.powerupTimers[type] <= 0) {
            player.powerupTimers[type] = 0;
            changed = true;
          }
        }
      }
      if (changed) {
        this._applyPowerupEffects(player);
      }
    }
  }

  /**
   * Recalculate player stats from active powerup timers
   */
  _applyPowerupEffects(player) {
    player.maxBombs = player.baseBombs + (player.powerupTimers.bomb > 0 ? 1 : 0);
    player.bombRange = player.baseRange + (player.powerupTimers.flame > 0 ? 1 : 0);
    player.speedBoosts = player.powerupTimers.speed > 0 ? 1 : 0;
  }

  /**
   * Get game state snapshot for clients
   */
  getState() {
    return {
      players: Array.from(this.players.values()).map(p => ({
        id: p.id,
        nickname: p.nickname,
        character: p.character,
        row: p.row,
        col: p.col,
        rowPrecise: p.rowPrecise,
        colPrecise: p.colPrecise,
        lives: p.lives,
        isAlive: p.isAlive,
        invulnerabilityTimer: p.invulnerabilityTimer,
        lastMoveDir: p.lastMoveDir,
        teamId: p.teamId || null,
        maxBombs: p.maxBombs,
        bombRange: p.bombRange,
        speedBoosts: p.speedBoosts,
      })),
      bombs: this.bombs.map(b => ({ row: b.row, col: b.col, timer: b.timer })),
      explosions: this.explosions.map(e => ({ row: e.row, col: e.col })),
      powerups: this.powerups,
      map: this.map,
    };
  }

  /**
   * Check win condition
   */
  getWinner(gameMode = 'multiplayer') {
    const alive = Array.from(this.players.values()).filter(p => p.lives > 0);
    
    if (gameMode === 'solo') {
      // In solo mode: human wins if all AI are dead, no winner if human dies
      const aliveHumans = alive.filter(p => !p.isAI);
      const aliveAI = alive.filter(p => p.isAI);
      
      console.log(`[Solo Win Check] Alive humans: ${aliveHumans.length}, Alive AI: ${aliveAI.length}`);
      
      if (aliveHumans.length === 0) {
        console.log(`[Solo] Human player died - Game Over`);
        return null; // Human died, no winner (game over)
      }
      
      if (aliveAI.length === 0 && aliveHumans.length > 0) {
        console.log(`[Solo] Human player wins! All AI defeated.`);
        return aliveHumans[0]; // Human beat all AI
      }
      
      return null; // Game continues
    } else {
      // Multiplayer mode: last player standing wins
      if (alive.length === 1) {
        return alive[0];
      }
      return null;
    }
  }
}
