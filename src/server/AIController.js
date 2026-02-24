import { ROWS, COLS, TILE_WALL, TILE_BLOCK, TILE_EMPTY } from '../game/map.js';

/**
 * AI Controller for managing AI player behavior
 * Handles movement decisions, pathfinding, and basic game logic for AI players
 */
export class AIController {
  constructor(gameState) {
    this.gameState = gameState;
    this.normalDecisionInterval = 0.8; // Normal decisions every 0.8 seconds
    this.emergencyDecisionInterval = 0.2; // Emergency decisions every 0.2 seconds
    this.postBombRetreatDuration = 3.6; // bomb fuse (3.0s) + flame window (0.6s)
    this.directions = ['up', 'down', 'left', 'right'];
  }

  /**
   * Update all AI players (called each game tick)
   */
  updateAllAI(dt) {
    for (const [playerId, player] of this.gameState.players.entries()) {
      if (player.isAI && player.isAlive) {
        this.updateAIPlayer(player, dt);
      }
    }
  }

  /**
   * Update a single AI player's behavior
   */
  updateAIPlayer(player, dt) {
    if (!player.aiState) return;

    // Check if player is in immediate danger
    const inDanger = !this.isPositionSafeFromBombs(player.row, player.col);
    const inPostBombRetreat = this.isPostBombRetreatActive(player);
    
    // Use faster decision making when in danger or retreating from recently placed bomb
    const decisionInterval = (inDanger || inPostBombRetreat) ? this.emergencyDecisionInterval : this.normalDecisionInterval;

    // Update cooldowns
    player.aiState.decisionCooldown -= dt;
    player.aiState.bombCooldown -= dt;

    // If in immediate danger, interrupt current movement and decide immediately
    if (inDanger && player.aiState.decisionCooldown > this.emergencyDecisionInterval) {
      player.aiState.decisionCooldown = 0; // Force immediate decision
    }

    // Make movement decisions
    if (player.aiState.decisionCooldown <= 0) {
      this.makeMovementDecision(player);
      player.aiState.decisionCooldown = decisionInterval;
      player.aiState.lastDecisionTime = Date.now();
    }

    // Make bomb placement decisions (separate from movement)
    if (!inPostBombRetreat && player.aiState.bombCooldown <= 0 && player.bombCount < player.maxBombs) {
      this.makeBombDecision(player);
      // Shorter cooldown for first bomb placement, longer for subsequent bombs
      player.aiState.bombCooldown = player.bombCount > 0 ? 5 : 1.5;
    }
  }

  /**
   * Make a movement decision for an AI player
   */
  makeMovementDecision(player) {
    // Check if player is in immediate danger
    const inDanger = !this.isPositionSafeFromBombs(player.row, player.col);
    const inPostBombRetreat = this.isPostBombRetreatActive(player);
    const isMoving = player.targetRow !== null || player.targetCol !== null;
    const isGridAligned = this.isPlayerGridAligned(player);
    
    // Never retarget while between tiles to avoid clipping through walls
    if (isMoving && !isGridAligned) {
      return;
    }

    // If not in danger/retreat and already moving, let movement finish
    if (!inDanger && !inPostBombRetreat && isMoving) {
      return;
    }

    // If danger/retreat and aligned, clear current target so escape can be recalculated safely
    if ((inDanger || inPostBombRetreat) && isMoving && isGridAligned) {
      player.targetRow = null;
      player.targetCol = null;
    }

    // Get possible valid moves
    const validMoves = this.getValidMoves(player);
    
    if (validMoves.length === 0) {
      // No valid moves, stay put
      player.aiState.currentDirection = null;
      return;
    }

    let chosenDirection;

    if (inPostBombRetreat) {
      // After placing bomb: move to safety, then stand still until retreat window ends
      const retreatMoves = this.getPostBombRetreatMoves(player, validMoves);
      if (retreatMoves.length > 0) {
        chosenDirection = this.chooseBestPostBombMove(player, retreatMoves);
      } else {
        chosenDirection = null;
      }
    } else if (inDanger) {
      // Emergency: prioritize escape moves
      const escapeMoves = this.getEscapeMoves(player, validMoves);
      if (escapeMoves.length > 0) {
        chosenDirection = this.chooseBestEscapeMove(escapeMoves, player);
      } else {
        // No escape moves available - stay put and wait for bomb to explode safely
        chosenDirection = null;
      }
    } else {
      // Normal: prioritize power-ups first, then hunt other players
      const targetMoves = this.getTargetMoves(player, validMoves);
      const huntMoves = this.getHuntMoves(player, validMoves);
      
      // Check if we're going towards a power-up (highest priority)
      const nearestPowerup = this.findNearestPowerup(player.row, player.col);
      if (nearestPowerup && targetMoves.length > 0) {
        const powerupDistance = Math.abs(player.row - nearestPowerup.row) + Math.abs(player.col - nearestPowerup.col);
        if (powerupDistance <= 5) { // If power-up is within 5 tiles, prioritize it
          chosenDirection = this.chooseRandomDirection(targetMoves);
        }
      }
      
      // If no power-up targeting, hunt enemies
      if (!chosenDirection && huntMoves.length > 0) {
        chosenDirection = this.chooseBestHuntMove(huntMoves, player);
      }
      
      // Fallback to general targets
      if (!chosenDirection) {
        chosenDirection = this.chooseRandomDirection(targetMoves.length > 0 ? targetMoves : validMoves);
      }
    }
    
    player.aiState.currentDirection = chosenDirection;

    // Set the target position based on chosen direction
    this.setPlayerTarget(player, chosenDirection);

    // Debug logging disabled - uncomment if needed for debugging
    // console.log(`[AI] Player ${player.id} ${inDanger ? 'ESCAPING' : 'exploring'} - moving ${chosenDirection}`);
  }

