/**
 * The development build (debug) is installed as a separate app, «com.franzoesischentdecken.app.dev»
 * called «Französisch (Dev)», next to the release APK. Android refuses to install a debug build over
 * the release one (different signing keys), and uninstalling the release app would lose the progress.
 *
 * Start it with: npx expo run:android --device --app-id com.franzoesischentdecken.app.dev
 */
const fs = require('node:fs');
const path = require('node:path');
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

const MARKER = '// franzoesisch-development-application-id';
const DEVELOPMENT_APPLICATION_ID_SUFFIX = '.dev';
const DEVELOPMENT_APP_NAME = 'Französisch (Dev)';

function addDevelopmentApplicationIdSuffix(buildGradle) {
  if (buildGradle.includes(MARKER)) return buildGradle;
  const debugBuildTypePattern = /(buildTypes\s*\{\s*debug\s*\{)/;
  if (!debugBuildTypePattern.test(buildGradle)) {
    throw new Error('withDevelopmentApplicationId: android/app/build.gradle has an unexpected shape; update the plugin.');
  }
  return buildGradle.replace(debugBuildTypePattern, `$1\n            ${MARKER}\n            applicationIdSuffix '${DEVELOPMENT_APPLICATION_ID_SUFFIX}'`);
}

/** src/debug/res/values/strings.xml overrides app_name only in the debug build. */
function developmentStringsXml() {
  return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="app_name">${DEVELOPMENT_APP_NAME}</string>\n</resources>\n`;
}

module.exports = function withDevelopmentApplicationId(expoConfig) {
  const withSuffix = withAppBuildGradle(expoConfig, (modConfig) => {
    modConfig.modResults.contents = addDevelopmentApplicationIdSuffix(modConfig.modResults.contents);
    return modConfig;
  });
  return withDangerousMod(withSuffix, [
    'android',
    (modConfig) => {
      const valuesFolder = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'src', 'debug', 'res', 'values');
      fs.mkdirSync(valuesFolder, { recursive: true });
      fs.writeFileSync(path.join(valuesFolder, 'strings.xml'), developmentStringsXml());
      return modConfig;
    },
  ]);
};

module.exports.addDevelopmentApplicationIdSuffix = addDevelopmentApplicationIdSuffix;
module.exports.developmentStringsXml = developmentStringsXml;
