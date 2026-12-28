const express = require('express');
const assetService = require('../services/assetService');
const speechService = require('../services/speechService');
const translationController = require('../controllers/translationController');
const assetController = require('../controllers/assetController');
const speechController = require('../controllers/speechController');

const router = express.Router();

router.get('/health', (req, res) => {
  const speechState = speechService.getState();
  res.status(200).json({
    success: true,
    status: 'ok',
    timestamp: new Date().toISOString(),
    assets: {
      phrasesCount: assetService.getAllPhrases().length,
      lettersCount: assetService.getAllLetters().length,
    },
    speech: {
      status: speechState.status,
      isListening: speechState.isListening,
      workerAvailable: speechState.workerAvailable,
    },
  });
});

router.post('/translation/text', translationController.translateText);
router.get('/assets/phrases', assetController.getPhrases);
router.get('/assets/letters', assetController.getLetters);

router.get('/speech/stream', speechController.streamEvents);
router.post('/speech/start', speechController.startListening);
router.post('/speech/stop', speechController.stopListening);
router.get('/speech/status', speechController.getStatus);

module.exports = router;
