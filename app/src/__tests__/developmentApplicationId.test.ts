const { addDevelopmentApplicationIdSuffix, developmentStringsXml } = require('../../plugins/withDevelopmentApplicationId') as {
  addDevelopmentApplicationIdSuffix: (buildGradle: string) => string;
  developmentStringsXml: () => string;
};
const { addReleaseSigning } = require('../../plugins/withReleaseSigning') as { addReleaseSigning: (buildGradle: string) => string };

const EXPO_TEMPLATE_GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}
`;

describe('development build as a separate app (.dev)', () => {
  it('adds the suffix to the debug build only, so the release APK keeps com.franzoesischentdecken.app', () => {
    const patchedGradle = addDevelopmentApplicationIdSuffix(EXPO_TEMPLATE_GRADLE);
    expect(patchedGradle).toMatch(/debug \{\s*\/\/ franzoesisch-development-application-id\s*applicationIdSuffix '\.dev'\s*signingConfig signingConfigs\.debug/);
    expect(patchedGradle.match(/applicationIdSuffix/g)).toHaveLength(1);
    expect(patchedGradle).toMatch(/release \{\s*signingConfig/);
  });

  it('works together with the release signing plugin and can run twice (prebuild)', () => {
    const patchedGradle = addReleaseSigning(addDevelopmentApplicationIdSuffix(EXPO_TEMPLATE_GRADLE));
    expect(patchedGradle).toMatch(/release \{\s*signingConfig signingConfigs\.release/);
    expect(addDevelopmentApplicationIdSuffix(patchedGradle)).toBe(patchedGradle);
  });

  it('stops when the template changed instead of producing a wrong build file', () => {
    expect(() => addDevelopmentApplicationIdSuffix('android { }')).toThrow('unexpected shape');
  });

  it('names the development app «Französisch (Dev)»', () => {
    expect(developmentStringsXml()).toContain('<string name="app_name">Französisch (Dev)</string>');
  });
});

const { newestUsableCMakeVersion, localPropertiesFor } = require('../../plugins/withWindowsCMake') as {
  newestUsableCMakeVersion: (installedVersions: string[]) => string | null;
  localPropertiesFor: (sdkDirectory: string, cmakeVersion: string) => string;
};

describe('local.properties after prebuild (Windows, paths over 260 characters)', () => {
  it('picks the newest CMake that handles long paths, never 3.22.1', () => {
    expect(newestUsableCMakeVersion(['3.22.1', '3.31.6', '4.1.2'])).toBe('4.1.2');
    expect(newestUsableCMakeVersion(['3.22.1', '3.31.6'])).toBe('3.31.6');
    expect(newestUsableCMakeVersion(['3.22.1'])).toBeNull();
  });

  it('writes forward slashes', () => {
    expect(localPropertiesFor('C:\\Users\\u\\AppData\\Local\\Android\\Sdk', '4.1.2')).toBe(
      'sdk.dir=C:/Users/u/AppData/Local/Android/Sdk\ncmake.dir=C:/Users/u/AppData/Local/Android/Sdk/cmake/4.1.2\n',
    );
  });
});
