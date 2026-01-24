import { setScene } from "./src/framework/state.js";
import { startLoop } from "./src/framework/render.js";
import { initInput } from "./src/framework/input.js";
import { networkClient } from "./src/framework/network.js";
import NicknameScene from "./src/scenes/nickname.js";
import GameMultiplayerScene from "./src/scenes/game-multiplayer.js";
import LobbyMultiplayerScene from "./src/scenes/lobby-multiplayer.js";

// Initialize core systems
initInput();

// Check for existing session and attempt reconnection
checkForSessionRestore();

// Start the main render loop
startLoop();

/**
 * Check if we can restore a previous session after page refresh
 */
async function checkForSessionRestore() {
  if (networkClient.tryRestoreSession()) {
    console.log('[App] Found previous session, attempting reconnection...');
    
    try {
      // Connect to server
      await networkClient.connect();
      
      // Set up temporary handlers for reconnection result
      const onReconnectSuccess = (payload) => {
        console.log('[App] Session restored successfully');
        networkClient.off('reconnectSuccess', onReconnectSuccess);
        networkClient.off('reconnectFailed', onReconnectFailed);
        
        // Navigate to appropriate scene based on game state
        if (payload.gameState) {
          setScene(GameMultiplayerScene);
        } else {
          setScene(LobbyMultiplayerScene);
        }
      };
      
      const onReconnectFailed = (payload) => {
        console.log('[App] Session restoration failed:', payload.reason);
        networkClient.off('reconnectSuccess', onReconnectSuccess);
        networkClient.off('reconnectFailed', onReconnectFailed);
        
        // Fall back to normal startup
        setScene(NicknameScene);
      };
      
      networkClient.on('reconnectSuccess', onReconnectSuccess);
      networkClient.on('reconnectFailed', onReconnectFailed);
      
      // Attempt reconnection automatically
      networkClient.attemptReconnection();
      
      // Timeout fallback - if no response in 5 seconds, go to nickname
      setTimeout(() => {
        if (!networkClient.connected || !networkClient.playerId) {
          networkClient.off('reconnectSuccess', onReconnectSuccess);
          networkClient.off('reconnectFailed', onReconnectFailed);
          setScene(NicknameScene);
        }
      }, 5000);
      
    } catch (err) {
      console.log('[App] Could not connect for session restore:', err);
      setScene(NicknameScene);
    }
  } else {
    // No session to restore, normal startup
    setScene(NicknameScene);
  }
}
