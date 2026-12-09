/** Entspannt / Normal / Herausfordernd: three buttons, the chosen one with ✓ (never colour alone), and what it means. */
import { germanTexts } from '../i18n/de';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { BodyText } from '../ui/Screen';
import { DIFFICULTY_MODES, type DifficultyMode } from './difficultyRules';

const text = germanTexts.difficulty;

export function DifficultyChooser({ chosenMode, onChoose }: { chosenMode: DifficultyMode; onChoose: (difficultyMode: DifficultyMode) => void }) {
  return (
    <>
      <ButtonRow>
        {DIFFICULTY_MODES.map((difficultyMode) => (
          <ActionButton
            key={difficultyMode}
            buttonLabel={difficultyMode === chosenMode ? `✓ ${text.labels[difficultyMode]}` : text.labels[difficultyMode]}
            accessibilityHint={text.descriptions[difficultyMode]}
            isHighlighted={difficultyMode === chosenMode}
            isSelected={difficultyMode === chosenMode}
            onPress={() => onChoose(difficultyMode)}
          />
        ))}
      </ButtonRow>
      <BodyText isMuted>{text.descriptions[chosenMode]}</BodyText>
    </>
  );
}
