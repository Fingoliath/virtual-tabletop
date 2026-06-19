import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import multer from 'multer';
import fs from 'fs';
import db from './db';

// Setup environment variables
dotenv.config();

const app = express();
const server = http.createServer(app);

let uploadDir = path.join(__dirname, '../../uploads');
try {
  const electron = require('electron');
  if (electron && electron.app) {
    uploadDir = path.join(electron.app.getPath('userData'), 'uploads');
  }
} catch (e) {}

// Setup Multer for map uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// Configure CORS for local LAN hosting
const io = new Server(server, {
  cors: {
    origin: '*', // For local LAN, we allow all origins. You can restrict this later.
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadDir)); // Serve uploaded maps/PDFs

// Serve static frontend files
const clientDistPath = path.join(__dirname, '../../client/dist');
app.use(express.static(clientDistPath));

// Global App State
let globalActiveMapId: number | null = null;
let globalFogEnabled: boolean = false;

app.get('/api/state', (req, res) => {
  res.json({ activeMapId: globalActiveMapId, fogEnabled: globalFogEnabled });
});

app.post('/api/state/map', (req, res) => {
  const { mapId } = req.body;
  globalActiveMapId = mapId;
  io.emit('map:active', mapId);
  res.json({ success: true });
});

app.post('/api/state/fog', (req, res) => {
  const { enabled } = req.body;
  globalFogEnabled = enabled;
  io.emit('map:fog', enabled);
  res.json({ success: true });
});

// Basic health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'VTT Server is running.' });
});

// MAP API ROUTES
app.get('/api/maps', (req, res) => {
  try {
    const maps = db.prepare('SELECT * FROM maps').all();
    if (globalActiveMapId === null && maps.length > 0) {
      globalActiveMapId = (maps[0] as any).id;
    }
    res.json(maps);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch maps' });
  }
});

app.post('/api/maps', upload.single('mapImage'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const { originalname, filename } = req.file;
    const stmt = db.prepare('INSERT INTO maps (name, filename) VALUES (?, ?)');
    const info = stmt.run(originalname, filename);
    res.json({ id: info.lastInsertRowid, name: originalname, filename: filename, gridSize: 50 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to upload map' });
  }
});

app.delete('/api/maps/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM tokens WHERE mapId = ?').run(id);
  db.prepare('DELETE FROM maps WHERE id = ?').run(id);
  res.json({ success: true });
});

app.patch('/api/maps/:id', (req, res) => {
  const { gridSize, offsetX, offsetY } = req.body;
  const updates: string[] = [];
  const values: any[] = [];
  if (gridSize !== undefined) { updates.push('gridSize = ?'); values.push(gridSize); }
  if (offsetX !== undefined) { updates.push('offsetX = ?'); values.push(offsetX); }
  if (offsetY !== undefined) { updates.push('offsetY = ?'); values.push(offsetY); }
  
  if (updates.length > 0) {
    db.prepare(`UPDATE maps SET ${updates.join(', ')} WHERE id = ?`).run(...values, req.params.id);
    io.emit('map:update', { id: Number(req.params.id), gridSize, offsetX, offsetY });
  }
  res.json({ success: true });
});

// TOKEN ASSETS (Library)
app.get('/api/token-assets', (req, res) => {
  const assets = db.prepare('SELECT * FROM token_assets').all();
  res.json(assets);
});

app.post('/api/token-assets', upload.single('tokenImage'), (req, res) => {
  if (!req.file) return res.status(400).send('No file uploaded.');
  const { originalname, filename } = req.file;
  const stmt = db.prepare('INSERT INTO token_assets (name, filename) VALUES (?, ?)');
  const info = stmt.run(originalname, filename);
  res.json({ id: info.lastInsertRowid, name: originalname, filename });
});

