/** Hindi to casual Roman spelling ("Hinglish"): "आप कैसे हैं" -> "aap kaise hain". Beta quality. */

const WORDS: Record<string, string> = {
  है: 'hai',
  हैं: 'hain',
  हूँ: 'hoon',
  हूं: 'hoon',
  में: 'mein',
  मैं: 'main',
  नहीं: 'nahi',
  नही: 'nahi',
  यह: 'yeh',
  ये: 'ye',
  वह: 'woh',
  वो: 'wo',
  और: 'aur',
  क्या: 'kya',
  क्यों: 'kyon',
  यहाँ: 'yahan',
  यहां: 'yahan',
  वहाँ: 'wahan',
  वहां: 'wahan',
  कहाँ: 'kahan',
  कहां: 'kahan',
  हाँ: 'haan',
  हां: 'haan',
  पाँच: 'paanch',
  पांच: 'paanch',
  रुपये: 'rupaye',
  रुपए: 'rupaye',
};

const CONSONANTS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ञ: 'n',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
  ळ: 'l',
};
const WITH_DOT: Record<string, string> = {
  क: 'q',
  ख: 'kh',
  ग: 'g',
  ज: 'z',
  ड: 'd',
  ढ: 'dh',
  फ: 'f',
  य: 'y',
};
const VOWELS: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'ee',
  उ: 'u',
  ऊ: 'oo',
  ऋ: 'ri',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  ऑ: 'o',
  ऍ: 'e',
};
const SIGNS: Record<string, string> = {
  'ा': 'aa',
  'ि': 'i',
  'ी': 'ee',
  'ु': 'u',
  'ू': 'oo',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॉ': 'o',
  'ॅ': 'e',
};
const NUKTA = '़';
const VIRAMA = '्';
const NASAL = /[ंँ]/;

/** One consonant cluster and its vowel. `inherent` marks an unwritten "a", which may be silent. */
type Syllable = { onset: string; vowel: string; inherent: boolean; nasal: boolean };

function romanWord(word: string): string {
  if (WORDS[word]) return WORDS[word];
  const letters = [...word.normalize('NFD')];
  const parts: Syllable[] = [];
  let onset = '';
  for (let i = 0; i < letters.length; i++) {
    const letter = letters[i];
    if (CONSONANTS[letter]) {
      let sound = CONSONANTS[letter];
      if (letters[i + 1] === NUKTA) {
        sound = WITH_DOT[letter] ?? sound;
        i++;
      }
      onset += sound;
      const next = letters[i + 1];
      if (next === VIRAMA) {
        i++;
      } else if (SIGNS[next]) {
        parts.push({ onset, vowel: SIGNS[next], inherent: false, nasal: false });
        onset = '';
        i++;
      } else {
        parts.push({ onset, vowel: 'a', inherent: true, nasal: false });
        onset = '';
      }
    } else if (VOWELS[letter]) {
      parts.push({ onset, vowel: VOWELS[letter], inherent: false, nasal: false });
      onset = '';
    } else if (NASAL.test(letter) && parts.length) {
      parts[parts.length - 1].nasal = true;
    }
  }

  // The unwritten "a" is silent at the end of a word, and between two sounded syllables.
  for (let i = parts.length - 1; i > 0; i--) {
    const part = parts[i];
    if (!part.inherent || part.nasal) continue;
    const last = i === parts.length - 1;
    const between =
      !last && parts[i - 1].vowel !== '' && parts[i + 1].vowel !== '' && part.onset !== '';
    if (last || between) part.vowel = '';
  }

  const sounded = parts.filter((part) => part.vowel).length;
  return (
    parts
      .map((part, index) => {
        let vowel = part.vowel;
        const last = index === parts.length - 1;
        // Casual spelling keeps long vowels double only in short words: "naam", but "kitna".
        if (vowel === 'aa' && part.onset && (last || sounded > 1)) vowel = 'a';
        if (vowel === 'ee' && (last || sounded > 1)) vowel = 'i';
        if (vowel === 'oo' && sounded > 1) vowel = 'u';
        return part.onset + vowel + (part.nasal ? 'n' : '');
      })
      .join('') + onset
  );
}

export function toRoman(hindi: string): string {
  return hindi
    .replace(/[\u0900-\u0963\u0970-\u097F]+/g, (word) => romanWord(word.normalize('NFC')))
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/।/g, '.');
}
