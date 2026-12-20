/**
 * «Fortschritt zurücksetzen» (test mode only) always asks first, in German: nothing is deleted
 * unless she presses «Zurücksetzen»; «Abbrechen» keeps everything.
 */
import { germanTexts } from '../i18n/de';

export interface ConfirmationButton {
  text: string;
  style: 'cancel' | 'destructive';
  onPress?: () => void;
}

export type ShowConfirmationAlert = (titleText: string, messageText: string, buttons: ConfirmationButton[]) => void;

export function askToResetProgress(showConfirmationAlert: ShowConfirmationAlert, resetProgress: () => void): void {
  const text = germanTexts.settings;
  showConfirmationAlert(text.resetProgressConfirmTitle, text.resetProgressConfirmMessage, [
    { text: text.cancel, style: 'cancel' },
    { text: text.confirm, style: 'destructive', onPress: resetProgress },
  ]);
}
