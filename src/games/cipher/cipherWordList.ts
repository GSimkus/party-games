export const CIPHER_WORD_LIST: string[] = [
  'APPLE', 'ANCHOR', 'ANGEL', 'ARROW', 'ASTRONAUT', 'AVALANCHE', 'BALLOON', 'BATTERY',
  'BEACH', 'BEAR', 'BICYCLE', 'BLANKET', 'BOMB', 'BOOK', 'BRIDGE', 'BUTTERFLY',
  'CAMERA', 'CANDLE', 'CANYON', 'CASTLE', 'CAT', 'CHAMPAGNE', 'CHEESE', 'CLOCK',
  'CLOUD', 'COFFEE', 'COMPASS', 'COOKIE', 'COWBOY', 'CROWN', 'CRYSTAL', 'DESERT',
  'DIAMOND', 'DINOSAUR', 'DOCTOR', 'DRAGON', 'DRUM', 'EAGLE', 'ECLIPSE', 'ELEPHANT',
  'ENGINE', 'FACTORY', 'FEATHER', 'FIRE', 'FIREWORKS', 'FISH', 'FLAMINGO', 'FOREST',
  'FOSSIL', 'FOUNTAIN', 'FROG', 'GALAXY', 'GARLIC', 'GHOST', 'GIANT', 'GLACIER',
  'GLOVE', 'GOLD', 'GUITAR', 'HAMMER', 'HARBOR', 'HELMET', 'HONEY', 'HORSE',
  'ICEBERG', 'ISLAND', 'JACKET', 'JELLYFISH', 'JUNGLE', 'KANGAROO', 'KEY', 'KING',
  'KITE', 'KNIGHT', 'LABORATORY', 'LADDER', 'LASER', 'LEAF', 'LEMON', 'LIBRARY',
  'LIGHTHOUSE', 'LION', 'LIZARD', 'LOCKET', 'LOCOMOTIVE', 'MAGNET', 'MAP', 'MARATHON',
  'MASK', 'MEDAL', 'METEOR', 'MICROSCOPE', 'MIRROR', 'MONSTER', 'MOON', 'MOUNTAIN',
  'MUSHROOM', 'MUSIC', 'NEEDLE', 'NEST', 'NINJA', 'NOTEBOOK', 'OCEAN', 'OCTOPUS',
  'OPERA', 'ORANGE', 'ORCHESTRA', 'OWL', 'PAINTING', 'PALACE', 'PANCAKE', 'PARACHUTE',
  'PARROT', 'PEARL', 'PENGUIN', 'PIANO', 'PILOT', 'PIRATE', 'PIZZA', 'PLANET',
  'POCKET', 'POISON', 'POLAR', 'POTATO', 'PRISON', 'PUPPET', 'PYRAMID', 'QUEEN',
  'RABBIT', 'RADAR', 'RAINBOW', 'RECORD', 'RESTAURANT', 'RHINO', 'RING', 'RIVER',
  'ROBOT', 'ROCKET', 'ROSE', 'SAILBOAT', 'SANDWICH', 'SATELLITE', 'SCALES', 'SCIENTIST',
  'SCISSORS', 'SCORPION', 'SHADOW', 'SHARK', 'SHIPWRECK', 'SHOVEL', 'SKELETON', 'SKYSCRAPER',
  'SLEEP', 'SNAKE', 'SNOWMAN', 'SOLDIER', 'SPIDER', 'SPONGE', 'STADIUM', 'STAR',
  'STATUE', 'SUBMARINE', 'SUN', 'SWORD', 'TELESCOPE', 'THEATER', 'THUNDER', 'TIGER',
  'TIME', 'TOAST', 'TOMB', 'TORCH', 'TORNADO', 'TRAIN', 'TREASURE', 'TREE',
  'TRUMPET', 'TUNNEL', 'TURTLE', 'UMBRELLA', 'UNICORN', 'VAMPIRE', 'VIOLIN', 'VOLCANO',
  'VULTURE', 'WAFFLE', 'WALL', 'WATCH', 'WATERFALL', 'WHALE', 'WHEEL', 'WINDMILL',
  'WINDOW', 'WIZARD', 'WOLF', 'WORM', 'YACHT', 'ZEBRA'
];

export function getRandomKeywords(count = 4, exclude: string[] = []): string[] {
  const pool = CIPHER_WORD_LIST.filter(w => !exclude.includes(w));
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function generateRandomCipherCode(): [number, number, number] {
  // Random permutation of 3 distinct numbers chosen from 1, 2, 3, 4
  const digits = [1, 2, 3, 4];
  const shuffled = [...digits].sort(() => Math.random() - 0.5);
  return [shuffled[0], shuffled[1], shuffled[2]];
}
