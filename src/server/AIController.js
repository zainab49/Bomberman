import { ROWS, COLS, TILE_WALL, TILE_BLOCK, TILE_EMPTY } from '../game/map.js';

/**
 * AI Controller for managing AI player behavior
 * Handles movement decisions, pathfinding, and basic game logic for AI players
 */
export class AIController {
  constructor(gameState) {
    this.gameState = gameState;
    this.decisionInterval = 0.5; // Make decisions every 0.5 seconds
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

    // Update cooldowns
    player.aiState.decisionCooldown -= dt;
    player.aiState.bombCooldown -= dt;

    // Make movement decisions
    if (player.aiState.decisionCooldown <= 0) {
      this.makeMovementDecision(player);
      player.aiState.decisionCooldown = this.decisionInterval;
      player.aiState.lastDecisionTime = Date.now();
    }
  }

  /**
   * Make a movement decision for an AI player
   */
  makeMovementDecision(player) {
    // If already moving, let it finish
    if (player.targetRow !== null || player.targetCol !== null) {
      return;
    }

    // Get possible valid moves
    const validMoves = this.getValidMoves(player);
    
    if (validMoves.length === 0) {
      // No valid moves, stay put
      player.aiState.currentDirection = null;
      return;
    }

    // For now, choose a random valid direction
    const chosenDirection = this.chooseRandomDirection(validMoves);
    player.aiState.currentDirection = chosenDirection;

    // Set the target position based on chosen direction
    this.setPlayerTarget(player, chosenDirection);

    // Debug logging disabled - uncomment if needed for debugging
    // console.log(`[AI] Player ${player.id} (${player.nickname}) decided to move ${chosenDirection}`);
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