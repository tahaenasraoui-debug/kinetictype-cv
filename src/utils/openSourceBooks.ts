import type { LanguageCode } from '../types';

export interface BookChapter {
  title: string;
  text: string;
}

export interface OpenSourceBook {
  id: string;
  title: string;
  author: string;
  language: LanguageCode;
  source: string;
  chapters: BookChapter[];
}

export function normalizeBookText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const OPEN_SOURCE_BOOKS: OpenSourceBook[] = [
  {
    id: 'alice',
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    language: 'en',
    source: 'Project Gutenberg (Public Domain)',
    chapters: [
      {
        title: 'Chapter I · Down the Rabbit-Hole',
        text: normalizeBookText(
          `Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, "and what is the use of a book," thought Alice "without pictures or conversations?"`
        ),
      },
      {
        title: 'Chapter II · The Pool of Tears',
        text: normalizeBookText(
          `"Curiouser and curiouser!" cried Alice, as she was so much surprised, that for the moment she quite forgot how to speak good English. Now I am opening out like the largest telescope that ever was! Good-bye, feet! Oh, my poor little feet, I wonder who will put on your shoes and stockings for you now, dears?`
        ),
      },
      {
        title: 'Chapter V · Advice from a Caterpillar',
        text: normalizeBookText(
          `The Caterpillar and Alice looked at each other for some time in silence: at last the Caterpillar took the hookah out of its mouth, and addressed her in a languid, sleepy voice. "Who are you?" said the Caterpillar. Alice replied, rather shyly, "I hardly know, sir, just at present - at least I know who I was when I got up this morning."`
        ),
      },
    ],
  },
  {
    id: 'pride',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    language: 'en',
    source: 'Project Gutenberg (Public Domain)',
    chapters: [
      {
        title: 'Chapter I · First Impressions',
        text: normalizeBookText(
          `It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.`
        ),
      },
      {
        title: 'Chapter II · Morning Visits',
        text: normalizeBookText(
          `Mr. Bennet was among the earliest of those who waited on Mr. Bingley. He had always intended to visit him, though to the last always assuring his wife that he should not go; and till the evening after the visit was paid she had no knowledge of it.`
        ),
      },
      {
        title: 'Chapter III · The Assembly',
        text: normalizeBookText(
          `Elizabeth Bennet had been obliged, by the scarcity of gentlemen, to sit down for two dances; and during part of that time, Mr. Darcy had been standing near enough for her to hear a conversation between him and Mr. Bingley, who came from the dance for a few minutes, to press his friend to join it.`
        ),
      },
    ],
  },
  {
    id: 'frankenstein',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    language: 'en',
    source: 'Project Gutenberg (Public Domain)',
    chapters: [
      {
        title: 'Letter I · St. Petersburgh',
        text: normalizeBookText(
          `You will rejoice to hear that no disaster has accompanied the commencement of an enterprise which you have regarded with such evil forebodings. I arrived here yesterday, and my first task is to assure my dear sister of my welfare and increasing confidence in the success of my undertaking.`
        ),
      },
      {
        title: 'Chapter IV · The Workshop',
        text: normalizeBookText(
          `No one can conceive the variety of feelings which bore me onwards, like a hurricane, in the first enthusiasm of success. Life and death appeared to me ideal bounds, which I should first break through, and pour a torrent of light into our dark world.`
        ),
      },
      {
        title: 'Chapter V · A Dreary Night',
        text: normalizeBookText(
          `It was on a dreary night of November that I beheld the accomplishment of my toils. With an anxiety that almost amounted to agony, I collected the instruments of life around me, that I might infuse a spark of being into the lifeless thing that lay at my feet.`
        ),
      },
    ],
  },
  {
    id: 'art-of-war',
    title: 'The Art of War',
    author: 'Sun Tzu (trans. Lionel Giles)',
    language: 'en',
    source: 'Project Gutenberg (Public Domain)',
    chapters: [
      {
        title: 'I · Laying Plans',
        text: normalizeBookText(
          `The art of war is of vital importance to the State. It is a matter of life and death, a road either to safety or to ruin. Hence it is a subject of inquiry which can on no account be neglected. All warfare is based on deception. Hence, when we are able to attack, we must seem unable.`
        ),
      },
      {
        title: 'III · Attack by Stratagem',
        text: normalizeBookText(
          `Hence to fight and conquer in all your battles is not supreme excellence; supreme excellence consists in breaking the enemy's resistance without fighting. If you know the enemy and know yourself, you need not fear the result of a hundred battles.`
        ),
      },
      {
        title: 'VI · Weak Points and Strong',
        text: normalizeBookText(
          `Whoever is first in the field and awaits the coming of the enemy, will be fresh for the fight; whoever is second in the field and has to hasten to battle will arrive exhausted. Let your plans be dark and impenetrable as night, and when you move, fall like a thunderbolt.`
        ),
      },
    ],
  },
  {
    id: 'candide',
    title: 'Candide',
    author: 'Voltaire',
    language: 'fr',
    source: 'Project Gutenberg (Domaine public)',
    chapters: [
      {
        title: 'Chapitre I · Westphalie',
        text: normalizeBookText(
          `Il y avait en Westphalie, dans le chateau de monsieur le baron de Thunder-ten-tronckh, un jeune garcon a qui la nature avait donne les moeurs les plus douces. Sa physionomie annoncait son ame. Il avait le jugement assez droit, avec l'esprit le plus simple.`
        ),
      },
      {
        title: 'Chapitre XXX · Conclusion',
        text: normalizeBookText(
          `Je sais aussi, dit Candide, qu'il faut cultiver notre jardin. Vous avez raison, dit Pangloss; car quand l'homme fut mis dans le jardin d'Eden, il y fut mis pour qu'il travaillat, ce qui prouve que l'homme n'est pas ne pour le repos.`
        ),
      },
    ],
  },
  {
    id: 'quijote',
    title: 'Don Quijote de la Mancha',
    author: 'Miguel de Cervantes',
    language: 'es',
    source: 'Project Gutenberg (Dominio publico)',
    chapters: [
      {
        title: 'Capitulo I · De la Mancha',
        text: normalizeBookText(
          `En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivia un hidalgo de los de lanza en astillero, adarga antigua, rocin flaco y galgo corredor. Una olla de algo mas vaca que carnero ocupaba el resto de su hacienda.`
        ),
      },
      {
        title: 'Capitulo VIII · Los Molinos',
        text: normalizeBookText(
          `En esto descubrieron treinta o cuarenta molinos de viento que hay en aquel campo, y asi como don Quijote los vio, dijo a su escudero: La ventura va guiando nuestras cosas mejor de lo que acertaramos a desear, porque ves alli, amigo Sancho Panza, treinta desaforados gigantes.`
        ),
      },
    ],
  },
  {
    id: 'verwandlung',
    title: 'Die Verwandlung',
    author: 'Franz Kafka',
    language: 'de',
    source: 'Project Gutenberg (Gemeinfrei)',
    chapters: [
      {
        title: 'Kapitel I · Der Morgen',
        text: normalizeBookText(
          `Als Gregor Samsa eines Morgens aus unruhigen Traeumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt. Er lag auf seinem panzerartig harten Ruecken und sah, wenn er den Kopf ein wenig hob, seinen gewoelbten, braunen Bauch.`
        ),
      },
      {
        title: 'Kapitel II · Das Zimmer',
        text: normalizeBookText(
          `Erst gegen Abend erwachte Gregor aus seinem tiefen ohnmachtsaehnlichen Schlaf. Er waere gewiss nicht viel spaeter auch ohne Stoerung aufgewacht, denn er fuehlte sich genuegend ausgeruht und ausgeschlafen.`
        ),
      },
    ],
  },
];

export function getBookById(bookId?: string): OpenSourceBook {
  return OPEN_SOURCE_BOOKS.find((b) => b.id === bookId) ?? OPEN_SOURCE_BOOKS[0];
}

export function getBookChapter(
  bookId?: string,
  chapterIndex = 0
): { book: OpenSourceBook; chapterIndex: number; chapter: BookChapter } {
  const book = getBookById(bookId);
  const clamped = Math.max(0, Math.min(book.chapters.length - 1, Math.floor(chapterIndex)));
  return {
    book,
    chapterIndex: clamped,
    chapter: book.chapters[clamped],
  };
}
