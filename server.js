import http from 'http';
import { WebSocketServer } from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GameServer } from './src/server/GameServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Keep multiple game instances per mode so new players can start a fresh lobby
const multiplayerServers = {
  normal: [new GameServer('normal')],
  teams: [new GameServer('teams')],
};
let nextPlayerId = 1;

function getOrCreateJoinableServer(mode) {
  const serverList = multiplayerServers[mode];
  let targetServer = serverList.find((gameServer) => gameServer.canAcceptJoin());

  if (!targetServer) {
    targetServer = new GameServer(mode);
    serverList.push(targetServer);
    console.log(`[WebSocket] Created new ${mode} lobby instance`);
  }

  return targetServer;
}

const server = http.createServer((req, res) => {
  // Handle missing favicon quietly to avoid console noise
  if (req.url === '/favicon.ico') {
    res.writeHead(204, { 'Content-Type': 'image/x-icon' });
    res.end();
    return;
  }

  // Silently handle .well-known requests (Chrome DevTools, etc)
  if (req.url.startsWith('/.well-known/')) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  let filePath = '';

  // Determine file path based on request URL
  if (req.url === '/') {
    filePath = path.join(__dirname, 'public', 'index.html');
  } else if (req.url.startsWith('/src/')) {
    // Serve JS modules from src folder
    filePath = path.join(__dirname, req.url);
  } else if (req.url === '/../main.js' || req.url === '/main.js') {
    // Serve main.js from root folder
    filePath = path.join(__dirname, 'main.js');
  } else {
    // Serve static assets from public folder
    filePath = path.join(__dirname, 'public', req.url);
  }

  const extname = path.extname(filePath);
  let contentType = 'text/html';

  switch (extname) {
    case '.js':
      contentType = 'text/javascript';
      break;
    case '.css':
      contentType = 'text/css';
      break;
    case '.json':
      contentType = 'application/json';
      break;
    case '.png':
      contentType = 'image/png';
      break;
    case '.jpg':
      contentType = 'image/jpg';
      break;
    case '.ico':
      contentType = 'image/x-icon';
      break;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      console.error(`Error serving ${filePath}:`, err.message);
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end(`File not found: ${req.url}`);
      } else {
        res.writeHead(500);
        res.end('Server Error');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

const PORT = process.env.PORT || 3000;

// Upgrade HTTP to WebSocket
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  console.log('[WebSocket] New connection');

  const playerId = nextPlayerId++;
  let assignedServer = null;

  // Handle incoming messages from this client
  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);

      if (!assignedServer) {
        if (message.type === 'setGameMode') {
          return;
        }

        // After a server restart there are no sessions to restore — tell the
        // client immediately so it falls back to the nickname screen instead
        // of waiting for the 5-second timeout.
        if (message.type === 'reconnect') {
          ws.send(JSON.stringify({
            type: 'reconnectFailed',
            payload: { reason: 'Server restarted, no session available.' },
          }));
          return;
        }

        if (message.type !== 'join') {
          ws.send(JSON.stringify({
            type: 'error',
            payload: { message: 'Join a game mode before sending other actions.' },
          }));
          return;
        }

        const requestedMode = message.payload?.gameMode === 'teams' ? 'teams' : 'normal';
        assignedServer = getOrCreateJoinableServer(requestedMode);
        assignedServer.addClient(playerId, ws);
      }

      assignedServer.handleMessage(playerId, message);
    } catch (err) {
      console.error(`[WebSocket] Error processing message from Player ${playerId}:`, err);
    }
  });

  ws.on('close', () => {
    if (assignedServer) {
      assignedServer.handleDisconnection(playerId);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
  console.log(`WebSocket server ready at ws://localhost:${PORT}`);
  console.log('');
  // console.log('Simple rate limiting active - no complex anti-cheat');
});

// Make multiplayer server pools globally accessible for debugging
global.gameServers = multiplayerServers;
