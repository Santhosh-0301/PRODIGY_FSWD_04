const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const DB_PATH = path.join(__dirname, '..', 'chat.db');

// Load sql.js
const initSqlJs = require('sql.js');

let db;
let sqlJs;

// Persist database to disk
function saveDb() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// Run a statement (no return)
function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

// Get one row
function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return null;
}

// Get all rows
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

// Initialize
async function init() {
  sqlJs = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new sqlJs.Database(fileBuffer);
  } else {
    db = new sqlJs.Database();
  }

  // Schema
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_color TEXT NOT NULL DEFAULT '#6366f1',
      bio TEXT DEFAULT '',
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );
    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      type TEXT NOT NULL DEFAULT 'public',
      created_by TEXT NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );
    CREATE TABLE IF NOT EXISTS room_members (
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER DEFAULT (strftime('%s', 'now')),
      PRIMARY KEY (room_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      content TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      file_url TEXT,
      file_name TEXT,
      file_size INTEGER,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );
    CREATE TABLE IF NOT EXISTS private_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      content TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      file_url TEXT,
      file_name TEXT,
      file_size INTEGER,
      is_read INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s', 'now'))
    );
  `);
  saveDb();

  // Seed default rooms
  const count = get('SELECT COUNT(*) as c FROM rooms');
  if (!count || count.c === 0) {
    const sysId = 'system-user';
    run('INSERT OR IGNORE INTO users (id, username, email, password_hash, avatar_color) VALUES (?,?,?,?,?)',
      [sysId, 'system', 'system@chat.app', 'N/A', '#6366f1']);

    const defaultRooms = [
      { name: 'general', desc: 'General discussion for everyone' },
      { name: 'random', desc: 'Off-topic conversations' },
      { name: 'tech-talk', desc: 'Programming and technology discussions' },
      { name: 'introductions', desc: 'Introduce yourself to the community' },
    ];
    defaultRooms.forEach(r => {
      run('INSERT INTO rooms (id, name, description, type, created_by) VALUES (?,?,?,?,?)',
        [uuidv4(), r.name, r.desc, 'public', sysId]);
    });
  }

  console.log('✅ Database ready');
}

module.exports = { init, run, get, all, saveDb };
