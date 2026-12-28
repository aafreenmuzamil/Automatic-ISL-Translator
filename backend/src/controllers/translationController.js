const translationService = require('../services/translationService');

function translateText(req, res) {
  const { text } = req.body || {};

  if (typeof text !== 'string') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_INPUT',
        message: 'Request body must include a "text" string field.',
      },
    });
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'EMPTY_TEXT',
        message: 'Text cannot be empty.',
      },
    });
  }

  if (trimmed.length > 500) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'TEXT_TOO_LONG',
        message: 'Text must be 500 characters or fewer.',
      },
    });
  }

  const result = translationService.translateText(trimmed);
  return res.status(200).json({
    success: true,
    data: result,
  });
}

module.exports = {
  translateText,
};
