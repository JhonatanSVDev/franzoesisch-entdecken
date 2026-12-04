import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { Alert } from 'react-native';
import { germanTexts } from '../i18n/de';

const text = germanTexts.microphone;

function showExplanation(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      text.title,
      text.explanation,
      [
        { text: text.later, style: 'cancel', onPress: () => resolve(false) },
        { text: text.allow, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Android's own permission dialog cannot be translated by the app, so we first explain in German
 * why the microphone is needed (PRD 9), then ask the system.
 */
export async function ensureMicrophonePermission(): Promise<boolean> {
  const currentPermission = await getRecordingPermissionsAsync();
  if (currentPermission.granted) return true;
  if (!currentPermission.canAskAgain) {
    Alert.alert(text.title, text.openSettings);
    return false;
  }
  if (!(await showExplanation())) return false;
  return (await requestRecordingPermissionsAsync()).granted;
}
