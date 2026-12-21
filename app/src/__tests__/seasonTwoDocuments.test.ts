import { CONTENT_SCHEMA_VERSION, lessonSchema, readingDocumentSchema, schreibenSchema, type DocumentSegment } from '@franzoesisch/content-schema';
import {
  groupColumnBlocks,
  isPlaceAndDateLine,
  isTipLabel,
  isWarningLabel,
  joinWrappedLines,
  lineText,
  signatureLineIndex,
  splitCheckmarkLine,
  splitLabeledLine,
  splitNumberedStep,
  tableColumnWeights,
} from '../lesson/documentLayout';

/** «Matin : [brouillard] dans la vallée» → segments, a word in brackets is a tappable glossary word. */
function line(markedText: string): DocumentSegment[] {
  return markedText
    .split(/(\[[^\]]+\])/)
    .filter((part) => part !== '')
    .map((part) => (part.startsWith('[') ? { text: part.slice(1, -1), glossaryId: part.slice(1, -1) } : { text: part }));
}

const texts = (segmentsList: readonly (readonly DocumentSegment[])[]) => segmentsList.map((segments) => lineText(segments));

describe('season 2 documents: «Label : text» lines (weather forecast, recipe, info panel, invitation)', () => {
  it('splits a short label from its value, also when the label is a tappable word', () => {
    const weatherLine = splitLabeledLine(line('Matin : [brouillard] dans la vallée de la Saône, puis [éclaircies].'));
    expect(weatherLine && lineText(weatherLine.labelSegments)).toBe('Matin');
    expect(weatherLine && lineText(weatherLine.valueSegments)).toBe('brouillard dans la vallée de la Saône, puis éclaircies.');
    expect(weatherLine?.valueSegments[0]).toEqual({ text: 'brouillard', glossaryId: 'brouillard' });

    const windLine = splitLabeledLine(line('[Vent] : faible.'));
    expect(windLine?.labelSegments).toEqual([{ text: 'Vent', glossaryId: 'Vent' }]);
    expect(windLine && lineText(windLine.valueSegments)).toBe('faible.');

    expect(splitLabeledLine(line('Lundi 28 : arrivée de la pluie.'))?.labelSegments).toEqual([{ text: 'Lundi 28' }]);
    expect(splitLabeledLine(line('À voir : la place du Tilleul.'))?.labelSegments).toEqual([{ text: 'À voir' }]);
  });

  it('leaves sentences alone: a long beginning, a bracket, a colon at the end of a line, a clock time', () => {
    expect(splitLabeledLine(line("Merci de lui ouvrir [la porte de l'immeuble] (code : 4721B)."))).toBeNull();
    expect(splitLabeledLine(line('Au XVe siècle, Pérouges était un centre important du [tissage] :'))).toBeNull();
    expect(splitLabeledLine(line('On prend le train de 11:02.'))).toBeNull();
    expect(splitLabeledLine(line('Bonjour à tous !'))).toBeNull();
  });

  it('recognises the warning of a forecast and the tip of a recipe', () => {
    expect(isWarningLabel(line('Attention'))).toBe(true);
    expect(isWarningLabel(line('Matin'))).toBe(false);
    expect(isTipLabel(line('Astuce'))).toBe(true);
    expect(isTipLabel(line('Pour la crème'))).toBe(false);
  });
});

describe('season 2 documents: recipe steps and price list ticks', () => {
  it('turns «1. [Battez] les œufs» into step 1 with the tappable word kept', () => {
    expect(splitNumberedStep(line('1. [Battez] les œufs avec le sucre.'))).toEqual({
      stepNumber: 1,
      stepSegments: [{ text: 'Battez', glossaryId: 'Battez' }, { text: ' les œufs avec le sucre.' }],
    });
    expect(splitNumberedStep(line('12. Servez.'))?.stepNumber).toBe(12);
    expect(splitNumberedStep(line('Pour 8 personnes.'))).toBeNull();
    expect(splitNumberedStep(line('1792 : la Révolution'))).toBeNull();
  });

  it('turns «✓ …» into an included service without the tick', () => {
    expect(splitCheckmarkLine(line('✓ Numéro de suivi inclus'))).toEqual([{ text: 'Numéro de suivi inclus' }]);
    expect(splitCheckmarkLine(line('✓ [Assurance incluse] (Colissimo)'))).toEqual([{ text: 'Assurance incluse', glossaryId: 'Assurance incluse' }, { text: ' (Colissimo)' }]);
    expect(splitCheckmarkLine(line('Emballages en vente'))).toBeNull();
  });
});

