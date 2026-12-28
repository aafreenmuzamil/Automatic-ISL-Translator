const config = require('../config/env');
const assetService = require('../services/assetService');

function getPhrases(req, res) {
  const phrases = assetService.getAllPhrases().map((item) => ({
    phrase: item.phrase,
    normalizedPhrase: item.normalizedPhrase,
    mediaType: item.mediaType,
    url: item.url,
  }));

  return res.status(200).json({
    success: true,
    count: phrases.length,
    data: phrases,
  });
}

function getLetters(req, res) {
  const letters = assetService.getAllLetters().map((item) => ({
    letter: item.letter,
    mediaType: item.mediaType,
    url: item.url,
  }));

  return res.status(200).json({
    success: true,
    count: letters.length,
    data: letters,
  });
}

function servePhraseAsset(req, res) {
  const requested = req.params.filename;
  const resolved = assetService.resolveSafeAssetPath(config.phrasesDir, requested);
  if (!resolved) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'ASSET_NOT_FOUND',
        message: 'Requested phrase asset was not found.',
      },
    });
  }
  return res.sendFile(resolved);
}

function serveLetterAsset(req, res) {
  const requested = req.params.filename;
  const resolved = assetService.resolveSafeAssetPath(config.lettersDir, requested);
  if (!resolved) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'ASSET_NOT_FOUND',
        message: 'Requested alphabet asset was not found.',
      },
    });
  }
  return res.sendFile(resolved);
}

module.exports = {
  getPhrases,
  getLetters,
  servePhraseAsset,
  serveLetterAsset,
};