  /**
   * Make a bomb placement decision for an AI player
   */
  makeBombDecision(player) {
    console.log(`[AI Debug] Player ${player.id} considering bomb placement...`);
    
    // Give grace period after spawn (3 seconds) to move away from spawn position
    if (player.aiState.spawnTime && Date.now() - player.aiState.spawnTime < 3000) {
      console.log(`[AI Debug] Player ${player.id} - still in grace period after spawn`);
      return false;
    }
    
    // Don't place first bomb at spawn position
    if (player.bombCount === 0 && player.row === player.spawnRow && player.col === player.spawnCol) {
      console.log(`[AI Debug] Player ${player.id} - don't place first bomb at spawn position`);
      return false;
    }
    
    // Check if we can place a bomb at current position
    if (this.gameState.isBombAt(player.row, player.col)) {
      console.log(`[AI Debug] Player ${player.id} - bomb already at position`);
      return false;
    }

    // Check bomb capacity
    if (player.bombCount >= player.maxBombs) {
      console.log(`[AI Debug] Player ${player.id} has reached max bombs (${player.bombCount}/${player.maxBombs})`);
      return false;
    }

    // Calculate strategic value of placing a bomb here
    const bombValue = this.calculateBombValue(player.row, player.col, player);
    
    console.log(`[AI Debug] Player ${player.id} bomb value: ${bombValue}, maxBombs: ${player.maxBombs}, currentBombs: ${player.bombCount}`);
    
    // Strategic bomb placement - only place bombs near blocks or enemies
    const shouldPlaceBomb = bombValue >= 10; // Require at least 10 value (1 block or 1 enemy minimum)

    // Never place a bomb if we can't step off the bomb tile at all
    const immediateStepMoves = this.getValidMoves(player);
    if (immediateStepMoves.length === 0) {
      console.log(`[AI Debug] Player ${player.id} skipped bomb - no immediate step off bomb tile`);
      return false;
    }

    // Require a short reachable path to a safe tile (corridors are allowed)
    const canReachSafeTile = this.canReachSafeTileAfterBombPlacement(
      player,
      player.row,
      player.col,
      player.bombRange,
      6
    );
    if (!canReachSafeTile) {
      console.log(`[AI Debug] Player ${player.id} skipped bomb - no reachable safe tile after placement`);
      return false;
    }
    
    if (shouldPlaceBomb) {
      const success = this.gameState.placeBomb(player.id);
      if (success) {
        console.log(`[AI] Player ${player.id} placed bomb at (${player.row}, ${player.col}) - value: ${bombValue}, bombs: ${player.bombCount}/${player.maxBombs}`);

        // Enter post-bomb retreat mode: escape then hold safe tile until bomb+flame window ends
        this.startPostBombRetreat(player, player.row, player.col, player.bombRange);
        
        // Force immediate escape by finding a safe direction to move
        const validMoves = this.getValidMoves(player);
        const retreatMoves = this.getPostBombRetreatMoves(player, validMoves);
        
        // Clear current movement
        player.targetRow = null;
        player.targetCol = null;
        
        // Set escape direction immediately (don't wait for next decision cycle)
        if (retreatMoves.length > 0) {
          const escapeDir = this.chooseBestPostBombMove(player, retreatMoves);
          this.setPlayerTarget(player, escapeDir);
          player.aiState.currentDirection = escapeDir;
        } else if (validMoves.length > 0) {
          // No escape moves, just stay put
          player.aiState.currentDirection = null;
        }
        
        player.aiState.decisionCooldown = 0; // Still force quick re-evaluation if needed
        
        return true;
      } else {
        console.log(`[AI Debug] Player ${player.id} failed to place bomb`);
      }
    } else {
      console.log(`[AI Debug] Player ${player.id} chose not to place bomb (value: ${bombValue})`);
    }
    
    return false;
  }