app.delete('/api/token-assets/:id', (req, res) => {
  db.prepare('DELETE FROM token_assets WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// MAP TOKENS (Instances)
app.get('/api/tokens', (req, res) => {
  const tokens = db.prepare('SELECT * FROM tokens').all();
  res.json(tokens);
});

app.post('/api/tokens', (req, res) => {
  const { name, filename, mapId, x, y, hp, maxHp, ac, characterId, scale, rotation } = req.body;
  const stmt = db.prepare('INSERT INTO tokens (name, filename, mapId, x, y, hp, maxHp, ac, characterId, scale, rotation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const info = stmt.run(name, filename, mapId || null, x || 100, y || 100, hp || 10, maxHp || 10, ac || 10, characterId || null, scale || 1.0, rotation || 0);
  
  const token = { id: info.lastInsertRowid, name, filename, mapId, x: x || 100, y: y || 100, scale: scale || 1.0, rotation: rotation || 0, hp: hp || 10, maxHp: maxHp || 10, ac: ac || 10, characterId: characterId || null };
  io.emit('token:add', token);
  res.json(token);
});

app.patch('/api/tokens/:id/hp', (req, res) => {
  const { hp } = req.body;
  db.prepare('UPDATE tokens SET hp = ? WHERE id = ?').run(hp, req.params.id);
  io.emit('token:update', { id: Number(req.params.id), hp });
  res.json({ success: true });
});

app.patch('/api/tokens/:id/scale', (req, res) => {
  const { scale } = req.body;
  db.prepare('UPDATE tokens SET scale = ? WHERE id = ?').run(scale, req.params.id);
  io.emit('token:update', { id: Number(req.params.id), scale });
  res.json({ success: true });
});

app.patch('/api/tokens/:id/rotation', (req, res) => {
  const { rotation } = req.body;
  db.prepare('UPDATE tokens SET rotation = ? WHERE id = ?').run(rotation, req.params.id);
  io.emit('token:update', { id: Number(req.params.id), rotation });
  res.json({ success: true });
});

app.patch('/api/tokens/:id/maxHp', (req, res) => {
  const { maxHp } = req.body;
  db.prepare('UPDATE tokens SET maxHp = ? WHERE id = ?').run(maxHp, req.params.id);
  io.emit('token:update', { id: Number(req.params.id), maxHp });
  res.json({ success: true });
});

app.patch('/api/tokens/:id/ac', (req, res) => {
  const { ac } = req.body;
  db.prepare('UPDATE tokens SET ac = ? WHERE id = ?').run(ac, req.params.id);
  io.emit('token:update', { id: Number(req.params.id), ac });
  res.json({ success: true });
});

app.delete('/api/tokens/:id', (req, res) => {
  db.prepare('DELETE FROM tokens WHERE id = ?').run(req.params.id);
  io.emit('token:remove', { id: req.params.id });
  res.json({ success: true });
});

// CHARACTERS
app.get('/api/characters', (req, res) => {
  const characters = db.prepare('SELECT * FROM characters').all();
  // Parse JSON data for convenience
  res.json(characters.map((c: any) => ({ ...c, data: JSON.parse(c.data) })));
});

app.post('/api/characters', (req, res) => {
  const { name, system, ownerName, assetId } = req.body;
  const initialData = {
    level: 1, class: '', species: '', background: '', alignment: '', xp: 0,
    attributes: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    savingThrows: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    skills: {
      acrobatics: { prof: false, exp: false }, animalHandling: { prof: false, exp: false }, arcana: { prof: false, exp: false },
      athletics: { prof: false, exp: false }, deception: { prof: false, exp: false }, history: { prof: false, exp: false },
      insight: { prof: false, exp: false }, intimidation: { prof: false, exp: false }, investigation: { prof: false, exp: false },
      medicine: { prof: false, exp: false }, nature: { prof: false, exp: false }, perception: { prof: false, exp: false },
      performance: { prof: false, exp: false }, persuasion: { prof: false, exp: false }, religion: { prof: false, exp: false },
      sleightOfHand: { prof: false, exp: false }, stealth: { prof: false, exp: false }, survival: { prof: false, exp: false }
    },
    ac: 10, speed: 30, initiativeBonus: 0,
    hp: { value: 10, max: 10, temp: 0 },
    hitDice: { total: "1d10", spent: 0 },
    deathSaves: { successes: 0, failures: 0 },
    exhaustion: 0, inspiration: false,
    inventory: [],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    attacks: [],
    spells: [],
    spellcasting: { ability: 'int', saveDC: 10, attackBonus: 2, slots: { "1": { max: 0, spent: 0 }, "2": { max: 0, spent: 0 }, "3": { max: 0, spent: 0 }, "4": { max: 0, spent: 0 }, "5": { max: 0, spent: 0 }, "6": { max: 0, spent: 0 }, "7": { max: 0, spent: 0 }, "8": { max: 0, spent: 0 }, "9": { max: 0, spent: 0 } } },
    features: [],
    proficienciesAndLanguages: '', notes: ''
  };
  
  const stmt = db.prepare('INSERT INTO characters (name, system, data, ownerName, assetId) VALUES (?, ?, ?, ?, ?)');
  const info = stmt.run(name, system || 'dnd2024', JSON.stringify(initialData), ownerName || null, assetId || null);
  
  const newChar = { id: info.lastInsertRowid, name, system: system || 'dnd2024', data: initialData, ownerName: ownerName || null, assetId: assetId || null };
  io.emit('character:add', newChar);
  res.json(newChar);
});

app.put('/api/characters/:id', (req, res) => {
  const { name, ownerName, assetId, data } = req.body;
  const existing = db.prepare('SELECT * FROM characters WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'Not found' });
  
  const updatedName = name !== undefined ? name : existing.name;
  const updatedOwner = ownerName !== undefined ? ownerName : existing.ownerName;
  const updatedAsset = assetId !== undefined ? assetId : existing.assetId;
  const updatedData = data !== undefined ? JSON.stringify(data) : existing.data;

  db.prepare('UPDATE characters SET name = ?, ownerName = ?, assetId = ?, data = ? WHERE id = ?')
    .run(updatedName, updatedOwner || null, updatedAsset || null, updatedData, req.params.id);
    
  io.emit('character:update', { id: Number(req.params.id), name: updatedName, ownerName: updatedOwner, assetId: updatedAsset, data: data !== undefined ? data : JSON.parse(existing.data) });
  res.json({ success: true });
});

app.delete('/api/characters/:id', (req, res) => {
  db.prepare('DELETE FROM characters WHERE id = ?').run(req.params.id);
  io.emit('character:remove', { id: Number(req.params.id) });
  res.json({ success: true });
});

// CHAT LOGS
app.get('/api/chat', (req, res) => {
  const messages = db.prepare('SELECT * FROM chat_logs ORDER BY id ASC').all();
  res.json(messages);
});

app.post('/api/chat', (req, res) => {
  const { senderName, content, timestamp } = req.body;
  const stmt = db.prepare('INSERT INTO chat_logs (senderName, content, timestamp) VALUES (?, ?, ?)');
  const info = stmt.run(senderName, content, timestamp);
  
  const msg = { id: info.lastInsertRowid, senderName, content, timestamp };
  io.emit('chat:message', msg);
  res.json(msg);
});

// Socket.IO logic
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // When a token is moved by someone, broadcast to everyone else
  socket.on('token:move', (data) => {
    // data: { tokenId, x, y }
    // Ideally we would also save this to SQLite here to persist it
    try {
      const stmt = db.prepare('UPDATE tokens SET x = ?, y = ? WHERE id = ?');
      stmt.run(data.x, data.y, data.tokenId);
    } catch(e) {
      console.error('Failed to update token position', e);
    }
    socket.broadcast.emit('token:moved', data);
  });

  // We will build event handlers here
  socket.on('chat:message', (data) => {
    try {
      const stmt = db.prepare('INSERT INTO chat_logs (senderName, content, timestamp) VALUES (?, ?, ?)');
      const info = stmt.run(data.senderName, data.content, data.timestamp);
      socket.broadcast.emit('chat:message', { id: info.lastInsertRowid, ...data });
    } catch(e) {
      console.error('Failed to insert chat log', e);
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = parseInt(process.env.PORT as string, 10) || 3000;
server.listen(PORT, '0.0.0.0', () => { // Binding to 0.0.0.0 to allow LAN access
  console.log(`VTT Server listening on http://0.0.0.0:${PORT}`);
});
