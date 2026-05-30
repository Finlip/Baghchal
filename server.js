const http = require('http');
const WebSocket = require('ws');

const server = http.createServer((req, res) => {
  // Health check endpoint – keeps Render happy
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('OK');
  } else {
    res.writeHead(404);
    res.end();
  }
});

const wss = new WebSocket.Server({ server });

const rooms = {};

function generateCode() {
  return Math.random().toString(36).substring(2, 8);
}

wss.on('connection', (ws) => {
  let roomCode = null;
  let role = null;

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch (e) { return; }

    if (msg.type === 'create') {
      roomCode = generateCode();
      rooms[roomCode] = { host: ws, guest: null };
      role = 'host';
      ws.send(JSON.stringify({ type: 'room_created', code: roomCode }));
    }
    else if (msg.type === 'join') {
      const code = msg.code;
      if (!rooms[code] || rooms[code].guest) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room not found or full' }));
        return;
      }
      rooms[code].guest = ws;
      roomCode = code;
      role = 'guest';
      rooms[code].host.send(JSON.stringify({ type: 'opponent_joined' }));
      ws.send(JSON.stringify({ type: 'opponent_joined' }));
    }
    else if (roomCode && rooms[roomCode]) {
      const pair = role === 'host' ? rooms[roomCode].guest : rooms[roomCode].host;
      if (pair && pair.readyState === WebSocket.OPEN) {
        pair.send(JSON.stringify(msg));
      }
    }
  });

  ws.on('close', () => {
    if (roomCode && rooms[roomCode]) {
      const room = rooms[roomCode];
      const other = role === 'host' ? room.guest : room.host;
      if (other && other.readyState === WebSocket.OPEN) {
        other.send(JSON.stringify({ type: 'opponent_disconnected' }));
        other.close();
      }
      delete rooms[roomCode];
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Relay running on port ${PORT}`));