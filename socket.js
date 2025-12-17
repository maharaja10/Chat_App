const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Message = require('./models/Message');
const Group = require('./models/Group');

const userSockets = {};

module.exports = function(server) {
  const io = socketIo(server);

  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error'));
    }
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
      if (err) {
        return next(new Error('Authentication error'));
      }
      socket.userId = decoded.id;
      next();
    });
  });

  io.on('connection', async (socket) => {
    console.log('a user connected:', socket.userId);
    userSockets[socket.userId] = socket.id;

    // Broadcast user online status
    socket.broadcast.emit('user online', { userId: socket.userId });

    // Join user to their groups' rooms
    const groups = await Group.find({ members: socket.userId });
    groups.forEach(group => {
      socket.join(group._id.toString());
    });

    socket.on('disconnect', () => {
      console.log('user disconnected:', socket.userId);
      delete userSockets[socket.userId];
      // Broadcast user offline status
      socket.broadcast.emit('user offline', { userId: socket.userId });
    });

    socket.on('private message', async ({ to, content }) => {
      const toSocketId = userSockets[to];
      const message = new Message({
        sender: socket.userId,
        receiver: to,
        content,
      });
      await message.save();

      if (toSocketId) {
        io.to(toSocketId).emit('private message', {
          _id: message._id,
          from: socket.userId,
          content,
        });
      }
    });

    socket.on('group message', async ({ groupId, content }) => {
      const message = new Message({
          sender: socket.userId,
          group: groupId,
          content,
      });
      await message.save();

      io.to(groupId).emit('group message', {
          _id: message._id,
          from: socket.userId,
          group: groupId,
          content,
      });
    });

    socket.on('message delivered', async ({ messageId }) => {
        const message = await Message.findById(messageId);
        if (message && message.status !== 'read') {
            message.status = 'delivered';
            await message.save();
            const senderSocketId = userSockets[message.sender];
            if (senderSocketId) {
                io.to(senderSocketId).emit('message status updated', { messageId: message._id, status: 'delivered' });
            }
        }
    });

    socket.on('messages read', async ({ userId, groupId }) => {
        if (userId) {
            const messages = await Message.find({
                sender: userId,
                receiver: socket.userId,
                status: { $ne: 'read' },
            });

            for (const message of messages) {
                message.status = 'read';
                await message.save();
                const senderSocketId = userSockets[message.sender];
                if (senderSocketId) {
                    io.to(senderSocketId).emit('message status updated', { messageId: message._id, status: 'read' });
                }
            }
        } else if (groupId) {
            // This is a simplification. In a real app, you'd track read status per user.
            const messages = await Message.find({
                group: groupId,
                status: { $ne: 'read' },
            });

            for (const message of messages) {
                message.status = 'read';
                await message.save();
                
                // Notify all members of the group about the read status
                const group = await Group.findById(groupId).populate('members');
                if(group) {
                    group.members.forEach(member => {
                        const memberSocketId = userSockets[member._id];
                        if (memberSocketId) {
                            io.to(memberSocketId).emit('message status updated', { messageId: message._id, status: 'read' });
                        }
                    });
                }
            }
        }
    });

    socket.on('chat message', (msg) => {
      io.emit('chat message', msg);
    });
  });

  return io;
};
