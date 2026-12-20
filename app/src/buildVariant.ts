/**
 * Release APK (what the learner installs) or development build («Französisch (Dev)» with Metro).
 * __DEV__ is false in the release bundle.
 */
export const IS_RELEASE_BUILD: boolean = typeof __DEV__ === 'undefined' || !__DEV__;