  canReachSafeTileAfterBombPlacement(player, bombRow, bombCol, bombRange, maxDepth = 6) {
    const queue = [];
    const visited = new Set();

    const startMoves = this.getValidMoves(player);
    for (const direction of startMoves) {
      let row = player.row;
      let col = player.col;

      switch (direction) {
        case 'up': row--; break;
        case 'down': row++; break;
        case 'left': col--; break;
        case 'right': col++; break;
      }

      const key = `${row},${col}`;
      visited.add(key);
      queue.push({ row, col, depth: 1 });
    }

    while (queue.length > 0) {
      const node = queue.shift();
      const unsafeFromOwnBomb = this.isPositionInBombExplosion(node.row, node.col, bombRow, bombCol, bombRange);
      const safeFromOtherThreats = this.isPositionSafeFromBombs(node.row, node.col);

      if (!unsafeFromOwnBomb && safeFromOtherThreats) {
        return true;
      }

      if (node.depth >= maxDepth) continue;

      const directions = [
        { dr: -1, dc: 0 },
        { dr: 1, dc: 0 },
        { dr: 0, dc: -1 },
        { dr: 0, dc: 1 }
      ];

      for (const dir of directions) {
        const nextRow = node.row + dir.dr;
        const nextCol = node.col + dir.dc;

        if (nextRow < 0 || nextRow >= ROWS || nextCol < 0 || nextCol >= COLS) continue;
        if (nextRow === bombRow && nextCol === bombCol) continue; // bomb tile will be occupied

        const tile = this.gameState.map[nextRow][nextCol];
        if (tile === TILE_WALL || tile === TILE_BLOCK) continue;

        const hasBomb = this.gameState.bombs.some(bomb => bomb.row === nextRow && bomb.col === nextCol);
        if (hasBomb) continue;

        let occupied = false;
        for (const [, otherPlayer] of this.gameState.players.entries()) {
          if (otherPlayer.id !== player.id && otherPlayer.isAlive && otherPlayer.row === nextRow && otherPlayer.col === nextCol) {
            occupied = true;
            break;
          }
        }
        if (occupied) continue;

        const nextKey = `${nextRow},${nextCol}`;
        if (visited.has(nextKey)) continue;

        visited.add(nextKey);
        queue.push({ row: nextRow, col: nextCol, depth: node.depth + 1 });
      }
    }

    return false;
  }

  startPostBombRetreat(player, row, col, bombRange) {
    if (!player.aiState) return;
    player.aiState.postBombRetreat = {
      row,
      col,
      bombRange,
      until: Date.now() + (this.postBombRetreatDuration * 1000)
    };
  }

  isPostBombRetreatActive(player) {
    if (!player.aiState || !player.aiState.postBombRetreat) return false;

    if (Date.now() > player.aiState.postBombRetreat.until) {
      player.aiState.postBombRetreat = null;
      return false;
    }

    return true;
  }

  isPositionUnsafeFromPostBomb(player, row, col) {
    if (!this.isPostBombRetreatActive(player)) return false;

    const retreat = player.aiState.postBombRetreat;
    return this.isPositionInBombExplosion(row, col, retreat.row, retreat.col, retreat.bombRange);
  }

  getPostBombRetreatMoves(player, validMoves) {
    const currentRow = player.row;
    const currentCol = player.col;
    const retreatMoves = [];

    const currentUnsafeFromOwnBomb = this.isPositionUnsafeFromPostBomb(player, currentRow, currentCol);

    for (const direction of validMoves) {
      let targetRow = currentRow;
      let targetCol = currentCol;

      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      const targetUnsafeFromOwnBomb = this.isPositionUnsafeFromPostBomb(player, targetRow, targetCol);

      // If currently unsafe, only moves that leave own bomb blast line are allowed
      if (currentUnsafeFromOwnBomb) {
        if (!targetUnsafeFromOwnBomb && this.isPositionSafeFromBombs(targetRow, targetCol)) {
          retreatMoves.push(direction);
        } else if (targetUnsafeFromOwnBomb) {
          // Corridor case: allow moving farther from own bomb even before fully leaving blast line
          const retreat = player.aiState?.postBombRetreat;
          if (retreat) {
            const currentDistance = Math.abs(currentRow - retreat.row) + Math.abs(currentCol - retreat.col);
            const targetDistance = Math.abs(targetRow - retreat.row) + Math.abs(targetCol - retreat.col);
            if (targetDistance > currentDistance && this.isPositionSafeFromBombs(targetRow, targetCol)) {
              retreatMoves.push(direction);
            }
          }
        }
      }
    }

    return retreatMoves;
  }

  chooseBestPostBombMove(player, moves) {
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    if (!this.isPostBombRetreatActive(player)) {
      return this.chooseBestEscapeMove(moves, player);
    }

    const retreat = player.aiState.postBombRetreat;
    let bestMove = moves[0];
    let bestDistance = -1;

    for (const direction of moves) {
      let targetRow = player.row;
      let targetCol = player.col;

      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      const distance = Math.abs(targetRow - retreat.row) + Math.abs(targetCol - retreat.col);
      if (distance > bestDistance) {
        bestDistance = distance;
        bestMove = direction;
      }
    }

    return bestMove;
  }

