import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { Alert } from 'react-native';

function showGermanExplanation(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Mikrofon',
      'Damit du Französisch sprechen üben kannst, braucht die App dein Mikrofon. Deine Aufnahmen werden nicht gespeichert.',
      [
        { text: 'Später', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Erlauben', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Android's own permission dialog cannot be translated by the app, so we first explain in German
 * why the microphone is needed, then ask the system.
 */
export async function ensureMicrophonePermission(): Promise<boolean> {
  const currentPermission = await getRecordingPermissionsAsync();
  if (currentPermission.granted) return true;
  if (!currentPermission.canAskAgain) {
    Alert.alert('Mikrofon', 'Bitte erlaube das Mikrofon in den Android-Einstellungen unter „Apps" für diese App.');
    return false;
  }
  if (!(await showGermanExplanation())) return false;
  return (await requestRecordingPermissionsAsync()).granted;
}
