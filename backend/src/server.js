const app = require('./app');
const config = require('./config/env');
const assetService = require('./services/assetService');
const speechService = require('./services/speechService');

const server = app.listen(config.port, () => {
  console.log(`ISL Translator backend listening on http://localhost:${config.port}`);
  console.log(
    `Indexed ${assetService.getAllPhrases().length} phrase GIF(s) and ${assetService.getAllLetters().length} alphabet image(s).`
  );
});

function shutdown() {
  speechService.stop();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