describe('season 2 documents: columns of the price list and the «état des lieux»', () => {
  it('groups the La Poste price list into one table with its header, and keeps the other lines', () => {
    const priceListBlocks = groupColumnBlocks([
      line('[Poids]            Colissimo (4–5 jours)   Chronopost (2 jours)'),
      line("[jusqu'à] 1 kg     18 €                    45 €"),
      line("[jusqu'à] 2 kg     24 €                    55 €"),
      [],
      line('✓ Numéro de suivi inclus'),
    ]);
    expect(priceListBlocks.map((columnBlock) => columnBlock.kind)).toEqual(['table', 'line', 'line']);
    const priceTable = priceListBlocks[0];
    if (priceTable?.kind !== 'table') throw new Error('table expected');
    expect(texts(priceTable.headerCells)).toEqual(['Poids', 'Colissimo (4–5 jours)', 'Chronopost (2 jours)']);
    expect(priceTable.rows.map((rowCells) => texts(rowCells))).toEqual([
      ["jusqu'à 1 kg", '18 €', '45 €'],
      ["jusqu'à 2 kg", '24 €', '55 €'],
    ]);
    expect(priceTable.rows[0]?.[0]?.[0]).toEqual({ text: "jusqu'à", glossaryId: "jusqu'à" });
  });

  it('keeps two columns as a pair and a table of rooms as a table (Ep. 12)', () => {
    const reportBlocks = groupColumnBlocks([
      line('Locataire : Katrin WEBER        Propriétaire : Pierre GARNIER'),
      line('[Pièce]            État            Observations'),
      line('Entrée           Bon état        —'),
      line('Salon            Bon état        Petite tache sur le canapé ([non retenue])'),
      line('Signatures : K. Weber      P. Garnier'),
    ]);
    expect(reportBlocks.map((columnBlock) => columnBlock.kind)).toEqual(['pair', 'table', 'pair']);
    const roomTable = reportBlocks[1];
    if (roomTable?.kind !== 'table') throw new Error('table expected');
    expect(roomTable.rows.map((rowCells) => texts(rowCells))).toEqual([
      ['Entrée', 'Bon état', '—'],
      ['Salon', 'Bon état', 'Petite tache sur le canapé (non retenue)'],
    ]);
  });
});

describe('season 2 documents: lines wrapped by hand in the script', () => {
  const blank: DocumentSegment[] = [];

  it('joins a line that continues the sentence in lower case (info panel Ep. 9, medicine package Ep. 4)', () => {
    const joinedLines = joinWrappedLines(
      [
        line("Beaucoup d'habitants sont partis travailler à Lyon,"),
        line('et le village a failli disparaître.'),
        line('Matin et soir : 1 pastille à laisser fondre dans la bouche,'),
        line('toutes les 2 heures si nécessaire.'),
      ],
      { joinWholeParagraphs: false },
    );
    expect(texts(joinedLines)).toEqual([
      "Beaucoup d'habitants sont partis travailler à Lyon, et le village a failli disparaître.",
      'Matin et soir : 1 pastille à laisser fondre dans la bouche, toutes les 2 heures si nécessaire.',
    ]);
  });

  it('keeps greetings, signatures, sentences, names with a note in brackets, columns and list items on their own line (Ep. 2, 7, 8)', () => {
    const cardLines = [
      line('Bonjour Madame Weber,'),
      line('Le technicien, Karim Benali, passera demain.'),
      line('il apportera la pièce.'),
      line('Bises,'),
      line('Claire'),
      line('SAINT-MARCELLIN (Isère)'),
      line('lait de vache — 3,80 € pièce'),
      line('Poids            Colissimo'),
      line('jusqu\'à 1 kg     18 €'),
      line('- du beurre'),
      line('- des œufs'),
    ];
    expect(texts(joinWrappedLines(cardLines, { joinWholeParagraphs: false }))).toEqual(texts(cardLines));
  });

  it('turns a newspaper article into one paragraph per block, keeping the tappable words (Ep. 10)', () => {
    const joinedLines = joinWrappedLines(
      [
        line('LYON — 3 mai 1978'),
        blank,
        line('LE MÉTRO EST ARRIVÉ !'),
        blank,
        line('Hier, les Lyonnais ont découvert leur métro. Dès 6 heures du matin,'),
        line('[des centaines de curieux] attendaient devant les stations Perrache,'),
        line('Bellecour et Hôtel de Ville.'),
        line('Les nouvelles lignes A et B [relient] le centre aux quartiers de l\'est.'),
      ],
      { joinWholeParagraphs: true },
    );
    expect(texts(joinedLines)).toEqual([
      'LYON — 3 mai 1978',
      '',
      'LE MÉTRO EST ARRIVÉ !',
      '',
      "Hier, les Lyonnais ont découvert leur métro. Dès 6 heures du matin, des centaines de curieux attendaient devant les stations Perrache, Bellecour et Hôtel de Ville. Les nouvelles lignes A et B relient le centre aux quartiers de l'est.",
    ]);
    expect(joinedLines[4]?.filter((segment) => segment.glossaryId).map((segment) => segment.glossaryId)).toEqual(['des centaines de curieux', 'relient']);
  });
});

