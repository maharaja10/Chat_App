const Group = require('../models/Group');
const Message = require('../models/Message');

const createGroup = async (req, res) => {
  const { name, members } = req.body;
  const group = await Group.create({
    name,
    members: [...members, req.user._id],
    admins: [req.user._id],
  });
  res.status(201).json(group);
};

const getGroups = async (req, res) => {
  const groups = await Group.find({ members: req.user._id });
  res.json(groups);
};

const sendGroupMessage = async (req, res) => {
    const { groupId } = req.params;
    const { content } = req.body;

    const message = await Message.create({
        sender: req.user._id,
        group: groupId,
        content,
    });

    // Emitting message to group members is handled in socket logic
    res.status(201).json(message);
};

module.exports = { createGroup, getGroups, sendGroupMessage };
