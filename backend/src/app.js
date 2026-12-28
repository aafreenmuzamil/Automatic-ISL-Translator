const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const apiRoutes = require('./routes/apiRoutes');
const assetController = require('./controllers/assetController');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  cors({
    origin: config.corsOrigin,
    methods: ['GET', 'POST', 'OPTIONS'],
  })
);

app.use(express.json({ limit: '64kb' }));

// Safe asset routes (never expose local filesystem paths)
app.get('/assets/phrases/:filename', assetController.servePhraseAsset);
app.get('/assets/letters/:filename', assetController.serveLetterAsset);

// API routes
app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
