/**
 * The four mini games (PRD 4.6). onFinished(solvedWithoutHelp) is called once, when the game is
 * solved; «Das kann ich schon» uses solvedWithoutHelp, the lesson only needs to know it is done.
 */
import type { ChallengeItem, MiniGame } from '@franzoesisch/content-schema';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../ui/AppText';
import { useSpokenSentencePlayer } from '../audio/useSpokenSentencePlayer';
import { germanTexts } from '../i18n/de';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { ListenButtons } from '../ui/ListenButtons';
import { MarkedSentenceView } from '../ui/MarkedSentenceView';
import { BodyText, Heading, NoticeText } from '../ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../ui/theme';
import {
  EMPTY_MATCHING_STATE,
  isMatchingComplete,
  isSentenceBuiltCorrectly,
  shuffleDifferently,
  tryMatchPair,
  type MatchingState,
} from './miniGameLogic';
import { createThemedStyles } from '../ui/ThemeContext';

const text = germanTexts.miniGame;

type MiniGameContent = MiniGame | Exclude<ChallengeItem, { type: 'sprechen' }>;

interface GameProps<GameContent> {
  game: GameContent;
  onFinished: (solvedWithoutHelp: boolean) => void;
}

function ChoiceButton({ label, state, onPress }: { label: string; state: 'idle' | 'correct' | 'wrong'; onPress: () => void }) {
  const gameStyles = useGameStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={state === 'correct' ? `${label}: ${text.correctMark}` : state === 'wrong' ? `${label}: ${text.wrongMark}` : label}
      accessibilityState={{ selected: state === 'correct' }}
      onPress={onPress}
      style={[gameStyles.choice, state === 'correct' && gameStyles.correctChoice, state === 'wrong' && gameStyles.wrongChoice]}
    >
      <Text style={gameStyles.choiceText}>
        {state === 'correct' ? '✓ ' : state === 'wrong' ? '✗ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

function FeedbackLine({ isCorrect }: { isCorrect: boolean | null }) {
  if (isCorrect === null) return null;
  return <NoticeText>{isCorrect ? text.correct : text.tryAgain}</NoticeText>;
}

function SatzBauenGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'satzBauen' }>>) {
  const gameStyles = useGameStyles();
  const shuffledBlocks = useMemo(() => shuffleDifferently(game.blocks.map((blockText, blockIndex) => ({ blockText, blockIndex }))), [game]);
  const [chosenBlockIndexes, setChosenBlockIndexes] = useState<number[]>([]);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [isSolutionShown, setIsSolutionShown] = useState(false);
  const hadWrongTryRef = useRef(false);
  const chosenBlocks = chosenBlockIndexes.map((blockIndex) => game.blocks[blockIndex] ?? '');

  function checkSentence() {
    const builtCorrectly = isSentenceBuiltCorrectly(chosenBlocks, game.solution.sentence.cleanText);
    setIsCorrect(builtCorrectly);
    if (builtCorrectly) onFinished(!hadWrongTryRef.current && !isSolutionShown);
    else hadWrongTryRef.current = true;
  }

  return (
    <>
      <BodyText isMuted>{text.tapBlocksHint}</BodyText>
      <View style={[gameStyles.builtSentence, isCorrect === true && gameStyles.correctBuiltSentence]}>
        <Text style={gameStyles.builtSentenceText}>{chosenBlocks.join(' ') || ' '}</Text>
      </View>
      <View style={gameStyles.blockRow}>
        {shuffledBlocks.map(({ blockText, blockIndex }) => {
          const isUsed = chosenBlockIndexes.includes(blockIndex);
          return (
            <Pressable
              key={blockIndex}
              accessibilityRole="button"
              accessibilityLabel={blockText}
              accessibilityLanguage="fr-FR"
              accessibilityState={{ disabled: isUsed }}
              disabled={isUsed || isCorrect === true}
              onPress={() => {
                setIsCorrect(null);
                setChosenBlockIndexes((previousIndexes) => [...previousIndexes, blockIndex]);
              }}
              style={[gameStyles.block, isUsed && gameStyles.usedBlock]}
            >
              <Text style={gameStyles.blockText}>{blockText}</Text>
            </Pressable>
          );
        })}
      </View>
      <ButtonRow>
        <ActionButton buttonLabel={text.resetBlocks} iconName="refresh" isDisabled={isCorrect === true} onPress={() => { setChosenBlockIndexes([]); setIsCorrect(null); }} />
        <ActionButton buttonLabel={text.checkAnswer} iconName="checkmark-done" isDisabled={chosenBlockIndexes.length !== game.blocks.length || isCorrect === true} onPress={checkSentence} />
        <ActionButton buttonLabel={text.showSolution} iconName="bulb-outline" onPress={() => setIsSolutionShown(true)} />
      </ButtonRow>
      <FeedbackLine isCorrect={isCorrect} />
      {isSolutionShown || isCorrect ? (
        <>
          <MarkedSentenceView sentence={game.solution.sentence} />
          <ListenButtons spokenSentence={game.solution} />
        </>
      ) : null}
    </>
  );
}

