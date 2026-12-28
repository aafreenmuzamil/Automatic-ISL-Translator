const fs = require('fs');
const path = require('path');
const config = require('../config/env');

/**
 * Normalize text for phrase matching:
 * - lowercase
 * - strip punctuation
 * - collapse repeated whitespace
 */
function normalizeText(input) {
  if (typeof input !== 'string') return '';
  return input
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let phraseIndex = new Map();
let letterIndex = new Map();
let phraseList = [];
let letterList = [];

function scanAssets() {
  const nextPhrases = new Map();
  const nextPhraseList = [];

  if (fs.existsSync(config.phrasesDir)) {
    const entries = fs.readdirSync(config.phrasesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      // Index animated GIF phrase assets from ISL_Gifs/
      if (ext !== '.gif') continue;

      const baseName = path.basename(entry.name, ext);
      const normalized = normalizeText(baseName);
      if (!normalized) continue;

      const item = {
        phrase: baseName,
        normalizedPhrase: normalized,
        filename: entry.name,
        mediaType: 'gif',
        url: `/assets/phrases/${encodeURIComponent(entry.name)}`,
      };

      nextPhrases.set(normalized, item);
      nextPhraseList.push(item);
    }
  }

  nextPhraseList.sort((a, b) => a.phrase.localeCompare(b.phrase));

  const nextLetters = new Map();
  const nextLetterList = [];

  if (fs.existsSync(config.lettersDir)) {
    const entries = fs.readdirSync(config.lettersDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) continue;

      const baseName = path.basename(entry.name, ext).toLowerCase();
      if (!/^[a-z]$/.test(baseName)) continue;

      const item = {
        letter: baseName,
        filename: entry.name,
        mediaType: 'image',
        url: `/assets/letters/${encodeURIComponent(entry.name)}`,
      };

      nextLetters.set(baseName, item);
      nextLetterList.push(item);
    }
  }

  nextLetterList.sort((a, b) => a.letter.localeCompare(b.letter));

  phraseIndex = nextPhrases;
  phraseList = nextPhraseList;
  letterIndex = nextLetters;
  letterList = nextLetterList;
}

function getPhraseByNormalizedText(normalized) {
  return phraseIndex.get(normalized) || null;
}

function getLetterAsset(char) {
  return letterIndex.get(char.toLowerCase()) || null;
}

function getAllPhrases() {
  return phraseList;
}

function getAllLetters() {
  return letterList;
}

/**
 * Safely resolve an asset file inside a base directory, preventing directory traversal.
 */
function resolveSafeAssetPath(baseDir, requestedFilename) {
  if (!requestedFilename || typeof requestedFilename !== 'string') {
    return null;
  }
  const safeName = path.basename(requestedFilename);
  if (safeName !== requestedFilename) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, safeName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolvedTarget)) {
    return null;
  }
  const stat = fs.statSync(resolvedTarget);
  if (!stat.isFile()) {
    return null;
  }
  return resolvedTarget;
}

// Initial scan on module load
scanAssets();

module.exports = {
  normalizeText,
  scanAssets,
  getPhraseByNormalizedText,
  getLetterAsset,
  getAllPhrases,
  getAllLetters,
  resolveSafeAssetPath,
};
