import type { Character } from '../../characters';
import { CHARACTERS_92AH } from './92ah';
import { CHARACTERS_138AH } from './138ah';
import { CHARACTERS_300AH } from './300ah';
import { CHARACTERS_366AH } from './366ah';
import { CHARACTERS_422AH } from './422ah';
import { CHARACTERS_479AH } from './479ah';

export const CHARACTER_PACKS: Record<string, Character[]> = {
  '92ah': CHARACTERS_92AH,
  '138ah': CHARACTERS_138AH,
  '300ah': CHARACTERS_300AH,
  '366ah': CHARACTERS_366AH,
  'fall-of-caliphate': CHARACTERS_422AH,
  'eve-of-zallaqa': CHARACTERS_479AH,
};
export const BOOKMARK_YEAR_HIJRI: Record<string, number> = {
  '92ah': 92, '138ah': 138, '300ah': 300, '366ah': 366, 'fall-of-caliphate': 422, 'eve-of-zallaqa': 479,
};
