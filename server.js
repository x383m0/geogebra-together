// GeoGebra Together — relay server.
// Serves the web page and relays construction changes between everyone in the same room.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
// The page can be in public/index.html or right next to server.js.
const INDEX = fs.existsSync(path.join(__dirname, 'public', 'index.html'))
  ? path.join(__dirname, 'public', 'index.html')
  : path.join(__dirname, 'index.html');
const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // forget empty rooms after 24h
const MAX_ROOMS = 200;                    // keeps memory use bounded on a free host
const MAX_PEOPLE_PER_ROOM = 20;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/' || url.pathname === '/index.html') {
    fs.readFile(INDEX, (err, data) => {
      if (err) { res.writeHead(500); return res.end('Could not load page'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  } else if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
  } else {
    res.writeHead(404); res.end('Not found');
  }
});

// room name -> { clients: Set<ws>, construction: string|null, touched: number }
const rooms = new Map();

function getRoom(name) {
  let r = rooms.get(name);
  if (!r) { r = { clients: new Set(), construction: null, touched: Date.now() }; rooms.set(name, r); }
  return r;
}

function sendTo(ws, msg) {
  if (ws.readyState === 1) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
}

function relay(room, from, msg) {
  const data = JSON.stringify(msg);
  for (const c of room.clients) if (c !== from) sendTo(c, data);
}

function broadcastPeers(room) {
  const data = JSON.stringify({ type: 'peers', count: room.clients.size });
  for (const c of room.clients) sendTo(c, data);
}

const wss = new WebSocketServer({ server, maxPayload: 8 * 1024 * 1024 });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const roomName = (url.searchParams.get('room') || '').replace(/[^\w-]/g, '').slice(0, 64);
  if (!roomName) { ws.close(1008, 'room required'); return; }

  if (!rooms.has(roomName) && rooms.size >= MAX_ROOMS) { ws.close(1013, 'server full'); return; }
  const room = getRoom(roomName);
  if (room.clients.size >= MAX_PEOPLE_PER_ROOM) { ws.close(1013, 'room full'); return; }
  room.clients.add(ws);
  room.touched = Date.now();
  ws.isAlive = true;

  sendTo(ws, { type: 'welcome', hasState: !!room.construction });
  if (room.construction) sendTo(ws, { type: 'sync', construction: room.construction });
  broadcastPeers(room);

  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data) => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    room.touched = Date.now();
    if (m.type === 'sync' && typeof m.construction === 'string') {
      // Full construction after a finished action: becomes the room's latest state.
      room.construction = m.construction;
      relay(room, ws, { type: 'sync', construction: m.construction });
    } else if (m.type === 'live' && typeof m.xml === 'string') {
      // Lightweight object updates while someone is dragging.
      relay(room, ws, { type: 'live', xml: m.xml });
    }
  });

  ws.on('close', () => {
    room.clients.delete(ws);
    room.touched = Date.now();
    broadcastPeers(room);
  });
});

// Drop dead connections and stale empty rooms.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [name, r] of rooms) {
    if (r.clients.size === 0 && now - r.touched > ROOM_TTL_MS) rooms.delete(name);
  }
}, 30000);

server.listen(PORT, () => console.log(`GeoGebra Together running on http://localhost:${PORT}`));