  /**
   * Calculate strategic value of placing a bomb at given position
   */
  calculateBombValue(row, col, player) {
    let value = 0;
    const bombRange = player.bombRange;
    const directions = [
      { dr: -1, dc: 0 }, // up
      { dr: 1, dc: 0 },  // down
      { dr: 0, dc: -1 }, // left
      { dr: 0, dc: 1 }   // right
    ];

    // Value for destroying blocks (primary goal)
    let blocksInRange = 0;
    for (let dir of directions) {
      for (let i = 1; i <= bombRange; i++) {
        const checkRow = row + (dir.dr * i);
        const checkCol = col + (dir.dc * i);

        // Check bounds
        if (checkRow < 0 || checkRow >= ROWS || checkCol < 0 || checkCol >= COLS) {
          break;
        }

        // Hit wall - stop explosion
        if (this.gameState.map[checkRow][checkCol] === TILE_WALL) {
          break;
        }

        // Hit destructible block - valuable!
        if (this.gameState.map[checkRow][checkCol] === TILE_BLOCK) {
          value += 15; // Higher value for destroying blocks
          blocksInRange++;
          break; // Block stops explosion
        }
      }
    }

    // Bonus for hitting multiple blocks
    if (blocksInRange >= 2) {
      value += 5; // Bonus for efficient bomb placement
    }

    // Value for threatening other players (secondary goal)
    let playersInRange = 0;
    for (const [, otherPlayer] of this.gameState.players.entries()) {
      if (otherPlayer.id !== player.id && otherPlayer.isAlive) {
        if (this.wouldBombHitPlayer(row, col, otherPlayer, bombRange)) {
          value += 10; // High value for threatening players
          playersInRange++;
        }
      }
    }

    // Bonus for threatening multiple players
    if (playersInRange >= 2) {
      value += 3; // Small bonus for area control
    }

    // Check if this position is adjacent to destructible blocks (easier targeting)
    const adjacentBlocks = this.countAdjacentBlocks(row, col);
    if (adjacentBlocks > 0) {
      value += 3 * adjacentBlocks; // Bonus for being next to blocks
    }

    console.log(`[AI Debug] Bomb value breakdown for player ${player.id} at (${row},${col}): blocks=${blocksInRange}, players=${playersInRange}, adjacent=${adjacentBlocks}, total=${value}`);

    return value;
  }

  /**
   * Count destructible blocks adjacent to position
   */
  countAdjacentBlocks(row, col) {
    let count = 0;
    const directions = [
      { dr: -1, dc: 0 }, { dr: 1, dc: 0 }, 
      { dr: 0, dc: -1 }, { dr: 0, dc: 1 }
    ];

    for (let dir of directions) {
      const checkRow = row + dir.dr;
      const checkCol = col + dir.dc;
      
      if (checkRow >= 0 && checkRow < ROWS && checkCol >= 0 && checkCol < COLS) {
        if (this.gameState.map[checkRow][checkCol] === TILE_BLOCK) {
          count++;
        }
      }
    }

    return count;
  }

  /**
   * Check if a bomb at given position would hit a player
   */
  wouldBombHitPlayer(bombRow, bombCol, targetPlayer, bombRange) {
    const { row: playerRow, col: playerCol } = targetPlayer;
    
    // Check if player is on same row or column as bomb
    if (bombRow === playerRow) {
      const distance = Math.abs(bombCol - playerCol);
      if (distance <= bombRange) {
        return !this.isExplosionBlockedByWall(bombRow, bombCol, playerRow, playerCol);
      }
    }
    
    if (bombCol === playerCol) {
      const distance = Math.abs(bombRow - playerRow);
      if (distance <= bombRange) {
        return !this.isExplosionBlockedByWall(bombRow, bombCol, playerRow, playerCol);
      }
    }
    
    return false;
  }

  /**
   * Get bomb placement threshold based on AI aggressiveness
   */
  getBombPlacementThreshold(player) {
    // AI gets more aggressive as game progresses
    const alivePlayers = Array.from(this.gameState.players.values()).filter(p => p.lives > 0).length;
    const hasAdjacentBlocks = this.countAdjacentBlocks(player.row, player.col) > 0;
    
    // Very aggressive thresholds - place bombs much more frequently
    let threshold;
    if (alivePlayers <= 2) {
      threshold = hasAdjacentBlocks ? 1 : 3; // Very aggressive endgame
    } else if (alivePlayers <= 3) {
      threshold = hasAdjacentBlocks ? 2 : 4; // Aggressive mid-game  
    } else {
      threshold = hasAdjacentBlocks ? 3 : 5; // Aggressive early game
    }

    // Factor in player's power-ups - more bombs = more aggressive
    if (player.maxBombs >= 2) {
      threshold -= 3; // Much more aggressive with extra bomb capacity
    }
    if (player.maxBombs >= 3) {
      threshold -= 4; // Extremely aggressive with multiple bombs
    }
    
    console.log(`[AI Debug] Player ${player.id} threshold: ${threshold}, hasAdjacentBlocks: ${hasAdjacentBlocks}, alivePlayers: ${alivePlayers}, maxBombs: ${player.maxBombs}`);
    
    return Math.max(1, threshold); // Minimum threshold of 1 for very aggressive play
  }

