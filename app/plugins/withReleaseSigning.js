/**
 * Release signing for the APK that is installed on the learner's phone.
 *
 * No secrets in the repository: the keystore path and passwords are read from Gradle properties,
 * normally the user's own ~/.gradle/gradle.properties (see README, Milestone 5):
 *   FRANZ_RELEASE_STORE_FILE, FRANZ_RELEASE_STORE_PASSWORD, FRANZ_RELEASE_KEY_ALIAS, FRANZ_RELEASE_KEY_PASSWORD
 *
 * Without them the release build fails with a clear message instead of silently signing with the
 * debug key (an APK signed with another key cannot update the installed app).
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// franzoesisch-release-signing';

const RELEASE_SIGNING_CONFIG = `
        ${MARKER}
        release {
            def releaseStoreFile = findProperty('FRANZ_RELEASE_STORE_FILE')
            if (releaseStoreFile) {
                storeFile file(releaseStoreFile)
                storePassword findProperty('FRANZ_RELEASE_STORE_PASSWORD')
                keyAlias findProperty('FRANZ_RELEASE_KEY_ALIAS')
                keyPassword findProperty('FRANZ_RELEASE_KEY_PASSWORD')
            }
        }`;

const MISSING_KEYSTORE_CHECK = `
${MARKER}
gradle.taskGraph.whenReady { taskGraph ->
    def buildsRelease = taskGraph.allTasks.any { it.project == project && it.name.toLowerCase().contains('release') && it.name.startsWith('package') }
    if (buildsRelease && !findProperty('FRANZ_RELEASE_STORE_FILE')) {
        throw new GradleException('Falta la keystore de release: añade FRANZ_RELEASE_STORE_FILE y compañía a ~/.gradle/gradle.properties (ver README, Hito 5).')
    }
}
`;

function addReleaseSigning(buildGradle) {
  if (buildGradle.includes(MARKER)) return buildGradle;
  const debugSigningPattern = /(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/;
  const releaseUsesDebugPattern = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!debugSigningPattern.test(buildGradle) || !releaseUsesDebugPattern.test(buildGradle)) {
    throw new Error('withReleaseSigning: android/app/build.gradle has an unexpected shape; update the plugin.');
  }
  return (
    buildGradle
      // first the build type (before a second "release {" block exists), then the signing config
      .replace(releaseUsesDebugPattern, '$1signingConfig signingConfigs.release')
      .replace(debugSigningPattern, `$1${RELEASE_SIGNING_CONFIG}`) + MISSING_KEYSTORE_CHECK
  );
}

module.exports = function withReleaseSigning(expoConfig) {
  return withAppBuildGradle(expoConfig, (modConfig) => {
    modConfig.modResults.contents = addReleaseSigning(modConfig.modResults.contents);
    return modConfig;
  });
};

module.exports.addReleaseSigning = addReleaseSigning;
