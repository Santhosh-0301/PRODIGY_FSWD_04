const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { verifyToken } = require('../auth');

const onlineUsers = new Map();
const typingUsers = new Map();

function getOnlineList() {
  return Array.from(onlineUsers.values()).map(u => ({ id: u.id, username: u.username, avatar_color: u.avatar_color }));
}

module.exports = function registerChatHandlers(io) {

  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    const user = token ? verifyToken(token) : null;
    if (!user) return next(new Error('Authentication required'));
    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`[+] ${user.username} connected`);

    onlineUsers.set(user.id, { id: user.id, username: user.username, avatar_color: user.avatar_color, socketId: socket.id, rooms: new Set() });
    io.emit('presence_update', { userId: user.id, status: 'online', username: user.username, avatar_color: user.avatar_color });
    socket.emit('online_users', getOnlineList());

    socket.on('join_room', ({ roomId }) => {
      if (!roomId) return;
      const room = db.get('SELECT * FROM rooms WHERE id=?', [roomId]);
      if (!room) return;
      socket.join(roomId);
      onlineUsers.get(user.id)?.rooms.add(roomId);
      db.run('INSERT OR IGNORE INTO room_members (room_id, user_id) VALUES (?,?)', [roomId, user.id]);
      socket.to(roomId).emit('user_joined_room', { roomId, user: { id: user.id, username: user.username, avatar_color: user.avatar_color } });

      const messages = db.all(`
        SELECT m.id, m.room_id, m.sender_id, m.content, m.type, m.file_url, m.file_name, m.file_size, m.created_at,
               u.username as sender_name, u.avatar_color as sender_color
        FROM messages m JOIN users u ON u.id=m.sender_id
        WHERE m.room_id=? ORDER BY m.created_at DESC LIMIT 50
      `, [roomId]);
      socket.emit('room_history', { roomId, messages: messages.reverse() });

      const onlineInRoom = Array.from(io.sockets.adapter.rooms.get(roomId) || [])
        .map(sid => Array.from(onlineUsers.values()).find(u => u.socketId === sid))
        .filter(Boolean)
        .map(u => ({ id: u.id, username: u.username, avatar_color: u.avatar_color }));
      socket.emit('room_online_members', { roomId, members: onlineInRoom });
    });

    socket.on('leave_room', ({ roomId }) => {
      socket.leave(roomId);
      onlineUsers.get(user.id)?.rooms.delete(roomId);
      socket.to(roomId).emit('user_left_room', { roomId, userId: user.id });
    });

    socket.on('send_message', ({ roomId, content, type = 'text', fileUrl, fileName, fileSize }) => {
      if (!roomId || !content?.trim()) return;
      const room = db.get('SELECT id FROM rooms WHERE id=?', [roomId]);
      if (!room) return;

      const id = uuidv4();
      const now = Math.floor(Date.now() / 1000);
      db.run('INSERT INTO messages (id, room_id, sender_id, content, type, file_url, file_name, file_size, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        [id, roomId, user.id, content.trim(), type, fileUrl || null, fileName || null, fileSize || null, now]);

      const msg = { id, room_id: roomId, sender_id: user.id, sender_name: user.username, sender_color: user.avatar_color,
        content: content.trim(), type, file_url: fileUrl || null, file_name: fileName || null, file_size: fileSize || null, created_at: now };
      io.to(roomId).emit('new_message', msg);

      if (typingUsers.has(roomId)) {
        typingUsers.get(roomId).delete(user.username);
        io.to(roomId).emit('typing_update', { roomId, typingUsers: Array.from(typingUsers.get(roomId)) });
      }
    });

    socket.on('typing_start', ({ roomId }) => {
      if (!typingUsers.has(roomId)) typingUsers.set(roomId, new Set());
      typingUsers.get(roomId).add(user.username);
      socket.to(roomId).emit('typing_update', { roomId, typingUsers: Array.from(typingUsers.get(roomId)) });
    });

    socket.on('typing_stop', ({ roomId }) => {
      if (typingUsers.has(roomId)) {
        typingUsers.get(roomId).delete(user.username);
        socket.to(roomId).emit('typing_update', { roomId, typingUsers: Array.from(typingUsers.get(roomId)) });
      }
    });

    socket.on('send_private', ({ toUserId, content, type = 'text', fileUrl, fileName, fileSize }) => {
      if (!toUserId || !content?.trim()) return;
      const receiver = db.get('SELECT id, username FROM users WHERE id=?', [toUserId]);
      if (!receiver) return;

      const id = uuidv4();
      const now = Math.floor(Date.now() / 1000);
      db.run('INSERT INTO private_messages (id, sender_id, receiver_id, content, type, file_url, file_name, file_size, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        [id, user.id, toUserId, content.trim(), type, fileUrl || null, fileName || null, fileSize || null, now]);

      const msg = { id, sender_id: user.id, sender_name: user.username, sender_color: user.avatar_color,
        receiver_id: toUserId, content: content.trim(), type, file_url: fileUrl || null,
        file_name: fileName || null, file_size: fileSize || null, created_at: now, is_dm: true };

      socket.emit('new_private_message', msg);
      const receiverOnline = onlineUsers.get(toUserId);
      if (receiverOnline) {
        io.to(receiverOnline.socketId).emit('new_private_message', msg);
        io.to(receiverOnline.socketId).emit('dm_notification', { from: { id: user.id, username: user.username, avatar_color: user.avatar_color }, preview: content.trim().slice(0, 60) });
      }
    });

    socket.on('load_dm_history', ({ withUserId }) => {
      const messages = db.all(`
        SELECT pm.id, pm.sender_id, pm.receiver_id, pm.content, pm.type, pm.file_url, pm.file_name, pm.file_size, pm.is_read, pm.created_at,
               s.username as sender_name, s.avatar_color as sender_color
        FROM private_messages pm JOIN users s ON s.id=pm.sender_id
        WHERE (pm.sender_id=? AND pm.receiver_id=?) OR (pm.sender_id=? AND pm.receiver_id=?)
        ORDER BY pm.created_at ASC LIMIT 100
      `, [user.id, withUserId, withUserId, user.id]);
      socket.emit('dm_history', { withUserId, messages });
      db.run('UPDATE private_messages SET is_read=1 WHERE receiver_id=? AND sender_id=?', [user.id, withUserId]);
    });

    socket.on('disconnect', () => {
      console.log(`[-] ${user.username} disconnected`);
      onlineUsers.delete(user.id);
      typingUsers.forEach((set, roomId) => {
        if (set.has(user.username)) {
          set.delete(user.username);
          io.to(roomId).emit('typing_update', { roomId, typingUsers: Array.from(set) });
        }
      });
      io.emit('presence_update', { userId: user.id, status: 'offline', username: user.username });
    });
  });
};
