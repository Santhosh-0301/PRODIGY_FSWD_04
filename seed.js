const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'chat.db');

// Delete existing DB
if (fs.existsSync(DB_PATH)) {
  fs.unlinkSync(DB_PATH);
  console.log('Deleted existing chat.db');
}

const dbMod = require('./server/db.js');

async function seed() {
  await dbMod.init();
  
  const users = [
    { username: 'alice', email: 'alice@test.com', pw: 'password123', color: '#6c63f5' },
    { username: 'bob', email: 'bob@test.com', pw: 'password123', color: '#ec4899' },
    { username: 'charlie', email: 'charlie@test.com', pw: 'password123', color: '#10b981' },
    { username: 'diana', email: 'diana@test.com', pw: 'password123', color: '#f59e0b' },
    { username: 'ethan', email: 'ethan@test.com', pw: 'password123', color: '#3b82f6' },
    { username: 'fiona', email: 'fiona@test.com', pw: 'password123', color: '#8b5cf6' },
    { username: 'george', email: 'george@test.com', pw: 'password123', color: '#ef4444' },
    { username: 'hannah', email: 'hannah@test.com', pw: 'password123', color: '#06b6d4' }
  ];

  const userIds = {};

  console.log('Creating users...');
  for (const u of users) {
    const id = uuidv4();
    userIds[u.username] = id;
    const hash = await bcrypt.hash(u.pw, 10);
    dbMod.run('INSERT INTO users (id, username, email, password_hash, avatar_color) VALUES (?,?,?,?,?)', [id, u.username, u.email, hash, u.color]);
  }

  console.log('Creating messages...');
  const aliceId = userIds['alice'];

  const dmConvos = [
    { with: 'bob', msgs: [
      { from: 'bob', text: 'Hey Alice! Did you see the new design?' },
      { from: 'alice', text: 'Yes, it looks amazing! The bubbles are fixed now.' },
      { from: 'bob', text: 'Awesome. I love the dark theme.' }
    ]},
    { with: 'charlie', msgs: [
      { from: 'charlie', text: 'Are we still meeting at 3 PM?' },
      { from: 'alice', text: 'Let us make it 3:30. I have a call.' },
      { from: 'charlie', text: 'No problem, see you then.' }
    ]},
    { with: 'diana', msgs: [
      { from: 'alice', text: 'Diana, can you send me the latest assets?' },
      { from: 'diana', text: 'Uploading them now!' },
      { from: 'diana', text: 'Check your email in 5 mins.' }
    ]},
    { with: 'ethan', msgs: [
      { from: 'ethan', text: 'Bro the new app is so fast.' },
      { from: 'alice', text: 'I know right? Node.js and sql.js carrying us.' }
    ]},
    { with: 'fiona', msgs: [
      { from: 'fiona', text: 'Happy Friday! 🎉' },
      { from: 'alice', text: 'Finally! Any plans for the weekend?' },
      { from: 'fiona', text: 'Just chilling and playing some games.' }
    ]}
  ];

  for (const convo of dmConvos) {
    const otherId = userIds[convo.with];
    let time = Math.floor(Date.now()/1000) - 3600; // 1 hour ago
    for (const msg of convo.msgs) {
      const senderId = userIds[msg.from];
      const receiverId = senderId === aliceId ? otherId : aliceId;
      dbMod.run('INSERT INTO private_messages (id, sender_id, receiver_id, content, created_at) VALUES (?,?,?,?,?)',
        [uuidv4(), senderId, receiverId, msg.text, time]);
      time += 60; // 1 minute apart
    }
  }

  // General Room
  const generalRoom = dbMod.get('SELECT id FROM rooms WHERE name = ?', ['general']);
  if (generalRoom) {
    const rId = generalRoom.id;
    let time = Math.floor(Date.now()/1000) - 7200; // 2 hours ago
    const rMsgs = [
      { from: 'george', text: 'Hello everyone! Glad to be here.' },
      { from: 'hannah', text: 'Welcome George!' },
      { from: 'alice', text: 'Hi George, feel free to ask if you need anything.' },
      { from: 'bob', text: 'Has anyone tested the new emoji picker? 🔥' }
    ];
    for (const msg of rMsgs) {
      dbMod.run('INSERT INTO messages (id, room_id, sender_id, content, created_at) VALUES (?,?,?,?,?)',
        [uuidv4(), rId, userIds[msg.from], msg.text, time]);
      time += 120;
    }
  }

  console.log('✅ Seed complete. You can now login as alice@test.com / password123');
  process.exit(0);
}

seed();
