/**
 * The mini games (PRD 4.6; Kategorisieren, Reihenfolge and «Hör und tipp!» from episode 3). onFinished(solvedWithoutHelp) is called once, when the game is
 * solved; «Das kann ich schon» uses solvedWithoutHelp, the lesson only needs to know it is done.
 */
import type { ChallengeItem, MiniGame } from '@franzoesisch/content-schema';
import { useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useDifficultyBehavior } from '../difficulty/LessonDifficultyContext';
import { questionsForDifficulty } from '../difficulty/difficultyRules';
import { useFontScale } from '../settings/SettingsContext';
import { Text } from '../ui/AppText';
import { useSpokenSentencePlayer } from '../audio/useSpokenSentencePlayer';
import { germanTexts } from '../i18n/de';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { ListenButtons } from '../ui/ListenButtons';
import { ChoiceButton } from '../ui/ChoiceButton';
import { DepartureOptionButton, type OptionButtonProps } from './DepartureOptionButton';
import { TranscriptToggle } from '../ui/TranscriptToggle';
import { MarkedSentenceView } from '../ui/MarkedSentenceView';
import { shuffleChoice } from '../practice/choiceShuffle';
import { BodyText, Heading, NoticeText } from '../ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../ui/theme';
import {
  EMPTY_MATCHING_STATE,
  isMatchingComplete,
  isSentenceBuiltCorrectly,
  isSequenceInOrder,
  isTypedAnswerCorrect,
  shuffleDifferently,
  tryMatchPair,
  type MatchingState,
} from './miniGameLogic';
import { createThemedStyles, useAppColors } from '../ui/ThemeContext';

const text = germanTexts.miniGame;

type MiniGameContent = MiniGame | Exclude<ChallengeItem, { type: 'sprechen' }>;

