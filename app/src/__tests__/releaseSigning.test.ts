const { addReleaseSigning } = require('../../plugins/withReleaseSigning') as { addReleaseSigning: (buildGradle: string) => string };

const EXPO_TEMPLATE_GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}
`;

describe('release signing plugin', () => {
  it('signs release builds with the keystore from Gradle properties, never with the debug key', () => {
    const patchedGradle = addReleaseSigning(EXPO_TEMPLATE_GRADLE);
    expect(patchedGradle).toMatch(/debug \{\s*signingConfig signingConfigs\.debug/);
    expect(patchedGradle).toMatch(/release \{\s*signingConfig signingConfigs\.release/);
    expect(patchedGradle).toContain("findProperty('FRANZ_RELEASE_STORE_FILE')");
    expect(patchedGradle).toContain('GradleException');
    // no password in the build file
    expect(patchedGradle).not.toMatch(/storePassword '(?!android')/);
  });

  it('can run twice (prebuild) without adding the block again', () => {
    const patchedOnce = addReleaseSigning(EXPO_TEMPLATE_GRADLE);
    expect(addReleaseSigning(patchedOnce)).toBe(patchedOnce);
  });

  it('stops when the template changed instead of producing a wrong build file', () => {
    expect(() => addReleaseSigning('android { }')).toThrow(/unexpected shape/);
  });
});
