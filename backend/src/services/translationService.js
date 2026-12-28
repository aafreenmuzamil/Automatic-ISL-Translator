const assetService = require('./assetService');

/**
 * Translate recognized speech or text into ISL visual assets:
 * 1. Exact phrase GIF match in ISL_Gifs/.
 * 2. Alphabet sign image fallback in letters/ (in exact character order).
 * 3. Unavailable status if no phrase GIF or alphabet signs can be produced.
 */
function translateText(rawText) {
  const originalText = typeof rawText === 'string' ? rawText.trim() : '';
  const normalizedText = assetService.normalizeText(originalText);

  if (!normalizedText) {
    return {
      matchType: 'none',
      phraseAsset: null,
      letterAssets: [],
      message: 'Sign not available for this phrase yet.',
    };
  }

  // 1. Exact phrase GIF match
  const exactMatch = assetService.getPhraseByNormalizedText(normalizedText);
  if (exactMatch) {
    return {
      matchType: 'phrase',
      phraseAsset: {
        url: exactMatch.url,
        mediaType: exactMatch.mediaType,
      },
      letterAssets: [],
      message: 'Sign translation ready',
    };
  }

  // 2. Alphabet image fallback (extract [a-z] in order)
  const letterAssets = [];
  for (const ch of normalizedText) {
    if (ch >= 'a' && ch <= 'z') {
      const letterAsset = assetService.getLetterAsset(ch);
      if (letterAsset) {
        letterAssets.push({
          url: letterAsset.url,
          mediaType: letterAsset.mediaType,
        });
      }
    }
  }

  if (letterAssets.length > 0) {
    return {
      matchType: 'letters',
      phraseAsset: null,
      letterAssets,
      message: 'Sign translation ready',
    };
  }

  // 3. Neither phrase GIF nor alphabet images available
  return {
    matchType: 'none',
    phraseAsset: null,
    letterAssets: [],
    message: 'Sign not available for this phrase yet.',
  };
}

module.exports = {
  translateText,
};
