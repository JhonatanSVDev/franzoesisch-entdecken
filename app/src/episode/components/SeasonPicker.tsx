/** «Staffel 1 | Staffel 2»: one season at a time instead of all episodes in one long list. */
import type { Season } from '@franzoesisch/content-schema';
import { germanTexts } from '../../i18n/de';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';

const text = germanTexts.home;

export function SeasonPicker({ seasons, chosenSeasonId, onChoose }: { seasons: readonly Season[]; chosenSeasonId: string; onChoose: (seasonId: string) => void }) {
  if (seasons.length < 2) return null;
  return (
    <ButtonRow>
      {seasons.map((season) => (
        <ActionButton
          key={season.id}
          buttonLabel={text.seasonLabel(season.order)}
          accessibilityLabel={text.seasonTitle(season.order, season.titleGerman)}
          isSelected={season.id === chosenSeasonId}
          isHighlighted={season.id === chosenSeasonId}
          onPress={() => onChoose(season.id)}
        />
      ))}
    </ButtonRow>
  );
}
