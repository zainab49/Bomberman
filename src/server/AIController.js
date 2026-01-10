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
    
    // Use faster decision making when in danger
    const decisionInterval = inDanger ? this.emergencyDecisionInterval : this.normalDecisionInterval;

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
  }

  /**
   * Make a movement decision for an AI player
   */
  makeMovementDecision(player) {
    // Check if player is in immediate danger
    const inDanger = !this.isPositionSafeFromBombs(player.row, player.col);
    
    // If in danger, interrupt current movement to escape immediately
    if (inDanger && (player.targetRow !== null || player.targetCol !== null)) {
      player.targetRow = null;
      player.targetCol = null;
      // Force immediate escape decision
    } else if (!inDanger && (player.targetRow !== null || player.targetCol !== null)) {
      // If not in danger, let current movement finish
      return;
    }

    // Get possible valid moves
    const validMoves = this.getValidMoves(player);
    
    if (validMoves.length === 0) {
      // No valid moves, stay put
      player.aiState.currentDirection = null;
      return;
    }

    let chosenDirection;
    
    if (inDanger) {
      // Emergency: prioritize escape moves
      const escapeMoves = this.getEscapeMoves(player, validMoves);
      chosenDirection = this.chooseBestEscapeMove(escapeMoves.length > 0 ? escapeMoves : validMoves, player);
    } else {
      // Normal: explore or find targets
      const targetMoves = this.getTargetMoves(player, validMoves);
      chosenDirection = this.chooseRandomDirection(targetMoves.length > 0 ? targetMoves : validMoves);
    }
    
    player.aiState.currentDirection = chosenDirection;

    // Set the target position based on chosen direction
    this.setPlayerTarget(player, chosenDirection);

    // Debug logging disabled - uncomment if needed for debugging
    // console.log(`[AI] Player ${player.id} ${inDanger ? 'ESCAPING' : 'exploring'} - moving ${chosenDirection}`);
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
   * Get moves toward interesting targets (destructible blocks)
   */
  getTargetMoves(player, validMoves) {
    const targetMoves = [];
    const currentRow = player.row;
    const currentCol = player.col;

    // Find nearest destructible block
    const nearestBlock = this.findNearestDestructibleBlock(currentRow, currentCol);
    
    if (!nearestBlock) {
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
      const currentDistance = Math.abs(currentRow - nearestBlock.row) + Math.abs(currentCol - nearestBlock.col);
      const newDistance = Math.abs(targetRow - nearestBlock.row) + Math.abs(targetCol - nearestBlock.col);
      
      if (newDistance < currentDistance) {
        targetMoves.push(direction);
      }
    }

    return targetMoves;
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
    if (!direction) return;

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

    // Set the target (this triggers the existing movement system)
    player.targetRow = targetRow;
    player.targetCol = targetCol;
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