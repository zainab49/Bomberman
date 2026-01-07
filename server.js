import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const server = http.createServer((req, res) => {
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
  }
  
  console.log(`Serving: ${req.url} -> ${filePath}`);
  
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

const wss = new WebSocketServer({ server });
const clients = new Map();
const room = {
  players: new Map(),
  waitingDeadline: null,
  waitingTimeout: null,
  countdownInterval: null,
  countdownRemaining: 0
};
let nextPlayerId = 1;

function broadcast(payload) {
  const message = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) {
      client.send(message);
    }
  }
}

function broadcastPlayerCount() {
  broadcast({ type: 'playerCount', count: room.players.size });
}

function clearWaitingWindow() {
  if (room.waitingTimeout) {
    clearTimeout(room.waitingTimeout);
    room.waitingTimeout = null;
  }
  room.waitingDeadline = null;
}

function stopCountdown() {
  if (room.countdownInterval) {
    clearInterval(room.countdownInterval);
    room.countdownInterval = null;
  }
  room.countdownRemaining = 0;
}

function startCountdown() {
  if (room.countdownInterval) {
    return;
  }
  clearWaitingWindow();
  room.countdownRemaining = 10;
  broadcast({ type: 'lobby_timer', phase: 'countdown', seconds: room.countdownRemaining });
  room.countdownInterval = setInterval(() => {
    room.countdownRemaining -= 1;
    broadcast({ type: 'lobby_timer', phase: 'countdown', seconds: room.countdownRemaining });
    if (room.countdownRemaining <= 0) {
      stopCountdown();
      broadcast({ type: 'countdown_complete' });
    }
  }, 1000);
}

function startWaitingWindow() {
  if (room.waitingDeadline || room.countdownInterval) {
    return;
  }
  room.waitingDeadline = Date.now() + 20000;
  broadcast({ type: 'lobby_timer', phase: 'waiting', seconds: 20 });
  room.waitingTimeout = setTimeout(() => {
    room.waitingTimeout = null;
    room.waitingDeadline = null;
    if (room.players.size >= 2) {
      startCountdown();
    }
  }, 20000);
}

function handleLobbyTimers() {
  if (room.countdownInterval) {
    return;
  }

  const count = room.players.size;
  const now = Date.now();

  if (count === 0) {
    clearWaitingWindow();
    stopCountdown();
    return;
  }

  if (!room.waitingDeadline && count === 1) {
    startWaitingWindow();
    return;
  }

  if (count >= 4) {
    startCountdown();
    return;
  }

  if (room.waitingDeadline && now >= room.waitingDeadline) {
    clearWaitingWindow();
    if (count >= 2) {
      startCountdown();
    }
  }
}

wss.on('connection', (ws) => {
  const playerId = nextPlayerId++;
  clients.set(ws, { id: playerId, nickname: `Player ${playerId}`, joined: false });

  ws.send(JSON.stringify({ type: 'welcome', id: playerId }));
  broadcast({ type: 'broadcast-test', message: 'Broadcast test ok.' });
  broadcast({ type: 'chat', id: 0, nickname: 'Server', text: 'hello world' });

  ws.on('message', (data) => {
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }

    if (message.type === 'join' && typeof message.nickname === 'string') {
      const client = clients.get(ws);
      if (client) {
        client.nickname = message.nickname.trim() || client.nickname;
        if (!client.joined) {
          client.joined = true;
          room.players.set(ws, client);
        }
        broadcast({ type: 'player_joined', id: client.id, nickname: client.nickname });
        broadcastPlayerCount();
        handleLobbyTimers();
      }
      return;
    }

    if (message.type === 'chat' && typeof message.text === 'string') {
      const client = clients.get(ws);
      if (!client) {
        return;
      }
      broadcast({
        type: 'chat',
        id: client.id,
        nickname: client.nickname,
        text: message.text
      });
    }
  });

  ws.on('close', () => {
    const client = clients.get(ws);
    if (client) {
      clients.delete(ws);
      if (client.joined) {
        room.players.delete(ws);
        broadcast({ type: 'player_left', id: client.id, nickname: client.nickname });
        broadcastPlayerCount();
        handleLobbyTimers();
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});