interface GameProps<GameContent> {
  game: GameContent;
  onFinished: (solvedWithoutHelp: boolean) => void;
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

/** Multiple choice, «Hören und wählen» and Kategorisieren: one item after the other. */
function DefaultOptionButton({ optionText, choiceState, onPress }: OptionButtonProps) {
  return <ChoiceButton label={optionText} state={choiceState} onPress={onPress} />;
}

function ChoiceItemsGame({
  itemCount,
  renderPrompt,
  optionsFor,
  correctIndexFor,
  onFinished,
  hint,
  keepsOptionOrder = false,
  OptionButton = DefaultOptionButton,
}: {
  itemCount: number;
  renderPrompt: (itemIndex: number, isItemSolved: boolean) => ReactNode;
  optionsFor: (itemIndex: number) => readonly string[];
  correctIndexFor: (itemIndex: number) => number;
  onFinished: (solvedWithoutHelp: boolean) => void;
  hint?: string;
  /** Kategorisieren: the categories stay in the same place for every item. */
  keepsOptionOrder?: boolean;
  /** Another look for the options (a departure board); default: ChoiceButton. */
  OptionButton?: ComponentType<OptionButtonProps>;
}) {
  const gameStyles = useGameStyles();
  const [itemIndex, setItemIndex] = useState(0);
  // Shuffled once per game: the correct answer is never always in the same place.
  const [shuffledItems] = useState(() =>
    Array.from({ length: itemCount }, (_item, shuffledItemIndex) =>
      keepsOptionOrder
        ? { options: [...optionsFor(shuffledItemIndex)], correctOptionIndex: correctIndexFor(shuffledItemIndex) }
        : shuffleChoice(optionsFor(shuffledItemIndex), correctIndexFor(shuffledItemIndex)),
    ),
  );
  const shownOptions = shuffledItems[itemIndex]?.options ?? [];
  const shownCorrectIndex = shuffledItems[itemIndex]?.correctOptionIndex ?? -1;
  const [wrongOptionIndexes, setWrongOptionIndexes] = useState<number[]>([]);
  const [isItemSolved, setIsItemSolved] = useState(false);
  const hadWrongTryRef = useRef(false);

  function chooseOption(optionIndex: number) {
    if (isItemSolved) return;
    if (optionIndex === shownCorrectIndex) {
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
      {renderPrompt(itemIndex, isItemSolved)}
      <View style={gameStyles.choiceList}>
        {shownOptions.map((optionText, optionIndex) => (
          <OptionButton
            key={`${itemIndex}-${optionIndex}`}
            optionText={optionText}
            choiceState={isItemSolved && optionIndex === shownCorrectIndex ? 'correct' : wrongOptionIndexes.includes(optionIndex) ? 'wrong' : 'idle'}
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
  const isDepartureBoard = game.optionStyle === 'trainDeparture';
  return (
    <ChoiceItemsGame
      itemCount={game.items.length}
      hint={isDepartureBoard ? text.departureBoardHint : text.listenAndChooseHint}
      // A departure board lists trains by time, never shuffled.
      keepsOptionOrder={isDepartureBoard}
      OptionButton={isDepartureBoard ? DepartureOptionButton : DefaultOptionButton}
      renderPrompt={(itemIndex, isItemSolved) => {
        const choiceItem = game.items[itemIndex];
        return choiceItem ? (
          <>
            <ButtonRow>
              <ActionButton buttonLabel={germanTexts.audio.listen} iconName="volume-high" buttonSize="big" onPress={() => void playSpokenSentence(choiceItem.spoken, 'normal')} />
              <ActionButton buttonLabel={germanTexts.audio.listenSlowly} iconName="hourglass-outline" onPress={() => void playSpokenSentence(choiceItem.spoken, 'slow')} />
            </ButtonRow>
            <TranscriptToggle key={itemIndex} isRevealedAutomatically={isItemSolved}>
              <MarkedSentenceView sentence={choiceItem.spoken.sentence} />
            </TranscriptToggle>
          </>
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
      renderPrompt={(itemIndex, isItemSolved) => {
        const choiceItem = game.items[itemIndex];
        return choiceItem ? <MarkedSentenceView sentence={choiceItem.prompt} textSize="large" isWordLookupEnabled={isItemSolved} /> : null;
      }}
      optionsFor={(itemIndex) => game.items[itemIndex]?.options ?? []}
      correctIndexFor={(itemIndex) => game.items[itemIndex]?.correctOptionIndex ?? -1}
      onFinished={onFinished}
    />
  );
}

/** Kategorisieren: every item goes into one of the categories, which stay available. */
function KategorisierenGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'kategorisieren' }>>) {
  const gameStyles = useGameStyles();
  return (
    <ChoiceItemsGame
      itemCount={game.items.length}
      hint={text.categorizeHint}
      keepsOptionOrder
      renderPrompt={(itemIndex) => {
        const categoryItem = game.items[itemIndex];
        return categoryItem ? (
          <Text style={gameStyles.promptText} accessibilityLanguage="fr-FR">
            {categoryItem.text}
          </Text>
        ) : null;
      }}
      optionsFor={() => game.categories}
      correctIndexFor={(itemIndex) => game.items[itemIndex]?.categoryIndex ?? -1}
      onFinished={onFinished}
    />
  );
}

/** Reihenfolge: like Satz bauen, with whole sentences as blocks; the order of the taps counts. */
function ReihenfolgeGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'reihenfolge' }>>) {
  const gameStyles = useGameStyles();
  const shuffledSentences = useMemo(
    () => shuffleDifferently(game.sentencesInOrder.map((sentenceText, sentenceIndex) => ({ sentenceText, sentenceIndex }))),
    [game],
  );
  const [chosenSentenceIndexes, setChosenSentenceIndexes] = useState<number[]>([]);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [isSolutionShown, setIsSolutionShown] = useState(false);
  const hadWrongTryRef = useRef(false);

  function checkOrder() {
    const isInOrder = isSequenceInOrder(chosenSentenceIndexes, game.sentencesInOrder.length);
    setIsCorrect(isInOrder);
    if (isInOrder) onFinished(!hadWrongTryRef.current && !isSolutionShown);
    else hadWrongTryRef.current = true;
  }

  return (
    <>
      <BodyText isMuted>{text.orderHint}</BodyText>
      <View style={[gameStyles.builtSentence, isCorrect === true && gameStyles.correctBuiltSentence]}>
        {chosenSentenceIndexes.length === 0 ? <Text style={gameStyles.builtSentenceText}> </Text> : null}
        {chosenSentenceIndexes.map((sentenceIndex, position) => (
          <Text key={sentenceIndex} style={gameStyles.orderedSentence} accessibilityLanguage="fr-FR">
            {`${position + 1}. ${game.sentencesInOrder[sentenceIndex] ?? ''}`}
          </Text>
        ))}
      </View>
      <View style={gameStyles.choiceList}>
        {shuffledSentences.map(({ sentenceText, sentenceIndex }) => {
          const isUsed = chosenSentenceIndexes.includes(sentenceIndex);
          return (
            <Pressable
              key={sentenceIndex}
              accessibilityRole="button"
              accessibilityLabel={sentenceText}
              accessibilityLanguage="fr-FR"
              accessibilityState={{ disabled: isUsed }}
              disabled={isUsed || isCorrect === true}
              onPress={() => {
                setIsCorrect(null);
                setChosenSentenceIndexes((previousIndexes) => [...previousIndexes, sentenceIndex]);
              }}
              style={[gameStyles.block, gameStyles.sentenceBlock, isUsed && gameStyles.usedBlock]}
            >
              <Text style={gameStyles.sentenceBlockText}>{sentenceText}</Text>
            </Pressable>
          );
        })}
      </View>
      <ButtonRow>
        <ActionButton buttonLabel={text.resetBlocks} iconName="refresh" isDisabled={isCorrect === true} onPress={() => { setChosenSentenceIndexes([]); setIsCorrect(null); }} />
        <ActionButton buttonLabel={text.checkAnswer} iconName="checkmark-done" isDisabled={chosenSentenceIndexes.length !== game.sentencesInOrder.length || isCorrect === true} onPress={checkOrder} />
        <ActionButton buttonLabel={text.showSolution} iconName="bulb-outline" onPress={() => setIsSolutionShown(true)} />
      </ButtonRow>
      {isCorrect === true ? <NoticeText>{text.orderCorrect}</NoticeText> : <FeedbackLine isCorrect={isCorrect} />}
      {isSolutionShown && isCorrect !== true ? (
        <View style={gameStyles.solutionList}>
          {game.sentencesInOrder.map((sentenceText, sentenceIndex) => (
            <Text key={sentenceIndex} style={gameStyles.orderedSentence} accessibilityLanguage="fr-FR">
              {`${sentenceIndex + 1}. ${sentenceText}`}
            </Text>
          ))}
        </View>
      ) : null}
    </>
  );
}

/**
 * «Hör und tipp!»: a name is spelled out (or a phone number dictated) and she types it. Phone numbers
 * appear only in «Herausfordernd», like the challengeOnly questions.
 */
function HoerUndTippGame({ game, onFinished }: GameProps<Extract<MiniGameContent, { type: 'hoerUndTipp' }>>) {
  const gameStyles = useGameStyles();
  const appColors = useAppColors();
  const fontScale = useFontScale();
  const playSpokenSentence = useSpokenSentencePlayer();
  const difficultyBehavior = useDifficultyBehavior();
  const [shownItems] = useState(() => questionsForDifficulty(game.items, difficultyBehavior));
  const [itemIndex, setItemIndex] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [isSolutionShown, setIsSolutionShown] = useState(false);
  const hadHelpRef = useRef(false);
  const typingItem = shownItems[itemIndex];
  if (!typingItem) return null;
  const isPhoneNumber = typingItem.answerKind === 'phoneNumber';

  function checkTypedAnswer() {
    if (!typingItem) return;
    const isTypedCorrectly = isTypedAnswerCorrect(typedText, typingItem.answer, typingItem.answerKind);
    setIsCorrect(isTypedCorrectly);
    if (!isTypedCorrectly) hadHelpRef.current = true;
    if (isTypedCorrectly && itemIndex === shownItems.length - 1) onFinished(!hadHelpRef.current);
  }

  return (
    <>
      <BodyText isMuted>{isPhoneNumber ? text.phoneNumberHint : text.spellingHint}</BodyText>
      {shownItems.length > 1 ? <Text style={gameStyles.counter}>{text.itemCounter(itemIndex + 1, shownItems.length)}</Text> : null}
      <ButtonRow>
        <ActionButton buttonLabel={germanTexts.audio.listen} iconName="volume-high" buttonSize="big" onPress={() => void playSpokenSentence(typingItem.spoken, 'normal')} />
        <ActionButton buttonLabel={germanTexts.audio.listenSlowly} iconName="hourglass-outline" onPress={() => void playSpokenSentence(typingItem.spoken, 'slow')} />
      </ButtonRow>
      <TextInput
        key={itemIndex}
        value={typedText}
        onChangeText={(changedText) => {
          setTypedText(changedText);
          if (isCorrect === false) setIsCorrect(null);
        }}
        editable={isCorrect !== true}
        keyboardType={isPhoneNumber ? 'phone-pad' : 'default'}
        autoCapitalize={isPhoneNumber ? 'none' : 'words'}
        autoCorrect={false}
        accessibilityLabel={text.typedAnswerLabel}
        placeholder={text.typedAnswerLabel}
        placeholderTextColor={appColors.mutedText}
        style={[gameStyles.typedInput, { fontSize: 22 * fontScale }, isCorrect === true && gameStyles.correctBuiltSentence]}
      />
      <BodyText isMuted>{isPhoneNumber ? text.phoneNumberDigitsHint : text.spellingCaseHint}</BodyText>
      <ButtonRow>
        <ActionButton buttonLabel={text.checkAnswer} iconName="checkmark-done" isHighlighted isDisabled={typedText.trim() === '' || isCorrect === true} onPress={checkTypedAnswer} />
        <ActionButton
          buttonLabel={text.showSolution}
          iconName="bulb-outline"
          onPress={() => {
            hadHelpRef.current = true;
            setIsSolutionShown(true);
          }}
        />
      </ButtonRow>
      <FeedbackLine isCorrect={isCorrect} />
      {isSolutionShown || isCorrect === true ? (
        <Text style={gameStyles.promptText} accessibilityLanguage="fr-FR">{`${text.solutionLabel}${typingItem.answer}`}</Text>
      ) : null}
      {isCorrect === true && itemIndex < shownItems.length - 1 ? (
        <ActionButton
          buttonLabel={germanTexts.lesson.continueButton}
          iconName="arrow-forward"
          onPress={() => {
            setItemIndex((currentIndex) => currentIndex + 1);
            setTypedText('');
            setIsCorrect(null);
            setIsSolutionShown(false);
          }}
        />
      ) : null}
    </>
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
      {game.type === 'kategorisieren' ? <KategorisierenGame key={game.id} game={game} onFinished={onFinished} /> : null}
      {game.type === 'reihenfolge' ? <ReihenfolgeGame key={game.id} game={game} onFinished={onFinished} /> : null}
      {game.type === 'hoerUndTipp' ? <HoerUndTippGame key={game.id} game={game} onFinished={onFinished} /> : null}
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
  promptText: { fontSize: 22, fontWeight: '700', color: appColors.text },
  sentenceBlock: { alignItems: 'flex-start', paddingVertical: 10 },
  sentenceBlockText: { fontSize: 19, color: appColors.primary, fontWeight: '600' },
  orderedSentence: { fontSize: 19, lineHeight: 27, color: appColors.text },
  solutionList: { gap: 4 },
  typedInput: {
    minHeight: MINIMUM_TOUCH_SIZE + 8,
    borderWidth: 2,
    borderColor: appColors.controlBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: appColors.cardBackground,
    color: appColors.text,
  },
  matchColumns: { flexDirection: 'row', gap: 10 },
  matchColumn: { flex: 1, gap: 10 },
}));
