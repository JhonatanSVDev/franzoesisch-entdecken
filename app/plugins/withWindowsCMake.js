/**
 * Windows only: `expo prebuild` deletes android/local.properties, and without it Gradle uses the
 * CMake 3.22.1 of the SDK, whose ninja fails with «Filename longer than 260 characters» (README,
 * «Windows: rutas de más de 260 caracteres»). This plugin writes it again with sdk.dir and the newest
 * CMake installed in the SDK (3.31 or later). Local file, ignored by git; no secrets.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const MINIMUM_CMAKE_VERSION = [3, 31];

const versionParts = (version) => version.split('.').map((part) => Number.parseInt(part, 10) || 0);

function compareVersions(leftVersion, rightVersion) {
  const leftParts = versionParts(leftVersion);
  const rightParts = versionParts(rightVersion);
  for (let partIndex = 0; partIndex < Math.max(leftParts.length, rightParts.length); partIndex += 1) {
    const difference = (leftParts[partIndex] ?? 0) - (rightParts[partIndex] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** The newest installed CMake that handles long paths, or null. */
function newestUsableCMakeVersion(installedVersions) {
  const usableVersions = installedVersions.filter((version) => compareVersions(version, MINIMUM_CMAKE_VERSION.join('.')) >= 0);
  return usableVersions.sort(compareVersions).at(-1) ?? null;
}

/** local.properties text with forward slashes (Gradle reads backslashes as escapes). */
function localPropertiesFor(sdkDirectory, cmakeVersion) {
  const sdkPath = sdkDirectory.replace(/\\/g, '/');
  return `sdk.dir=${sdkPath}\ncmake.dir=${sdkPath}/cmake/${cmakeVersion}\n`;
}

module.exports = function withWindowsCMake(expoConfig) {
  return withDangerousMod(expoConfig, [
    'android',
    (modConfig) => {
      if (os.platform() !== 'win32') return modConfig;
      const sdkDirectory = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
      const cmakeFolder = path.join(sdkDirectory, 'cmake');
      const cmakeVersion = fs.existsSync(cmakeFolder) ? newestUsableCMakeVersion(fs.readdirSync(cmakeFolder)) : null;
      if (!cmakeVersion) {
        console.warn('withWindowsCMake: no hay una CMake 3.31 o más nueva en el SDK; ver README, «Windows: rutas de más de 260 caracteres».');
        return modConfig;
      }
      fs.writeFileSync(path.join(modConfig.modRequest.platformProjectRoot, 'local.properties'), localPropertiesFor(sdkDirectory, cmakeVersion));
      return modConfig;
    },
  ]);
};

module.exports.newestUsableCMakeVersion = newestUsableCMakeVersion;
module.exports.localPropertiesFor = localPropertiesFor;
