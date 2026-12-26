/** Copies a text (e.g. to paste it into a translator) and says so on the button. */
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { germanTexts } from '../i18n/de';
import { recordAppError } from '../persistence/errorLogRepository';
import { ActionButton } from './ActionButton';

const text = germanTexts.copying;

export function CopyTextButton({ buttonLabel, copiedText }: { buttonLabel: string; copiedText: string }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyText() {
    try {
      await Clipboard.setStringAsync(copiedText);
      setCopyState('copied');
      AccessibilityInfo.announceForAccessibility(text.copied);
    } catch (copyError) {
      recordAppError('copyText', copyError);
      setCopyState('failed');
    }
  }

  return (
    <ActionButton
      buttonLabel={copyState === 'copied' ? text.copied : copyState === 'failed' ? text.failed : buttonLabel}
      iconName={copyState === 'copied' ? 'checkmark' : 'copy-outline'}
      onPress={() => void copyText()}
    />
  );
}
