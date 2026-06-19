import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

let dataDir = path.join(__dirname, '../../data');
try {
  const electron = require('electron');
  if (electron && electron.app) {
    dataDir = path.join(electron.app.getPath('userData'), 'data');
  }
} catch (e) {}
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'vtt.db');
const db = new Database(dbPath);

// Initialize tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS maps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    filename TEXT NOT NULL,
    gridSize INTEGER DEFAULT 50,
    offsetX INTEGER DEFAULT 0,
    offsetY INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    filename TEXT NOT NULL,
    mapId INTEGER,
    x INTEGER DEFAULT 0,
    y INTEGER DEFAULT 0,
    scale REAL DEFAULT 1.0,
    hp INTEGER DEFAULT 10,
    maxHp INTEGER DEFAULT 10,
    characterId INTEGER,
    FOREIGN KEY(mapId) REFERENCES maps(id),
    FOREIGN KEY(characterId) REFERENCES characters(id)
  );

  CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    system TEXT NOT NULL, -- 'dnd2024'
    data TEXT NOT NULL, -- JSON blob of character stats
    ownerName TEXT,
    assetId INTEGER,
    FOREIGN KEY(assetId) REFERENCES token_assets(id)
  );

  CREATE TABLE IF NOT EXISTS token_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    filename TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    senderName TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp TEXT NOT NULL
  );
`);

// Alter tables for Phase 4 & Phase 5
try { db.exec("ALTER TABLE tokens ADD COLUMN hp INTEGER DEFAULT 10"); } catch (e) {}
try { db.exec("ALTER TABLE tokens ADD COLUMN maxHp INTEGER DEFAULT 10"); } catch (e) {}
try { db.exec("ALTER TABLE tokens ADD COLUMN characterId INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE tokens ADD COLUMN scale REAL DEFAULT 1.0"); } catch (e) {}
try { db.exec("ALTER TABLE tokens ADD COLUMN rotation INTEGER DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE tokens ADD COLUMN ac INTEGER DEFAULT 10"); } catch (e) {}
try { db.exec("ALTER TABLE characters ADD COLUMN ownerName TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE characters ADD COLUMN assetId INTEGER"); } catch (e) {}

export default db;
