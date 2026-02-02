/**
 * Network client for WebSocket communication with server
 */
import { profiler, profileNetworking } from './profiler.js';

export class NetworkClient {
  constructor() {
    this.ws = null;
    this.playerId = null;
    this.connected = false;
    this.messageHandlers = new Map();
    
    // Reconnection handling
    this.reconnection = {
      enabled: true,
      attempts: 0,
      maxAttempts: 5,
      backoffMs: 1000, // Start with 1 second
      maxBackoffMs: 10000, // Max 10 seconds
      sessionId: null,
      lastNickname: null,
      isReconnecting: false,
      reconnectTimer: null
    };
  }

  /**
   * Connect to server with reconnection support
   */
  connect(isReconnection = false) {
    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}`;

      console.log(`[Network] ${isReconnection ? 'Reconnecting' : 'Connecting'} to ${url}`);

      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.connected = true;
        this.reconnection.attempts = 0; // Reset on successful connection
        console.log(`[Network] ${isReconnection ? 'Reconnected' : 'Connected'} to server`);
        
        // Try to reconnect to previous session if this is a reconnection
        if (isReconnection && this.reconnection.sessionId && this.reconnection.lastNickname) {
          this.attemptReconnection();
        }
        
        resolve();
      };

      this.ws.onmessage = (event) => {
        profileNetworking('message-receive', () => {
          try {
            const message = JSON.parse(event.data);
            this.handleMessage(message);
          } catch (err) {
            console.error('[Network] Failed to parse message:', err);
          }
        });
      };

      this.ws.onerror = (error) => {
        console.error('[Network] WebSocket error:', error);
        this.connected = false;
        reject(error);
      };

      this.ws.onclose = (event) => {
        console.log(`[Network] Disconnected from server (code: ${event.code})`);
        this.connected = false;
        
        // Attempt reconnection if enabled and not manually closed
        if (this.reconnection.enabled && !this.reconnection.isReconnecting && event.code !== 1000) {
          this.startReconnection();
        }
      };
    });
  }

  /**
   * Send message to server
   */
  send(type, payload) {
    if (!this.connected || !this.ws) {
      console.warn('[Network] Not connected, cannot send message');
      return;
    }

    profileNetworking('message-send', () => {
      const message = JSON.stringify({ type, payload });
      this.ws.send(message);
    });
  }

  /**
   * Handle incoming message
   */
  handleMessage(message) {
    profiler.startTiming('message-handle');
    
    const { type, payload } = message;
    // Only log important messages, not gameState spam
    if (type !== 'gameState') {
      console.log(`[Network] Received: ${type}`, payload);
    }

    if (type === 'joinSuccess') {
      this.playerId = payload.playerId;
      this.storeSessionInfo(payload.playerId, payload.sessionId, payload.player?.nickname);
      console.log(`[Network] Joined as Player ${this.playerId}`);
    } else if (type === 'reconnectSuccess') {
      this.playerId = payload.playerId;
      this.storeSessionInfo(payload.playerId, payload.sessionId, payload.player?.nickname);
      console.log(`[Network] Reconnected as Player ${this.playerId}`);
    } else if (type === 'reconnectFailed') {
      console.warn('[Network] Reconnection failed:', payload.reason);
      // Clear stored session and treat as new connection
      this.disableReconnection();
    }

    // Call registered handler for this message type
    const handler = this.messageHandlers.get(type);
    if (handler) {
      handler(payload);
    }
    
    profiler.endTiming('message-handle');
  }

  /**
   * Register handler for message type
   */
  on(type, callback) {
    this.messageHandlers.set(type, callback);
  }

  /**
   * Start automatic reconnection process
   */
  startReconnection() {
    if (this.reconnection.isReconnecting) return;
    
    this.reconnection.isReconnecting = true;
    this.reconnection.attempts++;
    
    if (this.reconnection.attempts > this.reconnection.maxAttempts) {
      console.error('[Network] Max reconnection attempts reached');
      this.reconnection.isReconnecting = false;
      
      // Notify handlers about connection failure
      const handler = this.messageHandlers.get('connectionLost');
      if (handler) {
        handler({ reason: 'Max reconnection attempts reached' });
      }
      return;
    }
    
    const backoff = Math.min(
      this.reconnection.backoffMs * Math.pow(2, this.reconnection.attempts - 1),
      this.reconnection.maxBackoffMs
    );
    
    console.log(`[Network] Reconnecting in ${backoff}ms (attempt ${this.reconnection.attempts}/${this.reconnection.maxAttempts})`);
    
    // Notify handlers about reconnection attempt
    const handler = this.messageHandlers.get('reconnecting');
    if (handler) {
      handler({ 
        attempt: this.reconnection.attempts, 
        maxAttempts: this.reconnection.maxAttempts,
        delay: backoff 
      });
    }
    
    this.reconnection.reconnectTimer = setTimeout(async () => {
      try {
        await this.connect(true);
        this.reconnection.isReconnecting = false;
        
        // Notify successful reconnection
        const successHandler = this.messageHandlers.get('reconnected');
        if (successHandler) {
          successHandler();
        }
      } catch (err) {
        console.error('[Network] Reconnection failed:', err);
        this.startReconnection(); // Try again
      }
    }, backoff);
  }
  
  /**
   * Attempt to rejoin previous game session
   */
  attemptReconnection() {
    if (!this.connected) return;
    
    console.log('[Network] Attempting to reconnect to previous session');
    
    this.send('reconnect', {
      sessionId: this.reconnection.sessionId,
      nickname: this.reconnection.lastNickname,
      lastPlayerId: this.playerId
    });
  }
  
  /**
   * Store session info for reconnection
   */
  storeSessionInfo(playerId, sessionId, nickname) {
    this.playerId = playerId;
    this.reconnection.sessionId = sessionId;
    this.reconnection.lastNickname = nickname;
    
    // Store in localStorage for page refresh recovery
    try {
      localStorage.setItem('bomberman_session', JSON.stringify({
        playerId,
        sessionId,
        nickname,
        timestamp: Date.now()
      }));
    } catch (err) {
      console.warn('[Network] Could not store session in localStorage:', err);
    }
  }
  
  /**
   * Try to restore session from localStorage
   */
  tryRestoreSession() {
    try {
      const stored = localStorage.getItem('bomberman_session');
      if (stored) {
        const session = JSON.parse(stored);
        const age = Date.now() - session.timestamp;
        
        // Only restore if less than 5 minutes old
        if (age < 5 * 60 * 1000) {
          this.playerId = session.playerId;
          this.reconnection.sessionId = session.sessionId;
          this.reconnection.lastNickname = session.nickname;
          return true;
        } else {
          localStorage.removeItem('bomberman_session');
        }
      }
    } catch (err) {
      console.warn('[Network] Could not restore session from localStorage:', err);
      localStorage.removeItem('bomberman_session');
    }
    return false;
  }
  
  /**
   * Disable reconnection (for intentional disconnects)
   */
  disableReconnection() {
    this.reconnection.enabled = false;
    
    if (this.reconnection.reconnectTimer) {
      clearTimeout(this.reconnection.reconnectTimer);
      this.reconnection.reconnectTimer = null;
    }
    
    // Clear stored session
    try {
      localStorage.removeItem('bomberman_session');
    } catch (err) {
      // Ignore
    }
  }
  off(type) {
    this.messageHandlers.delete(type);
  }

  /**
   * Disconnect from server
   */
  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.connected = false;
    }
    
    // Clear stored session on intentional disconnect
    this.disableReconnection();
  }
}

// Singleton instance
export const networkClient = new NetworkClient();