describe('season 2 documents: table column widths', () => {
  function tableOf(scriptLines: string[]) {
    const [tableBlock] = groupColumnBlocks(scriptLines.map((scriptLine) => line(scriptLine)));
    if (tableBlock?.kind !== 'table') throw new Error('table expected');
    return tableBlock;
  }

  it('gives the observations of the état des lieux the widest column, so no word is cut in the middle (Ep. 12)', () => {
    const roomTable = tableOf([
      'Pièce            État            Observations',
      'Entrée           Bon état        —',
      'Cuisine          Très bon état   Four et réfrigérateur propres',
      'Salon            Bon état        Petite tache sur le canapé (sans retenue)',
      'Chambre          Très bon état   —',
      'Salle de bains   Bon état        —',
    ]);
    const [roomWeight = 0, stateWeight = 0, observationsWeight = 0] = tableColumnWeights(roomTable.headerCells, roomTable.rows);
    const totalWeight = roomWeight + stateWeight + observationsWeight;
    expect(observationsWeight).toBeGreaterThan(roomWeight);
    expect(observationsWeight).toBeGreaterThan(stateWeight);
    // «réfrigérateur» (13 letters) needs far more than the third of the width that equal columns gave it.
    expect(observationsWeight / totalWeight).toBeGreaterThan(0.45);
  });

  it('keeps every column wide enough for its longest word in the La Poste price list (Ep. 11)', () => {
    const priceTable = tableOf([
      'Poids            Colissimo (4–5 jours)   Chronopost (2 jours)',
      "jusqu'à 1 kg     18 €                    45 €",
      "jusqu'à 10 kg    55 €                    95 €",
    ]);
    const columnWeights = tableColumnWeights(priceTable.headerCells, priceTable.rows);
    expect(columnWeights).toHaveLength(3);
    for (const columnWeight of columnWeights) expect(columnWeight).toBeGreaterThanOrEqual('Chronopost'.length * 0.7);
  });
});

describe('season 2 documents: handwritten card', () => {
  it('finds the place and date (top right) and the signature (last line that is not empty)', () => {
    expect(isPlaceAndDateLine(line('Saint-Jean-de-Luz, le 18 juillet 1978'))).toBe(true);
    expect(isPlaceAndDateLine(line('Lyon, le 1er janvier 2027'))).toBe(true);
    expect(isPlaceAndDateLine(line('Chère Maman,'))).toBe(false);
    expect(signatureLineIndex([line('Chère Maman,'), line('Gros bisous,'), line('Ta Claire'), []])).toBe(2);
    expect(signatureLineIndex([[]])).toBe(-1);
  });
});

describe('content from a newer app version never blocks an update (APK 1.3.0)', () => {
  const minimalDocument = { titleGerman: 'Titel', introGerman: 'Intro', documentLines: [[{ text: 'Bonjour' }]], glossary: [] };

  it('shows an unknown document type as a notice', () => {
    expect(readingDocumentSchema.parse({ ...minimalDocument, documentType: 'trainTicket' }).documentType).toBe('notice');
    expect(readingDocumentSchema.parse({ ...minimalDocument, documentType: 'groupChat' }).documentType).toBe('groupChat');
  });

  it('writes an unknown writing form as a plain message', () => {
    const schreiben = { id: 'test', titleGerman: 'Titel', taskGerman: 'Schreib', modelAnswers: ['Salut'], helpBlocks: [] };
    expect(schreibenSchema.parse({ ...schreiben, form: { kind: 'shoppingList', items: [] } }).form).toBeUndefined();
    expect(schreibenSchema.parse({ ...schreiben, form: { kind: 'diary' } }).form).toEqual({ kind: 'diary' });
  });

  it('is content schema version 5', () => {
    expect(CONTENT_SCHEMA_VERSION).toBe(5);
    expect(lessonSchema.shape.schemaVersion.value).toBe(5);
  });
});
