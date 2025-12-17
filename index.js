const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const groupRoutes = require('./routes/groupRoutes');

dotenv.config();

const app = express();
const server = http.createServer(app);

// Initialize socket.io
require('./socket')(server);

app.use(express.json()); // For parsing application/json

const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/groups', groupRoutes);

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});


console.log('Connecting to MongoDB with URI:', process.env.MONGO_URI);
mongoose.set('strictQuery', false);
mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => {
    console.log('Connected to MongoDB');
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`Server is running on port ${PORT}`);
      console.log(`Access the app at http://localhost:${PORT}`);
    });
  })
  .catch(err => console.log(err));
