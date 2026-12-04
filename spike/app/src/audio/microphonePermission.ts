import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { Alert } from 'react-native';
import type { UiTexts } from '../i18n/uiText';

function showExplanation(text: UiTexts): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      text.microphoneTitle,
      text.microphoneExplanation,
      [
        { text: text.microphoneLater, style: 'cancel', onPress: () => resolve(false) },
        { text: text.microphoneAllow, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Android's own permission dialog cannot be translated by the app, so we first explain in the
 * interface language why the microphone is needed, then ask the system.
 */
export async function ensureMicrophonePermission(text: UiTexts): Promise<boolean> {
  const currentPermission = await getRecordingPermissionsAsync();
  if (currentPermission.granted) return true;
  if (!currentPermission.canAskAgain) {
    Alert.alert(text.microphoneTitle, text.microphoneOpenSettings);
    return false;
  }
  if (!(await showExplanation(text))) return false;
  return (await requestRecordingPermissionsAsync()).granted;
}
