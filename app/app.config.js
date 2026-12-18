const fs = require('fs');
const path = require('path');

const VERSION_PATTERN = /^\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Read the Web version string from html/version.json.
 * Returns undefined if the file is missing, unreadable, or invalid so Expo/EAS
 * commands safely fall back to the static version in app.json.
 *
 * @param {string} versionFilePath
 * @returns {string | undefined}
 */
function readWebVersion(versionFilePath) {
  try {
    const raw = fs.readFileSync(versionFilePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.version === 'string') {
      const trimmed = parsed.version.trim();
      if (trimmed.length > 0 && VERSION_PATTERN.test(trimmed)) {
        return trimmed;
      }
    }
  } catch {
    // Missing or unreadable html/version.json (e.g. standalone app/ checkout):
    // fall back to the static version in app.json without throwing.
  }
  return undefined;
}

/**
 * @param {import('expo/config').ConfigContext} context
 * @returns {import('expo/config').ExpoConfig}
 */
module.exports = ({ config }) => {
  const versionFilePath = path.resolve(__dirname, '..', 'html', 'version.json');
  const linkedVersion = readWebVersion(versionFilePath);

  return {
    ...config,
    version: linkedVersion ?? config.version,
  };
};