/** Multiple choice and «Hören und wählen»: one item after the other. */
function ChoiceItemsGame({
  itemCount,
  renderPrompt,
  optionsFor,
  correctIndexFor,
  onFinished,
  hint,
}: {
  itemCount: number;
  renderPrompt: (itemIndex: number) => ReactNode;
  optionsFor: (itemIndex: number) => readonly string[];
  correctIndexFor: (itemIndex: number) => number;
  onFinished: (solvedWithoutHelp: boolean) => void;
  hint?: string;
}) {
  const gameStyles = useGameStyles();
  const [itemIndex, setItemIndex] = useState(0);
  const [wrongOptionIndexes, setWrongOptionIndexes] = useState<number[]>([]);
  const [isItemSolved, setIsItemSolved] = useState(false);
  const hadWrongTryRef = useRef(false);

  function chooseOption(optionIndex: number) {
    if (isItemSolved) return;
    if (optionIndex === correctIndexFor(itemIndex)) {
      setIsItemSolved(true);
      if (itemIndex === itemCount - 1) onFinished(!hadWrongTryRef.current);
    } else {
      hadWrongTryRef.current = true;
      setWrongOptionIndexes((previousIndexes) => [...previousIndexes, optionIndex]);
    }
  }

  return (
    <>
      {hint ? <BodyText isMuted>{hint}</BodyText> : null}
      {itemCount > 1 ? <Text style={gameStyles.counter}>{text.itemCounter(itemIndex + 1, itemCount)}</Text> : null}
      {renderPrompt(itemIndex)}
      <View style={gameStyles.choiceList}>
        {optionsFor(itemIndex).map((optionText, optionIndex) => (
          <ChoiceButton
            key={`${itemIndex}-${optionIndex}`}
            label={optionText}
            state={isItemSolved && optionIndex === correctIndexFor(itemIndex) ? 'correct' : wrongOptionIndexes.includes(optionIndex) ? 'wrong' : 'idle'}
            onPress={() => chooseOption(optionIndex)}
          />
        ))}
      </View>
      <FeedbackLine isCorrect={isItemSolved ? true : wrongOptionIndexes.length > 0 ? false : null} />
      {isItemSolved && itemIndex < itemCount - 1 ? (
        <ActionButton
          buttonLabel={germanTexts.lesson.continueButton} iconName="arrow-forward"
          onPress={() => {
            setItemIndex((currentIndex) => currentIndex + 1);
            setWrongOptionIndexes([]);
            setIsItemSolved(false);
          }}
        />
      ) : null}
    </>
  );
}

function ZuordnenGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'zuordnen' }>>) {
  const gameStyles = useGameStyles();
  const shuffledRightItems = useMemo(() => shuffleDifferently(game.pairs.map((pair) => pair.right)), [game]);
  const [matchingState, setMatchingState] = useState<MatchingState>(EMPTY_MATCHING_STATE);
  const [lastAttemptWrong, setLastAttemptWrong] = useState(false);
  const hadWrongTryRef = useRef(false);
  const matchedRightItems = new Set(game.pairs.filter((pair) => matchingState.matchedLeftItems.has(pair.left)).map((pair) => pair.right));
  const isComplete = isMatchingComplete(matchingState, game.pairs.length);

  function chooseRightItem(rightItem: string) {
    const { nextState, attempt } = tryMatchPair(matchingState, rightItem, game.pairs);
    setMatchingState(nextState);
    setLastAttemptWrong(attempt === 'wrongPair');
    if (attempt === 'wrongPair') hadWrongTryRef.current = true;
    if (attempt === 'matched' && isMatchingComplete(nextState, game.pairs.length)) onFinished(!hadWrongTryRef.current);
  }

  return (
    <>
      <BodyText isMuted>{text.matchHint}</BodyText>
      <View style={gameStyles.matchColumns}>
        <View style={gameStyles.matchColumn}>
          {game.pairs.map((pair) => (
            <ChoiceButton
              key={pair.left}
              label={pair.left}
              state={matchingState.matchedLeftItems.has(pair.left) ? 'correct' : 'idle'}
              onPress={() => {
                if (matchingState.matchedLeftItems.has(pair.left)) return;
                setLastAttemptWrong(false);
                setMatchingState({ ...matchingState, selectedLeftItem: pair.left });
              }}
            />
          ))}
        </View>
        <View style={gameStyles.matchColumn}>
          {shuffledRightItems.map((rightItem) => (
            <ChoiceButton key={rightItem} label={rightItem} state={matchedRightItems.has(rightItem) ? 'correct' : 'idle'} onPress={() => chooseRightItem(rightItem)} />
          ))}
        </View>
      </View>
      {matchingState.selectedLeftItem ? <Text style={gameStyles.counter}>{`→ ${matchingState.selectedLeftItem}`}</Text> : null}
      {isComplete ? <NoticeText>{text.allPairsMatched}</NoticeText> : lastAttemptWrong ? <NoticeText>{text.tryAgain}</NoticeText> : null}
    </>
  );
}

function HoerenUndWaehlenGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'hoerenUndWaehlen' }>>) {
  const playSpokenSentence = useSpokenSentencePlayer();
  return (
    <ChoiceItemsGame
      itemCount={game.items.length}
      hint={text.listenAndChooseHint}
      renderPrompt={(itemIndex) => {
        const choiceItem = game.items[itemIndex];
        return choiceItem ? (
          <ButtonRow>
            <ActionButton buttonLabel={germanTexts.audio.listen} iconName="volume-high" buttonSize="big" onPress={() => void playSpokenSentence(choiceItem.spoken, 'normal')} />
            <ActionButton buttonLabel={germanTexts.audio.listenSlowly} iconName="hourglass-outline" onPress={() => void playSpokenSentence(choiceItem.spoken, 'slow')} />
          </ButtonRow>
        ) : null;
      }}
      optionsFor={(itemIndex) => game.items[itemIndex]?.options ?? []}
      correctIndexFor={(itemIndex) => game.items[itemIndex]?.correctOptionIndex ?? -1}
      onFinished={onFinished}
    />
  );
}

function MultipleChoiceGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'multipleChoice' }>>) {
  return (
    <ChoiceItemsGame
      itemCount={game.items.length}
      renderPrompt={(itemIndex) => {
        const choiceItem = game.items[itemIndex];
        return choiceItem ? <MarkedSentenceView sentence={choiceItem.prompt} textSize="large" /> : null;
      }}
      optionsFor={(itemIndex) => game.items[itemIndex]?.options ?? []}
      correctIndexFor={(itemIndex) => game.items[itemIndex]?.correctOptionIndex ?? -1}
      onFinished={onFinished}
    />
  );
}

export function MiniGameView({ game, onFinished, showTitle = true }: { game: MiniGameContent; onFinished: (solvedWithoutHelp: boolean) => void; showTitle?: boolean }) {
  const gameStyles = useGameStyles();
  return (
    <>
      {showTitle ? <Text style={gameStyles.gameType}>{germanTexts.lesson.miniGameTitle}</Text> : null}
      <Heading>{game.instructionGerman}</Heading>
      {game.type === 'satzBauen' ? <SatzBauenGame key={game.id} game={game} onFinished={onFinished} /> : null}
      {game.type === 'multipleChoice' ? <MultipleChoiceGame key={game.id} game={game} onFinished={onFinished} /> : null}
      {game.type === 'zuordnen' ? <ZuordnenGame key={game.id} game={game} onFinished={onFinished} /> : null}
      {game.type === 'hoerenUndWaehlen' ? <HoerenUndWaehlenGame key={game.id} game={game} onFinished={onFinished} /> : null}
    </>
  );
}

const useGameStyles = createThemedStyles((appColors) => ({
  gameType: { fontSize: 16, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
  counter: { fontSize: 18, color: appColors.mutedText },
  builtSentence: { minHeight: 64, borderRadius: 12, borderWidth: 2, borderColor: appColors.controlBorder, borderStyle: 'dashed', padding: 12, justifyContent: 'center', backgroundColor: appColors.cardBackground },
  correctBuiltSentence: { borderColor: appColors.goodWordText, borderStyle: 'solid', backgroundColor: appColors.goodWordBackground },
  builtSentenceText: { fontSize: 21, color: appColors.text },
  blockRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  block: {
    minHeight: MINIMUM_TOUCH_SIZE,
    minWidth: MINIMUM_TOUCH_SIZE,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: appColors.feedbackBackground,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  usedBlock: { opacity: 0.3 },
  blockText: { fontSize: 20, color: appColors.primary, fontWeight: '600' },
  choiceList: { gap: 10 },
  choice: { minHeight: MINIMUM_TOUCH_SIZE + 8, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center', backgroundColor: appColors.cardBackground, borderWidth: 2, borderColor: appColors.controlBorder },
  correctChoice: { borderColor: appColors.goodWordText, backgroundColor: appColors.goodWordBackground },
  wrongChoice: { borderColor: appColors.controlBorder, borderStyle: 'dashed', backgroundColor: appColors.noticeBackground },
  choiceText: { fontSize: 18, color: appColors.text },
  matchColumns: { flexDirection: 'row', gap: 10 },
  matchColumn: { flex: 1, gap: 10 },
}));
