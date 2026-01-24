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
  }

  /**
   * Connect to server
   */
  connect() {
    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}`;

      console.log(`[Network] Connecting to ${url}`);

      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.connected = true;
        console.log('[Network] Connected to server');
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

      this.ws.onclose = () => {
        console.log('[Network] Disconnected from server');
        this.connected = false;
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
      console.log(`[Network] Joined as Player ${this.playerId}`);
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
   * Remove handler for message type
   */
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
  }
}

// Singleton instance
export const networkClient = new NetworkClient();
