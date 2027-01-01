import { SketchStroke } from '../../types/sketch';

type Poly = [number, number][];

interface DoodleAnchors {
  top?: [number, number];   // Where a hat / crown sits
  eyes?: [number, number];  // Where sunglasses / glasses sit
  neck?: [number, number];  // Where a scarf / tie sits
  torso?: [number, number]; // Where a suit / cape / shirt sits
  feet?: [number, number];  // Where boots / shoes sit
  hand?: [number, number];  // Where a held prop attaches
  ride?: [number, number];  // Where a rider sits on top
}

export type WearSlot = 'top' | 'eyes' | 'neck' | 'torso' | 'feet';

interface DoodleDef {
  keywords: string[];
  color: string;
  polys: Poly[];
  anchors?: DoodleAnchors;
  wearSlot?: WearSlot;
}

function circlePoly(cx: number, cy: number, r: number, segs = 14): Poly {
  const pts: Poly = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function arcPoly(cx: number, cy: number, r: number, start: number, end: number, segs = 10): Poly {
  const pts: Poly = [];
  for (let i = 0; i <= segs; i++) {
    const a = start + (i / segs) * (end - start);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/**
 * Compact procedural vector doodles in normalized [0..1] box coordinates.
 * Used by the free Local AI bot so its drawings look recognizable with 0 KB ML download.
 */
const DOODLES: Record<string, DoodleDef> = {
  shark: {
    keywords: ['shark', 'dolphin', 'jaws'],
    color: '#2b5b6c',
    anchors: { top: [0.46, 0.34], hand: [0.24, 0.6], ride: [0.48, 0.34] },
    polys: [
      [[0.12, 0.56], [0.28, 0.36], [0.58, 0.36], [0.78, 0.5], [0.62, 0.68], [0.25, 0.68], [0.12, 0.56]],
      [[0.42, 0.36], [0.5, 0.14], [0.6, 0.36]], // dorsal fin
      [[0.78, 0.5], [0.92, 0.34], [0.87, 0.52], [0.92, 0.68], [0.78, 0.5]], // tail
      [[0.26, 0.58], [0.36, 0.61], [0.46, 0.57]], // mouth
      circlePoly(0.28, 0.48, 0.028, 8)
    ]
  },
  whale: {
    keywords: ['whale', 'orca', 'beluga'],
    color: '#2b5b6c',
    anchors: { top: [0.42, 0.3], eyes: [0.26, 0.48], hand: [0.2, 0.62], ride: [0.46, 0.3] },
    polys: [
      [[0.12, 0.56], [0.22, 0.32], [0.56, 0.3], [0.78, 0.5], [0.7, 0.7], [0.22, 0.7], [0.12, 0.56]],
      [[0.78, 0.5], [0.92, 0.32], [0.86, 0.52], [0.92, 0.7], [0.78, 0.5]], // tail fluke
      [[0.18, 0.62], [0.42, 0.64]], // smile
      circlePoly(0.28, 0.48, 0.03, 8), // eye
      [[0.44, 0.3], [0.4, 0.16], [0.34, 0.2]], // spout left
      [[0.44, 0.3], [0.48, 0.16], [0.54, 0.2]] // spout right
    ]
  },
  hat: {
    keywords: ['hat', 'cap', 'fedora', 'sombrero', 'beanie', 'beret'],
    color: '#1f2022',
    wearSlot: 'top',
    polys: [
      [[0.12, 0.74], [0.88, 0.74]], // brim
      [[0.26, 0.74], [0.3, 0.24], [0.7, 0.24], [0.74, 0.74]], // tall crown
      [[0.28, 0.6], [0.72, 0.6]] // hatband
    ]
  },
  sunglasses: {
    keywords: ['sunglasses', 'shades', 'glasses', 'goggles'],
    color: '#1f2022',
    wearSlot: 'eyes',
    polys: [
      [[0.14, 0.38], [0.46, 0.38], [0.42, 0.62], [0.18, 0.62], [0.14, 0.38]],
      [[0.54, 0.38], [0.86, 0.38], [0.82, 0.62], [0.58, 0.62], [0.54, 0.38]],
      [[0.46, 0.44], [0.54, 0.44]],
      [[0.06, 0.42], [0.14, 0.42]],
      [[0.86, 0.42], [0.94, 0.42]]
    ]
  },
  scarf: {
    keywords: ['scarf', 'tie', 'bowtie', 'necklace'],
    color: '#c83e2b',
    wearSlot: 'neck',
    polys: [
      [[0.18, 0.36], [0.82, 0.36], [0.8, 0.54], [0.2, 0.54], [0.18, 0.36]],
      [[0.62, 0.54], [0.74, 0.54], [0.76, 0.88], [0.64, 0.86], [0.62, 0.54]]
    ]
  },
  suit: {
    keywords: ['suit', 'jacket', 'coat', 'shirt', 'vest', 'apron'],
    color: '#2b5b6c',
    wearSlot: 'torso',
    polys: [
      [[0.22, 0.2], [0.78, 0.2], [0.86, 0.84], [0.14, 0.84], [0.22, 0.2]],
      [[0.38, 0.2], [0.5, 0.58], [0.62, 0.2]],
      [[0.5, 0.58], [0.5, 0.84]]
    ]
  },
  boots: {
    keywords: ['boots', 'shoes', 'sneakers', 'socks'],
    color: '#5c3d28',
    wearSlot: 'feet',
    polys: [
      [[0.16, 0.24], [0.34, 0.24], [0.34, 0.68], [0.46, 0.72], [0.46, 0.84], [0.16, 0.84], [0.16, 0.24]],
      [[0.56, 0.24], [0.74, 0.24], [0.74, 0.68], [0.86, 0.72], [0.86, 0.84], [0.56, 0.84], [0.56, 0.24]]
    ]
  },
  fish: {
    keywords: ['fish', 'salmon', 'goldfish', 'fishbowl', 'tuna'],
    color: '#3f7e7d',
    polys: [
      [[0.18, 0.5], [0.35, 0.3], [0.62, 0.32], [0.74, 0.5], [0.62, 0.68], [0.35, 0.7], [0.18, 0.5]],
      [[0.74, 0.5], [0.92, 0.3], [0.92, 0.7], [0.74, 0.5]],
      circlePoly(0.32, 0.45, 0.03, 8),
      [[0.45, 0.36], [0.49, 0.5], [0.45, 0.64]]
    ]
  },
  cat: {
    keywords: ['cat', 'kitten', 'lion', 'tiger', 'bear', 'dog', 'puppy', 'raccoon', 'squirrel', 'monkey'],
    color: '#1f2022',
    anchors: { top: [0.5, 0.26], eyes: [0.5, 0.5], neck: [0.5, 0.8], hand: [0.82, 0.58], ride: [0.5, 0.26] },
    polys: [
      circlePoly(0.5, 0.54, 0.28, 16),
      [[0.28, 0.36], [0.24, 0.14], [0.42, 0.28]], // left ear
      [[0.72, 0.36], [0.76, 0.14], [0.58, 0.28]], // right ear
      circlePoly(0.4, 0.5, 0.03, 8),
      circlePoly(0.6, 0.5, 0.03, 8),
      [[0.47, 0.58], [0.53, 0.58], [0.5, 0.63], [0.47, 0.58]],
      [[0.14, 0.56], [0.34, 0.58]],
      [[0.14, 0.66], [0.34, 0.63]],
      [[0.86, 0.56], [0.66, 0.58]],
      [[0.86, 0.66], [0.66, 0.63]]
    ]
  },
  bicycle: {
    keywords: ['bicycle', 'bike', 'unicycle', 'cycle', 'skateboard', 'scooter'],
    color: '#c83e2b',
    anchors: { ride: [0.48, 0.34] },
    polys: [
      circlePoly(0.24, 0.66, 0.18, 14),
      circlePoly(0.76, 0.66, 0.18, 14),
      [[0.24, 0.66], [0.44, 0.42], [0.68, 0.42], [0.5, 0.66], [0.24, 0.66]],
      [[0.44, 0.42], [0.5, 0.66]],
      [[0.68, 0.42], [0.76, 0.66]],
      [[0.36, 0.36], [0.5, 0.36]], // seat
      [[0.64, 0.3], [0.74, 0.3], [0.68, 0.42]] // handlebar
    ]
  },
  rocket: {
    keywords: ['rocket', 'spaceship', 'mars', 'astronaut', 'comet', 'ufo', 'alien'],
    color: '#c83e2b',
    polys: [
      [[0.5, 0.1], [0.66, 0.34], [0.66, 0.72], [0.34, 0.72], [0.34, 0.34], [0.5, 0.1]],
      [[0.34, 0.54], [0.18, 0.78], [0.34, 0.72]],
      [[0.66, 0.54], [0.82, 0.78], [0.66, 0.72]],
      circlePoly(0.5, 0.42, 0.08, 10),
      [[0.38, 0.72], [0.44, 0.9], [0.5, 0.78], [0.56, 0.9], [0.62, 0.72]]
    ]
  },
  pizza: {
    keywords: ['pizza', 'taco', 'pie', 'cheese', 'slice', 'sandwich', 'cake', 'cupcake'],
    color: '#d9a441',
    polys: [
      [[0.5, 0.16], [0.82, 0.78], [0.18, 0.78], [0.5, 0.16]],
      [[0.18, 0.78], [0.22, 0.86], [0.78, 0.86], [0.82, 0.78]],
      circlePoly(0.46, 0.52, 0.055, 8),
      circlePoly(0.6, 0.65, 0.055, 8),
      circlePoly(0.36, 0.68, 0.05, 8)
    ]
  },
  ghost: {
    keywords: ['ghost', 'spooky', 'haunted', 'spirit', 'mummy', 'zombie', 'vampire', 'skeleton'],
    color: '#2b5b6c',
    polys: [
      [
        [0.24, 0.82], [0.24, 0.4], ...arcPoly(0.5, 0.4, 0.26, Math.PI, 0, 10),
        [0.76, 0.82], [0.66, 0.72], [0.56, 0.84], [0.46, 0.72], [0.36, 0.84], [0.24, 0.82]
      ],
      circlePoly(0.4, 0.42, 0.045, 8),
      circlePoly(0.6, 0.42, 0.045, 8),
      circlePoly(0.5, 0.56, 0.05, 8)
    ]
  },
  house: {
    keywords: ['house', 'home', 'bank', 'igloo', 'castle', 'shop', 'fridge', 'mailbox', 'vending'],
    color: '#5c3d28',
    polys: [
      [[0.16, 0.48], [0.5, 0.16], [0.84, 0.48], [0.16, 0.48]],
      [[0.22, 0.48], [0.22, 0.86], [0.78, 0.86], [0.78, 0.48]],
      [[0.42, 0.86], [0.42, 0.62], [0.58, 0.62], [0.58, 0.86]],
      [[0.28, 0.56], [0.38, 0.56], [0.38, 0.66], [0.28, 0.66], [0.28, 0.56]]
    ]
  },
  crown: {
    keywords: ['crown', 'king', 'queen', 'royal', 'prince', 'trophy', 'wizard'],
    color: '#d9a441',
    wearSlot: 'top',
    polys: [
      [[0.18, 0.76], [0.14, 0.34], [0.36, 0.56], [0.5, 0.24], [0.64, 0.56], [0.86, 0.34], [0.82, 0.76], [0.18, 0.76]],
      [[0.18, 0.66], [0.82, 0.66]],
      circlePoly(0.5, 0.2, 0.035, 8)
    ]
  },
  clock: {
    keywords: ['clock', 'watch', 'alarm', 'time', 'timer', 'audit'],
    color: '#1f2022',
    polys: [
      circlePoly(0.5, 0.54, 0.32, 16),
      [[0.5, 0.54], [0.5, 0.32]],
      [[0.5, 0.54], [0.68, 0.58]],
      [[0.22, 0.26], [0.34, 0.18]],
      [[0.78, 0.26], [0.66, 0.18]]
    ]
  },
  volcano: {
    keywords: ['volcano', 'mountain', 'eruption', 'cliff', 'fire', 'campfire', 'dragon'],
    color: '#c96a42',
    polys: [
      [[0.12, 0.86], [0.38, 0.34], [0.62, 0.34], [0.88, 0.86], [0.12, 0.86]],
      [[0.4, 0.34], [0.46, 0.18], [0.54, 0.14], [0.6, 0.26], [0.66, 0.18]],
      [[0.4, 0.38], [0.5, 0.56], [0.6, 0.38]]
    ]
  },
  tree: {
    keywords: ['tree', 'forest', 'palm', 'cactus', 'flower', 'broccoli', 'mushroom', 'plant'],
    color: '#2e6f56',
    polys: [
      [[0.44, 0.88], [0.44, 0.56], [0.56, 0.56], [0.56, 0.88], [0.44, 0.88]],
      circlePoly(0.5, 0.38, 0.24, 14),
      circlePoly(0.32, 0.44, 0.14, 10),
      circlePoly(0.68, 0.44, 0.14, 10)
    ]
  },
  robot: {
    keywords: ['robot', 'bot', 'android', 'cyborg', 'toaster', 'machine', 'microwave', 'phone', 'smartphone'],
    color: '#2b5b6c',
    polys: [
      [[0.26, 0.28], [0.74, 0.28], [0.74, 0.72], [0.26, 0.72], [0.26, 0.28]],
      [[0.5, 0.28], [0.5, 0.12]],
      circlePoly(0.5, 0.1, 0.04, 8),
      [[0.36, 0.42], [0.44, 0.42], [0.44, 0.5], [0.36, 0.5], [0.36, 0.42]],
      [[0.56, 0.42], [0.64, 0.42], [0.64, 0.5], [0.56, 0.5], [0.56, 0.42]],
      [[0.36, 0.6], [0.64, 0.6]],
      [[0.14, 0.44], [0.26, 0.44]],
      [[0.74, 0.44], [0.86, 0.44]]
    ]
  },
  sun: {
    keywords: ['sun', 'sunny', 'sunglasses', 'light', 'bright', 'disco', 'star', 'moon'],
    color: '#d9a441',
    polys: [
      circlePoly(0.5, 0.5, 0.2, 14),
      [[0.5, 0.12], [0.5, 0.24]],
      [[0.5, 0.76], [0.5, 0.88]],
      [[0.12, 0.5], [0.24, 0.5]],
      [[0.76, 0.5], [0.88, 0.5]],
      [[0.24, 0.24], [0.32, 0.32]],
      [[0.68, 0.68], [0.76, 0.76]],
      [[0.76, 0.24], [0.68, 0.32]],
      [[0.32, 0.68], [0.24, 0.76]]
    ]
  },
  car: {
    keywords: ['car', 'truck', 'bus', 'cart', 'forklift', 'crane', 'traffic', 'wheels'],
    color: '#c83e2b',
    polys: [
      [[0.12, 0.66], [0.16, 0.48], [0.3, 0.46], [0.4, 0.28], [0.7, 0.28], [0.8, 0.46], [0.9, 0.5], [0.9, 0.66], [0.12, 0.66]],
      circlePoly(0.28, 0.68, 0.1, 12),
      circlePoly(0.72, 0.68, 0.1, 12),
      [[0.38, 0.44], [0.46, 0.32], [0.66, 0.32], [0.72, 0.44], [0.38, 0.44]]
    ]
  },
  umbrella: {
    keywords: ['umbrella', 'rain', 'cloud', 'tornado', 'storm', 'lightning', 'rainbow'],
    color: '#2b5b6c',
    polys: [
      arcPoly(0.5, 0.48, 0.34, Math.PI, 0, 14),
      [[0.16, 0.48], [0.84, 0.48]],
      [[0.5, 0.48], [0.5, 0.84], [0.42, 0.9], [0.36, 0.82]]
    ]
  },
  heart: {
    keywords: ['heart', 'love', 'wedding', 'kiss', 'hug'],
    color: '#c83e2b',
    polys: [
      [
        [0.5, 0.84], [0.2, 0.52], [0.16, 0.34], [0.3, 0.2], [0.44, 0.24],
        [0.5, 0.36], [0.56, 0.24], [0.7, 0.2], [0.84, 0.34], [0.8, 0.52], [0.5, 0.84]
      ]
    ]
  },
  mug: {
    keywords: ['coffee', 'mug', 'tea', 'teapot', 'cup', 'ice cream', 'cream', 'soup', 'potion', 'salad'],
    color: '#5c3d28',
    polys: [
      [[0.22, 0.3], [0.68, 0.3], [0.68, 0.8], [0.22, 0.8], [0.22, 0.3]],
      [[0.68, 0.4], [0.84, 0.4], [0.84, 0.66], [0.68, 0.66]],
      [[0.36, 0.14], [0.32, 0.22], [0.38, 0.26]],
      [[0.52, 0.12], [0.48, 0.2], [0.54, 0.26]]
    ]
  },
  duck: {
    keywords: ['duck', 'bird', 'penguin', 'pigeon', 'owl', 'chicken'],
    color: '#d9a441',
    polys: [
      circlePoly(0.4, 0.34, 0.14, 12),
      [[0.28, 0.34], [0.14, 0.38], [0.28, 0.42]], // beak
      [[0.34, 0.48], [0.74, 0.48], [0.86, 0.58], [0.74, 0.78], [0.3, 0.78], [0.26, 0.6], [0.34, 0.48]],
      circlePoly(0.38, 0.31, 0.025, 6),
      [[0.46, 0.78], [0.46, 0.88]],
      [[0.6, 0.78], [0.6, 0.88]]
    ]
  },
  person: {
    keywords: ['human', 'baby', 'grandma', 'pirate', 'knight', 'ninja', 'mermaid', 'traveler', 'man', 'woman', 'snowman', 'nap', 'running'],
    color: '#1f2022',
    polys: [
      circlePoly(0.5, 0.24, 0.12, 12),
      [[0.5, 0.36], [0.5, 0.64]],
      [[0.28, 0.46], [0.72, 0.46]],
      [[0.5, 0.64], [0.32, 0.88]],
      [[0.5, 0.64], [0.68, 0.88]]
    ]
  },
  smiley: {
    keywords: ['happy', 'sad', 'angry', 'crying', 'screaming', 'face', 'smile', 'mood', 'vibes'],
    color: '#c96a42',
    polys: [
      circlePoly(0.5, 0.5, 0.34, 16),
      circlePoly(0.38, 0.42, 0.035, 8),
      circlePoly(0.62, 0.42, 0.035, 8),
      arcPoly(0.5, 0.54, 0.16, 0.2, Math.PI - 0.2, 10)
    ]
  },
  dumbbell: {
    keywords: ['weight', 'weights', 'dumbbell', 'barbell', 'lifting', 'gym', 'strong'],
    color: '#1f2022',
    polys: [
      [[0.2, 0.5], [0.8, 0.5]],
      [[0.14, 0.32], [0.26, 0.32], [0.26, 0.68], [0.14, 0.68], [0.14, 0.32]],
      [[0.74, 0.32], [0.86, 0.32], [0.86, 0.68], [0.74, 0.68], [0.74, 0.32]]
    ]
  },
  balloon: {
    keywords: ['balloon', 'balloons', 'bubble', 'party', 'donut', 'ball', 'bowling', 'banana'],
    color: '#c83e2b',
    polys: [
      circlePoly(0.5, 0.36, 0.22, 14),
      [[0.46, 0.58], [0.54, 0.58], [0.5, 0.62], [0.46, 0.58]],
      [[0.5, 0.62], [0.46, 0.74], [0.54, 0.82], [0.5, 0.92]]
    ]
  },
  book: {
    keywords: ['book', 'map', 'letter', 'mailbox', 'pencil', 'scissors', 'key', 'hammer'],
    color: '#2b5b6c',
    polys: [
      [[0.16, 0.26], [0.5, 0.32], [0.5, 0.82], [0.16, 0.76], [0.16, 0.26]],
      [[0.84, 0.26], [0.5, 0.32], [0.5, 0.82], [0.84, 0.76], [0.84, 0.26]],
      [[0.24, 0.42], [0.42, 0.45]],
      [[0.24, 0.54], [0.42, 0.57]],
      [[0.58, 0.45], [0.76, 0.42]],
      [[0.58, 0.57], [0.76, 0.54]]
    ]
  }
};

function placeDoodle(
  def: DoodleDef,
  offsetX: number,
  offsetY: number,
  scaleX: number,
  scaleY: number,
  jitter = 0.008
): SketchStroke[] {
  return def.polys.map((poly) => ({
    color: def.color,
    width: 0.013,
    pts: poly.map(([x, y]) => [
      clamp01(offsetX + x * scaleX + (Math.random() - 0.5) * jitter),
      clamp01(offsetY + y * scaleY + (Math.random() - 0.5) * jitter)
    ])
  }));
}

function clamp01(n: number): number {
  return Math.max(0.02, Math.min(0.98, n));
}

export type SpatialRelation = 'wearing' | 'holding' | 'riding' | 'side';

export function detectSpatialRelation(promptText: string): SpatialRelation {
  const lower = promptText.toLowerCase();
  if (/\b(wearing|wears|in a .* (hat|crown|suit|scarf)|with a (hat|crown|party hat|top hat))\b/.test(lower)) {
    return 'wearing';
  }
  if (/\b(riding|rides|sitting on|on a|on an|driving|piloting|surfing)\b/.test(lower)) {
    return 'riding';
  }
  if (/\b(holding|holds|carrying|carries|lifting|playing|with a|with an|eating)\b/.test(lower)) {
    return 'holding';
  }
  return 'side';
}

function getAnchor(def: DoodleDef, key: keyof DoodleAnchors): [number, number] {
  if (def.anchors?.[key]) return def.anchors[key]!;
  switch (key) {
    case 'top':
      return [0.5, 0.24];
    case 'eyes':
      return [0.5, 0.44];
    case 'neck':
      return [0.5, 0.62];
    case 'torso':
      return [0.5, 0.66];
    case 'feet':
      return [0.5, 0.88];
    case 'hand':
      return [0.78, 0.5];
    case 'ride':
    default:
      return [0.5, 0.36];
  }
}

export function inferWearSlot(promptText: string, propDef?: DoodleDef): WearSlot {
  if (propDef?.wearSlot) return propDef.wearSlot;
  const lower = promptText.toLowerCase();
  if (/\b(sunglasses|glasses|shades|goggles|monocle|mask|blindfold)\b/.test(lower)) return 'eyes';
  if (/\b(scarf|tie|bowtie|necklace|collar)\b/.test(lower)) return 'neck';
  if (/\b(suit|shirt|jacket|coat|cape|sweater|dress|armor|vest|apron)\b/.test(lower)) return 'torso';
  if (/\b(shoes|boots|socks|sneakers|flippers|skates)\b/.test(lower)) return 'feet';
  return 'top';
}

/**
 * Matches up to 3 distinct doodles from a prompt string and composes them
 * using spatial anchors for "wearing" (top), "with a / holding" (hand),
 * and "riding / sitting on" (rider seated on top of mount).
 */
export function buildProceduralDoodle(promptText: string): SketchStroke[] {
  const lower = promptText.toLowerCase();
  const words = lower.split(/[^a-z]+/).filter(Boolean);
  const matches: { key: string; pos: number }[] = [];

  for (const [key, def] of Object.entries(DOODLES)) {
    let bestPos = Infinity;
    for (const kw of def.keywords) {
      const idx = lower.indexOf(kw);
      if (idx !== -1 && idx < bestPos) {
        bestPos = idx;
      }
      if (words.includes(kw)) {
        bestPos = Math.min(bestPos, idx === -1 ? 0 : idx);
      }
    }
    if (bestPos < Infinity) {
      matches.push({ key, pos: bestPos });
    }
  }

  matches.sort((a, b) => a.pos - b.pos);
  const pickedKeys = matches.map((m) => m.key).slice(0, 3);

  if (pickedKeys.length === 0) {
    return placeDoodle(DOODLES.smiley, 0.2, 0.14, 0.6, 0.72, 0.012);
  }

  if (pickedKeys.length === 1) {
    return placeDoodle(DOODLES[pickedKeys[0]], 0.15, 0.1, 0.7, 0.8, 0.008);
  }

  const relation = detectSpatialRelation(promptText);
  const first = DOODLES[pickedKeys[0]];
  const second = DOODLES[pickedKeys[1]];
  const thirdKey = pickedKeys[2];
  const third = thirdKey ? DOODLES[thirdKey] : undefined;

  const composePair = (): SketchStroke[] => {
    if (relation === 'wearing') {
      // Base subject centered lower; worn item placed on the context-appropriate wear slot
      const baseBox = { x: 0.16, y: 0.26, sx: 0.68, sy: 0.66 };
      const slot = inferWearSlot(promptText, second);
      const [ax, ay] = getAnchor(first, slot);
      const sizeMap: Record<WearSlot, { sx: number; sy: number; yBias: number }> = {
        top: { sx: 0.34, sy: 0.28, yBias: 0.78 },
        eyes: { sx: 0.36, sy: 0.18, yBias: 0.5 },
        neck: { sx: 0.36, sy: 0.2, yBias: 0.4 },
        torso: { sx: 0.46, sy: 0.38, yBias: 0.45 },
        feet: { sx: 0.36, sy: 0.22, yBias: 0.2 }
      };
      const cfg = sizeMap[slot];
      const itemX = clamp01(baseBox.x + ax * baseBox.sx - cfg.sx / 2);
      const itemY = clamp01(baseBox.y + ay * baseBox.sy - cfg.sy * cfg.yBias);
      return [
        ...placeDoodle(first, baseBox.x, baseBox.y, baseBox.sx, baseBox.sy, 0.006),
        ...placeDoodle(second, itemX, itemY, cfg.sx, cfg.sy, 0.005)
      ];
    }

    if (relation === 'riding') {
      // Mount sits lower; rider sits centered above mount's ride anchor
      const mountBox = { x: 0.14, y: 0.36, sx: 0.72, sy: 0.58 };
      const [ax, ay] = getAnchor(second, 'ride');
      const riderSx = 0.44;
      const riderSy = 0.42;
      const riderX = clamp01(mountBox.x + ax * mountBox.sx - riderSx / 2);
      const riderY = clamp01(mountBox.y + ay * mountBox.sy - riderSy * 0.72);
      return [
        ...placeDoodle(second, mountBox.x, mountBox.y, mountBox.sx, mountBox.sy, 0.006),
        ...placeDoodle(first, riderX, riderY, riderSx, riderSy, 0.005)
      ];
    }

    if (relation === 'holding') {
      // Subject centered slightly left; held prop attached at subject's hand anchor
      const baseBox = { x: 0.08, y: 0.18, sx: 0.64, sy: 0.7 };
      const [ax, ay] = getAnchor(first, 'hand');
      const propSx = 0.34;
      const propSy = 0.36;
      const propX = clamp01(Math.min(0.64, baseBox.x + ax * baseBox.sx - propSx * 0.25));
      const propY = clamp01(baseBox.y + ay * baseBox.sy - propSy * 0.5);
      return [
        ...placeDoodle(first, baseBox.x, baseBox.y, baseBox.sx, baseBox.sy, 0.006),
        ...placeDoodle(second, propX, propY, propSx, propSy, 0.005)
      ];
    }

    // Side-by-side fallback
    const left = placeDoodle(first, 0.03, 0.18, 0.46, 0.62, 0.007);
    const right = placeDoodle(second, 0.51, 0.2, 0.46, 0.6, 0.007);
    return [...left, ...right];
  };

  const pairStrokes = composePair();
  if (!third) {
    return pairStrokes;
  }

  // Always preserve spatial anchoring for the primary pair when a 3rd object matches;
  // place the 3rd item as a compact scene accent (sky corner or top-right margin).
  const isSkyAccent = /^(sun|moon|star|cloud|rain|lightning|rainbow)$/.test(thirdKey!);
  const accent = isSkyAccent
    ? placeDoodle(third, 0.68, 0.03, 0.28, 0.28, 0.005)
    : placeDoodle(third, 0.66, 0.04, 0.3, 0.32, 0.005);
  return [...accent, ...pairStrokes];
}

/**
 * Generates chaotic wiggly strokes for Chaos ("Rando") Bot.
 */
export function buildChaosDoodle(): SketchStroke[] {
  const palette = ['#1f2022', '#c83e2b', '#2b5b6c', '#d9a441', '#2e6f56', '#c96a42'];
  const strokeCount = 4 + Math.floor(Math.random() * 4);
  const strokes: SketchStroke[] = [];

  for (let s = 0; s < strokeCount; s++) {
    const color = palette[Math.floor(Math.random() * palette.length)];
    const width = [0.008, 0.016, 0.028][Math.floor(Math.random() * 3)];
    let x = 0.15 + Math.random() * 0.7;
    let y = 0.15 + Math.random() * 0.7;
    const pts: [number, number][] = [[x, y]];
    const segs = 8 + Math.floor(Math.random() * 10);
    for (let i = 0; i < segs; i++) {
      x = clamp01(x + (Math.random() - 0.5) * 0.24);
      y = clamp01(y + (Math.random() - 0.5) * 0.24);
      pts.push([Number(x.toFixed(3)), Number(y.toFixed(3))]);
    }
    strokes.push({ color, width, pts });
  }
  return strokes;
}
