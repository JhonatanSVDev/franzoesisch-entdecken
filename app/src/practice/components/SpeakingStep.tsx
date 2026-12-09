import type { Character, SpeakingExercise } from '@franzoesisch/content-schema';
import { FreieAntwortExercise } from './FreieAntwortExercise';
import { KatrinsSatzExercise } from './KatrinsSatzExercise';
import { NachsprechenExercise } from './NachsprechenExercise';

/** key = exercise id: every exercise starts with a fresh attempt counter. */
export function SpeakingStep({ exercise, characters, onContinue }: { exercise: SpeakingExercise; characters: readonly Character[]; onContinue: () => void }) {
  const characterFor = (speakerId: string) => characters.find((character) => character.id === speakerId);
  switch (exercise.type) {
    case 'nachsprechen':
      return (
        <NachsprechenExercise
          key={exercise.id}
          exercise={exercise}
          voiceName={characterFor(exercise.model.speakerId)?.voiceName ?? 'narrator'}
          onContinue={onContinue}
        />
      );
    case 'katrinsSatz':
      return <KatrinsSatzExercise key={exercise.id} exercise={exercise} onContinue={onContinue} />;
    case 'freieAntwort':
      return (
        <FreieAntwortExercise
          key={exercise.id}
          exercise={exercise}
          speakerName={characterFor(exercise.question.speakerId)?.displayName ?? exercise.question.speakerId}
          onContinue={onContinue}
        />
      );
  }
}
