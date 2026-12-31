// Completa o app.json com o que muda de um ambiente para outro.
const fs = require("fs");
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, ...(fs.existsSync("./google-services.json") ? { googleServicesFile: "./google-services.json" } : {}) },
  extra: { ...config.extra, servidor: process.env.SERVIDOR || config.extra.servidor },
});
