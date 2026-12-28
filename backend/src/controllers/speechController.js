const speechService = require('../services/speechService');

function streamEvents(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  speechService.addClient(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    speechService.removeClient(res);
  });
}

function startListening(req, res, next) {
  try {
    const { engine } = req.body || {};
    if (engine !== undefined && !['auto', 'google', 'sphinx'].includes(engine)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_ENGINE',
          message: 'Engine must be one of: auto, google, sphinx.',
        },
      });
    }

    const state = speechService.start(engine);
    return res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    return next(err);
  }
}

function stopListening(req, res) {
  const result = speechService.stop();
  return res.status(200).json({
    success: true,
    data: {
      ...result,
      ...speechService.getState(),
    },
  });
}

function getStatus(req, res) {
  return res.status(200).json({
    success: true,
    data: speechService.getState(),
  });
}

module.exports = {
  streamEvents,
  startListening,
  stopListening,
  getStatus,
};