  /**
   * Check if AI has a safe escape route before placing bomb
   */
  hasEscapeRoute(row, col, player) {
    console.log(`[AI Debug] Player ${player.id} checking escape routes...`);
    
    const bombRange = player.bombRange;
    const directions = [
      { dr: -1, dc: 0 }, // up
      { dr: 1, dc: 0 },  // down
      { dr: 0, dc: -1 }, // left
      { dr: 0, dc: 1 }   // right
    ];
    
    let safeRoutes = 0;
    for (let dir of directions) {
      const escapeRow = row + dir.dr;
      const escapeCol = col + dir.dc;
      
      // Check if escape position is valid
      if (!this.isValidMove(escapeRow, escapeCol)) {
        continue;
      }
      
      // Check if escape position would be safe from our bomb
      if (!this.isPositionInBombExplosion(escapeRow, escapeCol, row, col, bombRange)) {
        // Also check if it's safe from other existing bombs
        if (this.isPositionSafeFromBombs(escapeRow, escapeCol)) {
          safeRoutes++;
        }
      }
    }
    
    // Allow bomb placement if there's at least one escape route, or take risk if strategic value is high
    console.log(`[AI Debug] Player ${player.id} escape routes: ${safeRoutes}`);
    return safeRoutes > 0; // Require at least one escape route
  }

  /**
   * Check if position would be hit by a specific bomb explosion
   */
  isPositionInBombExplosion(targetRow, targetCol, bombRow, bombCol, bombRange) {
    // Check if position is the bomb center
    if (targetRow === bombRow && targetCol === bombCol) {
      return true;
    }

    // Check horizontal explosion line
    if (targetRow === bombRow) {
      const distance = Math.abs(targetCol - bombCol);
      if (distance <= bombRange) {
        return !this.isExplosionBlockedByWall(bombRow, bombCol, targetRow, targetCol);
      }
    }

    // Check vertical explosion line
    if (targetCol === bombCol) {
      const distance = Math.abs(targetRow - bombRow);
      if (distance <= bombRange) {
        return !this.isExplosionBlockedByWall(bombRow, bombCol, targetRow, targetCol);
      }
    }

    return false;
  }

  /**
   * Get all valid moves for a player (avoiding walls, blocks, bombs)
   */
  getValidMoves(player) {
    const validMoves = [];
    const currentRow = player.row;
    const currentCol = player.col;

    const moves = [
      { direction: 'up', row: currentRow - 1, col: currentCol },
      { direction: 'down', row: currentRow + 1, col: currentCol },
      { direction: 'left', row: currentRow, col: currentCol - 1 },
      { direction: 'right', row: currentRow, col: currentCol + 1 }
    ];

    for (const move of moves) {
      if (this.isValidMove(move.row, move.col)) {
        validMoves.push(move.direction);
      }
    }

    return validMoves;
  }

  /**
   * Check if a position is valid for movement
   */
  isValidMove(row, col) {
    // Check bounds
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
      return false;
    }

    // Check for walls and blocks
    const tile = this.gameState.map[row][col];
    if (tile === TILE_WALL || tile === TILE_BLOCK) {
      return false;
    }

    // Check for bombs (if bomb system is available)
    const hasBomb = this.gameState.bombs.some(bomb => bomb.row === row && bomb.col === col);
    if (hasBomb) {
      return false;
    }

    // Check for other players (avoid collision)
    for (const [, otherPlayer] of this.gameState.players.entries()) {
      if (otherPlayer.isAlive && otherPlayer.row === row && otherPlayer.col === col) {
        return false;
      }
    }

    return true;
  }

  /**
   * Get safe moves that avoid bomb explosion zones
   */
  getSafeMovesFromBombs(player, validMoves) {
    const safeMoves = [];
    const currentRow = player.row;
    const currentCol = player.col;

    // Check if current position is safe first
    const currentPositionSafe = this.isPositionSafeFromBombs(currentRow, currentCol);
    
    for (const direction of validMoves) {
      let targetRow = currentRow;
      let targetCol = currentCol;

      // Calculate target position
      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      // Check if target position is safe from bombs
      const targetPositionSafe = this.isPositionSafeFromBombs(targetRow, targetCol);
      
      // If current position is dangerous, any safer move is good
      // If current position is safe, only move to safe positions
      if (!currentPositionSafe || targetPositionSafe) {
        safeMoves.push(direction);
      }
    }

    return safeMoves;
  }

  /**
   * Check if a position is safe from bomb explosions
   */
  isPositionSafeFromBombs(row, col) {
    // Active flames are immediately dangerous for their full lifetime
    if (this.gameState.explosions && this.gameState.explosions.some(explosion =>
      explosion.timer > 0 && explosion.row === row && explosion.col === col
    )) {
      return false;
    }

    for (const bomb of this.gameState.bombs) {
      if (this.isPositionInExplosionRange(row, col, bomb)) {
        // Check if bomb is about to explode (less than 1 second left)
        if (bomb.timer <= 1.0) {
          return false; // Position is dangerous
        }
      }
    }
    return true; // Position is safe
  }

  /**
   * Check if a position would be hit by a bomb's explosion
   */
  isPositionInExplosionRange(row, col, bomb) {
    const bombRange = 2; // Default bomb range, should match game settings

    // Check if position is the bomb center
    if (row === bomb.row && col === bomb.col) {
      return true;
    }

    // Check horizontal explosion line
    if (row === bomb.row) {
      const distance = Math.abs(col - bomb.col);
      if (distance <= bombRange) {
        // Check if there's a wall blocking the explosion
        return !this.isExplosionBlockedByWall(bomb.row, bomb.col, row, col);
      }
    }

    // Check vertical explosion line
    if (col === bomb.col) {
      const distance = Math.abs(row - bomb.row);
      if (distance <= bombRange) {
        // Check if there's a wall blocking the explosion
        return !this.isExplosionBlockedByWall(bomb.row, bomb.col, row, col);
      }
    }

    return false;
  }

  /**
   * Check if explosion is blocked by walls between bomb and target
   */
  isExplosionBlockedByWall(bombRow, bombCol, targetRow, targetCol) {
    // Determine direction of explosion
    const rowStep = targetRow > bombRow ? 1 : (targetRow < bombRow ? -1 : 0);
    const colStep = targetCol > bombCol ? 1 : (targetCol < bombCol ? -1 : 0);

    // Check each tile between bomb and target
    let currentRow = bombRow + rowStep;
    let currentCol = bombCol + colStep;

    while (currentRow !== targetRow || currentCol !== targetCol) {
      // Check if there's a wall or block at this position
      if (this.gameState.map[currentRow][currentCol] === TILE_WALL || 
          this.gameState.map[currentRow][currentCol] === TILE_BLOCK) {
        return true; // Explosion is blocked
      }

      currentRow += rowStep;
      currentCol += colStep;
    }

    return false; // No walls blocking
  }

  /**
   * Get moves that lead away from danger (better than just safe moves)
   */
  getEscapeMoves(player, validMoves) {
    const escapeMoves = [];
    const currentRow = player.row;
    const currentCol = player.col;

    for (const direction of validMoves) {
      let targetRow = currentRow;
      let targetCol = currentCol;

      // Calculate target position
      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      // Check if this move gets us further from danger
      if (this.isPositionSaferThanCurrent(currentRow, currentCol, targetRow, targetCol)) {
        escapeMoves.push(direction);
      }
    }

    return escapeMoves;
  }

  /**
   * Check if target position is safer than current position
   */
  isPositionSaferThanCurrent(currentRow, currentCol, targetRow, targetCol) {
    // Get distance from nearest bomb for both positions
    const currentMinDanger = this.getMinimumBombDistance(currentRow, currentCol);
    const targetMinDanger = this.getMinimumBombDistance(targetRow, targetCol);
    
    // Target is safer if it's further from the nearest bomb
    return targetMinDanger > currentMinDanger;
  }

  /**
   * Get distance to nearest dangerous bomb
   */
  getMinimumBombDistance(row, col) {
    let minDistance = Infinity;

    // Consider active flame tiles as immediate threats
    if (this.gameState.explosions) {
      for (const explosion of this.gameState.explosions) {
        if (explosion.timer > 0) {
          const distance = Math.abs(row - explosion.row) + Math.abs(col - explosion.col);
          minDistance = Math.min(minDistance, distance);
        }
      }
    }
    
    for (const bomb of this.gameState.bombs) {
      // Only consider bombs that are about to explode
      if (bomb.timer <= 1.5) {
        const distance = Math.abs(row - bomb.row) + Math.abs(col - bomb.col);
        minDistance = Math.min(minDistance, distance);
      }
    }
    
    return minDistance;
  }

  /**
   * Choose best escape move (furthest from danger)
   */
  chooseBestEscapeMove(moves, player) {
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    let bestMove = moves[0];
    let bestDistance = -1;
    
    const currentRow = player.row;
    const currentCol = player.col;

    for (const direction of moves) {
      let targetRow = currentRow;
      let targetCol = currentCol;

      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      const distance = this.getMinimumBombDistance(targetRow, targetCol);
      if (distance > bestDistance) {
        bestDistance = distance;
        bestMove = direction;
      }
    }

    return bestMove;
  }

  /**
   * Get moves toward interesting targets (players, power-ups, and destructible blocks)
   */
  getTargetMoves(player, validMoves) {
    const targetMoves = [];
    const currentRow = player.row;
    const currentCol = player.col;

    // Priority 1: Find nearest enemy player (highest priority)
    const nearestEnemy = this.findNearestEnemy(currentRow, currentCol, player.id);
    let primaryTarget = nearestEnemy;

    // Priority 2: Find nearest power-up (high priority)
    if (!primaryTarget) {
      primaryTarget = this.findNearestPowerup(currentRow, currentCol);
    }

    // Priority 3: Find strategic blocks to destroy (blocks that open paths)
    if (!primaryTarget) {
      primaryTarget = this.findStrategicBlock(currentRow, currentCol);
    }

    // Priority 4: Find any destructible block as fallback
    if (!primaryTarget) {
      primaryTarget = this.findNearestDestructibleBlock(currentRow, currentCol);
    }
    if (!primaryTarget) {
      return []; // No targets found
    }

    // Get moves that bring us closer to the target
    for (const direction of validMoves) {
      let targetRow = currentRow;
      let targetCol = currentCol;

      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      // Check if this move brings us closer to the target
      const currentDistance = Math.abs(currentRow - primaryTarget.row) + Math.abs(currentCol - primaryTarget.col);
      const newDistance = Math.abs(targetRow - primaryTarget.row) + Math.abs(targetCol - primaryTarget.col);
      
      if (newDistance < currentDistance) {
        targetMoves.push(direction);
      }
    }

    return targetMoves;
  }

  /**
   * Get moves that actively hunt other players
   */
  getHuntMoves(player, validMoves) {
    const huntMoves = [];
    const currentRow = player.row;
    const currentCol = player.col;

    // Find nearest enemy within hunting range (6 tiles)
    const nearestEnemy = this.findNearestEnemy(currentRow, currentCol, player.id, 6);
    if (!nearestEnemy) {
      return []; // No nearby enemies to hunt
    }

    // Get moves that bring us closer to the enemy
    for (const direction of validMoves) {
      let targetRow = currentRow;
      let targetCol = currentCol;

      switch (direction) {
        case 'up': targetRow--; break;
        case 'down': targetRow++; break;
        case 'left': targetCol--; break;
        case 'right': targetCol++; break;
      }

      // Check if this move brings us closer to the enemy
      const currentDistance = Math.abs(currentRow - nearestEnemy.row) + Math.abs(currentCol - nearestEnemy.col);
      const newDistance = Math.abs(targetRow - nearestEnemy.row) + Math.abs(targetCol - nearestEnemy.col);
      
      if (newDistance < currentDistance) {
        huntMoves.push(direction);
      }
    }

    return huntMoves;
  }

  /**
   * Choose the best hunting move (move that gets closest to enemy)
   */
  chooseBestHuntMove(huntMoves, player) {
    if (huntMoves.length === 0) return null;
    if (huntMoves.length === 1) return huntMoves[0];

    // For now, just pick randomly from valid hunt moves
    // Could be enhanced to pick the most strategic hunting move
    return huntMoves[Math.floor(Math.random() * huntMoves.length)];
  }

  /**
   * Find strategic blocks that open up pathways and access to new areas
   */
  findStrategicBlock(row, col) {
    let bestBlock = null;
    let bestScore = 0;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.gameState.map[r][c] === TILE_BLOCK) {
          const distance = Math.abs(row - r) + Math.abs(col - c);
          if (distance > 8) continue; // Skip blocks too far away

          let score = 0;
          
          // Score based on how many empty spaces this block connects to
          const emptyNeighbors = this.countEmptyNeighbors(r, c);
          score += emptyNeighbors * 5;

          // Bonus for blocks that are chokepoints (blocking access to areas)
          if (this.isChokepoint(r, c)) {
            score += 10;
          }

          // Bonus for blocks near corners or edges (often block pathways)
          if (r <= 2 || r >= ROWS - 3 || c <= 2 || c >= COLS - 3) {
            score += 3;
          }

          // Penalty for distance (prefer closer blocks)
          score -= distance * 0.5;

          if (score > bestScore) {
            bestScore = score;
            bestBlock = { row: r, col: c, score };
          }
        }
      }
    }

    return bestBlock;
  }

  /**
   * Count empty neighbors around a position
   */
  countEmptyNeighbors(row, col) {
    let count = 0;
    const directions = [{ dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 }];

    for (let dir of directions) {
      const newRow = row + dir.dr;
      const newCol = col + dir.dc;
      
      if (newRow >= 0 && newRow < ROWS && newCol >= 0 && newCol < COLS) {
        if (this.gameState.map[newRow][newCol] === TILE_EMPTY) {
          count++;
        }
      }
    }

    return count;
  }

  /**
   * Check if a block is a chokepoint that blocks access to areas
   */
  isChokepoint(row, col) {
    // Check if removing this block would connect two separate empty areas
    const directions = [{ dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 }];
    let emptyDirections = 0;
    
    for (let dir of directions) {
      const newRow = row + dir.dr;
      const newCol = col + dir.dc;
      
      if (newRow >= 0 && newRow < ROWS && newCol >= 0 && newCol < COLS) {
        if (this.gameState.map[newRow][newCol] === TILE_EMPTY) {
          emptyDirections++;
        }
      }
    }

    // A block is strategic if it has empty spaces on 2+ sides (connects areas)
    return emptyDirections >= 2;
  }

  /**
   * Find nearest power-up
   */
  findNearestPowerup(row, col) {
    let nearest = null;
    let minDistance = Infinity;

    for (const powerup of this.gameState.powerups) {
      const distance = Math.abs(row - powerup.row) + Math.abs(col - powerup.col);
      if (distance < minDistance) {
        minDistance = distance;
        nearest = { row: powerup.row, col: powerup.col, type: powerup.type };
      }
    }

    return nearest;
  }

  /**
   * Find nearest destructible block
   */
  findNearestDestructibleBlock(row, col) {
    let nearest = null;
    let minDistance = Infinity;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.gameState.map[r][c] === TILE_BLOCK) {
          const distance = Math.abs(row - r) + Math.abs(col - c);
          if (distance < minDistance) {
            minDistance = distance;
            nearest = { row: r, col: c };
          }
        }
      }
    }

    return nearest;
  }

  /**
   * Choose a random direction from valid moves
   */
  chooseRandomDirection(validMoves) {
    if (validMoves.length === 0) return null;
    
    const randomIndex = Math.floor(Math.random() * validMoves.length);
    return validMoves[randomIndex];
  }

  /**
   * Set target position for player based on direction
   */
  setPlayerTarget(player, direction) {
    if (!direction) {
      // Clear target when direction is null (make player stop moving)
      player.targetRow = null;
      player.targetCol = null;
      return;
    }

    // Only assign new AI targets when player is aligned to grid center
    if (!this.isPlayerGridAligned(player)) {
      return;
    }

    let targetRow = player.row;
    let targetCol = player.col;

    switch (direction) {
      case 'up':
        targetRow--;
        player.lastMoveDir = 'up';
        break;
      case 'down':
        targetRow++;
        player.lastMoveDir = 'down';
        break;
      case 'left':
        targetCol--;
        player.lastMoveDir = 'left';
        break;
      case 'right':
        targetCol++;
        player.lastMoveDir = 'right';
        break;
    }

    // Validate target tile before assigning movement
    if (!this.isValidMove(targetRow, targetCol)) {
      player.targetRow = null;
      player.targetCol = null;
      return;
    }

    // Set the target (this triggers the existing movement system)
    player.targetRow = targetRow;
    player.targetCol = targetCol;
  }

  isPlayerGridAligned(player) {
    const rowPrecise = typeof player.rowPrecise === 'number' ? player.rowPrecise : player.row;
    const colPrecise = typeof player.colPrecise === 'number' ? player.colPrecise : player.col;
    const rowOffset = Math.abs(rowPrecise - Math.round(rowPrecise));
    const colOffset = Math.abs(colPrecise - Math.round(colPrecise));
    return rowOffset < 0.0001 && colOffset < 0.0001;
  }

  /**
   * Find nearest enemy player
   */
  findNearestEnemy(row, col, playerId, maxDistance = Infinity) {
    let nearest = null;
    let minDistance = Infinity;

    for (const [id, enemyPlayer] of this.gameState.players.entries()) {
      if (id !== playerId && enemyPlayer.isAlive) {
        const distance = Math.abs(row - enemyPlayer.row) + Math.abs(col - enemyPlayer.col);
        if (distance < minDistance && distance <= maxDistance) {
          minDistance = distance;
          nearest = { row: enemyPlayer.row, col: enemyPlayer.col, id: enemyPlayer.id, distance };
        }
      }
    }

    return nearest;
  }

  /**
   * Get debug info for AI state
   */
  getAIDebugInfo() {
    const aiPlayers = Array.from(this.gameState.players.values()).filter(p => p.isAI);
    return aiPlayers.map(player => ({
      id: player.id,
      nickname: player.nickname,
      position: { row: player.row, col: player.col },
      currentDirection: player.aiState?.currentDirection,
      decisionCooldown: player.aiState?.decisionCooldown,
      isMoving: player.targetRow !== null || player.targetCol !== null
    }));
  }
}