export type PromptBucket =
  | 'single_noun'
  | 'two_object_combo'
  | 'action_scene'
  | 'zany_abstract';

export interface PromptMetadata {
  prompt_id: string;
  display_prompt: string;
  visual_brief?: string;
  bucket: PromptBucket;
  visual_nouns?: string[];
  allow_local_bot?: boolean;
}

export interface SketchPrompt {
  text: string;
  category: SketchPromptCategory;
  prompt_id?: string;
  visual_brief?: string;
  bucket?: PromptBucket;
  visual_nouns?: string[];
  allow_local_bot?: boolean;
}

export type SketchPromptCategory =
  | 'easy'
  | 'animals'
  | 'food'
  | 'sci_fi'
  | 'everyday'
  | 'nature'
  | 'chaos'
  | 'zany';

export const SKETCH_DECK_OPTIONS: Array<{ id: SketchPromptCategory; label: string }> = [
  { id: 'easy', label: 'Easy' },
  { id: 'animals', label: 'Animals' },
  { id: 'food', label: 'Food' },
  { id: 'sci_fi', label: 'Sci-Fi' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'nature', label: 'Nature' },
  { id: 'chaos', label: 'Chaos' },
  { id: 'zany', label: 'Zany' }
];

export const SKETCH_PROMPTS: SketchPrompt[] = [
  // Easy Mode: Crisp single subjects & iconic objects
  { text: 'Sleepy dragon', category: 'easy', bucket: 'single_noun', visual_nouns: ['dragon'] },
  { text: 'Haunted lighthouse', category: 'easy', bucket: 'single_noun', visual_nouns: ['lighthouse', 'ghost'] },
  { text: 'Melting snowman', category: 'easy', bucket: 'single_noun', visual_nouns: ['snowman'] },
  { text: 'Giant octopus', category: 'easy', bucket: 'single_noun', visual_nouns: ['octopus'] },
  { text: 'Pirate ship', category: 'easy', bucket: 'single_noun', visual_nouns: ['ship'] },
  { text: 'Angry volcano', category: 'easy', bucket: 'single_noun', visual_nouns: ['volcano'] },
  { text: 'Flying saucer', category: 'easy', bucket: 'single_noun', visual_nouns: ['ufo'] },
  { text: 'Birthday cake', category: 'easy', bucket: 'single_noun', visual_nouns: ['cake'] },
  { text: 'Campfire', category: 'easy', bucket: 'single_noun', visual_nouns: ['fire'] },
  { text: 'Hot air balloon', category: 'easy', bucket: 'single_noun', visual_nouns: ['balloon'] },
  { text: 'Treasure chest', category: 'easy', bucket: 'single_noun', visual_nouns: ['chest'] },
  { text: 'Potted cactus', category: 'easy', bucket: 'single_noun', visual_nouns: ['cactus'] },
  { text: 'Rocket ship', category: 'easy', bucket: 'single_noun', visual_nouns: ['rocket'] },
  { text: 'Friendly ghost', category: 'easy', bucket: 'single_noun', visual_nouns: ['ghost'] },
  { text: 'Skateboard', category: 'easy', bucket: 'single_noun', visual_nouns: ['skateboard'] },
  { text: 'Treehouse', category: 'easy', bucket: 'single_noun', visual_nouns: ['tree', 'house'] },
  { text: 'Giant pizza', category: 'easy', bucket: 'single_noun', visual_nouns: ['pizza'] },
  { text: 'Golden crown', category: 'easy', bucket: 'single_noun', visual_nouns: ['crown'] },
  { text: 'Submarine', category: 'easy', bucket: 'single_noun', visual_nouns: ['submarine'] },
  { text: 'Windmill', category: 'easy', bucket: 'single_noun', visual_nouns: ['windmill'] },
  { text: 'Smiling sun', category: 'easy', bucket: 'single_noun', visual_nouns: ['sun'] },
  { text: 'Umbrella in rain', category: 'easy', bucket: 'single_noun', visual_nouns: ['umbrella', 'rain'] },
  { text: 'Penguin', category: 'easy', bucket: 'single_noun', visual_nouns: ['penguin'] },
  { text: 'Bicycle', category: 'easy', bucket: 'single_noun', visual_nouns: ['bicycle'] },

  // Animals doing absurd things
  { text: 'Shark riding a bicycle', category: 'animals' },
  { text: 'Cat wearing a tiny crown', category: 'animals' },
  { text: 'Penguin robbing a bank', category: 'animals' },
  { text: 'Fish driving a sports car', category: 'animals' },
  { text: 'Octopus juggling pizzas', category: 'animals' },
  { text: 'Squirrel lifting heavy weights', category: 'animals' },
  { text: 'Dog piloting a rocket ship', category: 'animals' },
  { text: 'Duck holding an umbrella in rain', category: 'animals' },
  { text: 'Bear eating spaghetti', category: 'animals' },
  { text: 'Turtle winning a footrace', category: 'animals' },
  { text: 'Owl wearing sunglasses', category: 'animals' },
  { text: 'Cow jumping over the moon', category: 'animals' },
  { text: 'Hamster operating a crane', category: 'animals' },
  { text: 'Frog playing the banjo', category: 'animals' },
  { text: 'Bee lifting a giant dumbbell', category: 'animals' },
  { text: 'Raccoon raiding a toaster', category: 'animals' },
  { text: 'Giraffe stuck in a small car', category: 'animals' },
  { text: 'Whale wearing a party hat', category: 'animals' },
  { text: 'Crab snipping a balloon', category: 'animals' },
  { text: 'Pigeon delivering a birthday cake', category: 'animals' },

  // Food & Kitchen
  { text: 'Angry toaster shooting toast', category: 'food' },
  { text: 'Pizza slice surfing a wave', category: 'food' },
  { text: 'Sad ice cream melting in sun', category: 'food' },
  { text: 'Taco lifting a barbell', category: 'food' },
  { text: 'Hot dog wearing a top hat', category: 'food' },
  { text: 'Donut driving a monster truck', category: 'food' },
  { text: 'Pineapple in a business suit', category: 'food' },
  { text: 'Banana slipping on a human', category: 'food' },
  { text: 'Crying onion cutting itself', category: 'food' },
  { text: 'Flying saucer stealing a waffle', category: 'food' },
  { text: 'Broccoli wizard casting a spell', category: 'food' },
  { text: 'Coffee mug running late', category: 'food' },
  { text: 'Burrito sleeping in a hammock', category: 'food' },
  { text: 'Egg frying on a sunny rock', category: 'food' },
  { text: 'Sandwich running away from a plate', category: 'food' },
  { text: 'Pretzel tied in a double knot', category: 'food' },
  { text: 'Teapot whistling like a train', category: 'food' },
  { text: 'Apple watching a worm eat cake', category: 'food' },
  { text: 'Cupcake celebrating its own birthday', category: 'food' },
  { text: 'Cheese wedge on a skateboard', category: 'food' },

  // Sci-Fi & Fantasy
  { text: 'Robot walking a pet cactus', category: 'sci_fi' },
  { text: 'Ghost trying to use a smartphone', category: 'sci_fi' },
  { text: 'Alien watering a potted tree', category: 'sci_fi' },
  { text: 'Rocket landing on a cheese moon', category: 'sci_fi' },
  { text: 'Wizard microwaving a potion', category: 'sci_fi' },
  { text: 'Dragon blowing out birthday candles', category: 'sci_fi' },
  { text: 'Unicorn stuck in a revolving door', category: 'sci_fi' },
  { text: 'Vampire checking his teeth in mirror', category: 'sci_fi' },
  { text: 'Astronaut grilling burgers on Mars', category: 'sci_fi' },
  { text: 'Skeleton riding a unicycle', category: 'sci_fi' },
  { text: 'Pirate ship floating in clouds', category: 'sci_fi' },
  { text: 'Mermaid sunbathing on a toaster', category: 'sci_fi' },
  { text: 'Ninja hiding behind a tiny lamp', category: 'sci_fi' },
  { text: 'Zombie ordering a salad', category: 'sci_fi' },
  { text: 'Wizard chasing a flying watch', category: 'sci_fi', bucket: 'action_scene', visual_nouns: ['wizard', 'watch'] },
  { text: 'Knight fighting a giant snail', category: 'sci_fi' },
  { text: 'UFO abducting a lawn flamingo', category: 'sci_fi' },
  { text: 'Genie granting a sandwich wish', category: 'sci_fi' },
  { text: 'Mummy tangled in holiday lights', category: 'sci_fi' },
  { text: 'Robot baking cookies in a fire', category: 'sci_fi' },

  // Everyday Objects Gone Wrong
  { text: 'Alarm clock screaming at a bed', category: 'everyday' },
  { text: 'House floating away on balloons', category: 'everyday' },
  { text: 'Snowman melting in a hot tub', category: 'everyday' },
  { text: 'Car with square wooden wheels', category: 'everyday' },
  { text: 'Umbrella blowing inside out', category: 'everyday' },
  { text: 'Bicycle with giant monster tires', category: 'everyday' },
  { text: 'Chair chasing a running table', category: 'everyday' },
  { text: 'Toothbrush battling a giant cavity', category: 'everyday' },
  { text: 'Sunglasses watching a bright star', category: 'everyday' },
  { text: 'Shoes walking without a person', category: 'everyday' },
  { text: 'Ladder leaning against a cloud', category: 'everyday' },
  { text: 'Key unlocking a giant heart', category: 'everyday' },
  { text: 'Scissors giving a tree a haircut', category: 'everyday' },
  { text: 'Pencil drawing its own hand', category: 'everyday' },
  { text: 'Book eating a bookmark', category: 'everyday' },
  { text: 'Lamp reading a bedtime story', category: 'everyday' },
  { text: 'Mailbox spitting out love letters', category: 'everyday' },
  { text: 'Sock escaping a washing machine', category: 'everyday' },
  { text: 'Hammer missing a tiny nail', category: 'everyday' },
  { text: 'Clock melting off a shelf', category: 'everyday' },

  // Nature & Weather
  { text: 'Volcano sneezing out hearts', category: 'nature' },
  { text: 'Angry cloud zapping an ant', category: 'nature' },
  { text: 'Sun wearing beach sunglasses', category: 'nature' },
  { text: 'Cactus asking for a tight hug', category: 'nature' },
  { text: 'Tree holding up a golden crown', category: 'nature' },
  { text: 'Rainbow coming out of a coffee cup', category: 'nature' },
  { text: 'Tornado sucking up cowboy hats', category: 'nature' },
  { text: 'Island with one lonely palm tree', category: 'nature' },
  { text: 'Flower singing into a microphone', category: 'nature' },
  { text: 'Moon fishing for twinkling stars', category: 'nature' },
  { text: 'Mountain wearing a winter scarf', category: 'nature' },
  { text: 'Mushroom house with chimney smoke', category: 'nature' },
  { text: 'Lightning bolt hitting a sandwich', category: 'nature' },
  { text: 'Tiny acorn wearing a tiny crown', category: 'nature', bucket: 'two_object_combo', visual_nouns: ['acorn', 'crown'] },
  { text: 'Waterfall pouring out of a teacup', category: 'nature' },
  { text: 'Campfire roasting a marshmallow', category: 'nature' },
  { text: 'Comet racing a paper airplane', category: 'nature' },
  { text: 'Snowflake afraid of a hairdryer', category: 'nature' },
  { text: 'Sunflowers watching a soccer match', category: 'nature' },
  { text: 'Starfish stuck on a disco ball', category: 'nature' },

  // Pure Chaos / Party Energy
  { text: 'Ghost stealing a treasure chest', category: 'chaos', bucket: 'action_scene', visual_nouns: ['ghost', 'chest'] },
  { text: 'Haunted vending machine', category: 'chaos' },
  { text: 'Tiny king yelling at a fish', category: 'chaos' },
  { text: 'Wedding cake falling off a cliff', category: 'chaos' },
  { text: 'Disco ball inside an igloo', category: 'chaos' },
  { text: 'Speeding shopping cart downhill', category: 'chaos' },
  { text: 'Bowling ball hitting rubber ducks', category: 'chaos' },
  { text: 'Grandma doing a skateboard kickflip', category: 'chaos' },
  { text: 'Traffic jam of baby strollers', category: 'chaos' },
  { text: 'Bear sleeping inside a giant trophy', category: 'chaos', bucket: 'two_object_combo', visual_nouns: ['bear', 'trophy'] },
  { text: 'Pirate map leading to the fridge', category: 'chaos' },
  { text: 'Singing cactus in a spotlight', category: 'chaos' },
  { text: 'Baby driving a tiny forklift', category: 'chaos' },
  { text: 'Mailbox full of bees', category: 'chaos' },
  { text: 'Ghost stuck inside a toaster', category: 'chaos' },
  { text: 'Volcano erupting confetti', category: 'chaos' },
  { text: 'Robot crying oil tears', category: 'chaos' },
  { text: 'Fishbowl riding on a rocket', category: 'chaos' },
  { text: 'Crown balanced on a banana', category: 'chaos' },
  { text: 'Heart racing a bicycle uphill', category: 'chaos' },

  // Zany & Varied Sentence Structures (first-person, exclamations, questions, mini-stories)
  {
    text: 'A monkey on a unicycle',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'monkey riding a unicycle',
    visual_nouns: ['monkey', 'unicycle']
  },
  {
    text: "My dad can't stop sneezing",
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'man sneezing with flying tissues',
    visual_nouns: ['man', 'tissue']
  },
  {
    text: "Help, I'm buried under a pile of bananas!",
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'person stuck under a giant pile of bananas',
    visual_nouns: ['person', 'banana']
  },
  {
    text: 'Who put a goldfish in my coffee?!',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'fish swimming inside a coffee mug',
    visual_nouns: ['fish', 'coffee', 'mug']
  },
  {
    text: 'The microwave is gaining sentience',
    category: 'zany',
    bucket: 'zany_abstract',
    visual_brief: 'microwave with glowing eyes and robot arms',
    visual_nouns: ['microwave', 'robot']
  },
  {
    text: 'I accidentally adopted three raccoons',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'three raccoons wearing collars',
    visual_nouns: ['raccoon']
  },
  {
    text: "Don't look now, the toaster is staring",
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'toaster with big staring eyes',
    visual_nouns: ['toaster', 'eyes']
  },
  {
    text: 'Local goose steals the mayor’s hat',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'bird running away holding a top hat',
    visual_nouns: ['bird', 'hat']
  },
  {
    text: 'A dog walked by its own leash',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'dog chasing a floating leash',
    visual_nouns: ['dog', 'leash']
  },
  {
    text: 'Emergency: giant crab stole my taco!',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'giant crab running away holding a taco',
    visual_nouns: ['crab', 'taco']
  },
  {
    text: 'Oops, I shrunk the family car',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'person holding a tiny car in hand',
    visual_nouns: ['person', 'car']
  },
  {
    text: 'That cloud looks suspiciously like a horse',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'fluffy cloud shaped like a horse in the sky',
    visual_nouns: ['cloud', 'horse']
  },
  {
    text: 'Grandpa won the breakdance trophy',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'old man spinning upside down next to a trophy',
    visual_nouns: ['man', 'trophy']
  },
  {
    text: 'Sorry I’m late, a turtle blocked the door',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'giant turtle sitting in front of a house door',
    visual_nouns: ['turtle', 'door']
  },
  {
    text: 'My umbrella joined a tornado',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'umbrella flying inside a spinning tornado',
    visual_nouns: ['umbrella', 'tornado']
  },
  {
    text: 'Why is the moon wearing sunglasses?',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'crescent moon wearing sunglasses',
    visual_nouns: ['moon', 'sunglasses']
  },
  {
    text: 'I think my cactus is mad at me',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'potted cactus with angry eyebrows',
    visual_nouns: ['cactus']
  },
  {
    text: 'Emergency landing on a giant waffle!',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'airplane landing on a giant waffle',
    visual_nouns: ['airplane', 'waffle']
  },
  {
    text: 'Wait... did that sandwich just blink?',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'sandwich with two wide eyes',
    visual_nouns: ['sandwich', 'eyes']
  },
  {
    text: 'Mom said no more pet volcanoes',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'small volcano on a leash',
    visual_nouns: ['volcano']
  },
  {
    text: 'Breaking news: penguin elected captain',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'penguin wearing a captain hat on a boat',
    visual_nouns: ['penguin', 'hat', 'boat']
  },
  {
    text: 'Never trust a smiling alarm clock',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'alarm clock with a sneaky grin',
    visual_nouns: ['clock']
  },
  {
    text: 'I lost my keys inside a marshmallow',
    category: 'zany',
    bucket: 'two_object_combo',
    visual_brief: 'key sticking out of a giant marshmallow',
    visual_nouns: ['key', 'marshmallow']
  },
  {
    text: 'The Wi-Fi ghost stole my homework',
    category: 'zany',
    bucket: 'action_scene',
    visual_brief: 'ghost flying away holding paper sheets',
    visual_nouns: ['ghost', 'paper']
  }
];

export function slugifyPromptId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'custom-prompt'
  );
}

export function getPromptMetadata(promptText: string): PromptMetadata {
  const clean = promptText.trim();
  const match = SKETCH_PROMPTS.find((p) => p.text.toLowerCase() === clean.toLowerCase());
  const defaultBucket: PromptBucket =
    match?.category === 'zany' ? 'zany_abstract' : 'two_object_combo';

  return {
    prompt_id: match?.prompt_id || slugifyPromptId(clean),
    display_prompt: match?.text || clean,
    visual_brief: match?.visual_brief,
    bucket: match?.bucket || defaultBucket,
    visual_nouns: match?.visual_nouns,
    allow_local_bot: match?.allow_local_bot ?? true
  };
}

export const CHAOS_CAPTIONS = [
  'Suspicious rectangle with vibes',
  'Tax evasion in pencil',
  'Definitely a horse (maybe)',
  'A polite scream',
  'Haunted microwave energy',
  'Grandpa forgot the instructions',
  'Unauthorized geometry',
  'Small victory over gravity',
  'Unlicensed bakery accident',
  'A very confident potato',
  'Emotional support squiggle',
  'Cursed breakfast meeting',
  'Traffic jam of feelings',
  'Mildly threatening noodle',
  'Mystery lump wearing socks',
  'Speedrun of a nap'
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function dealUniquePrompts(
  count: number,
  excludeTexts: string[] = [],
  allowedCategories?: SketchPromptCategory[]
): SketchPrompt[] {
  const exclude = new Set(excludeTexts.map((t) => t.toLowerCase()));
  const allowedSet =
    allowedCategories && allowedCategories.length > 0 ? new Set(allowedCategories) : null;
  const source = allowedSet
    ? SKETCH_PROMPTS.filter((p) => allowedSet.has(p.category))
    : SKETCH_PROMPTS;
  const safeSource = source.length > 0 ? source : SKETCH_PROMPTS;
  const pool = shuffle(safeSource.filter((p) => !exclude.has(p.text.toLowerCase())));
  if (pool.length >= count) {
    return pool.slice(0, count);
  }
  // Wrap around if we somehow exhaust the deck
  const fallback = shuffle(safeSource);
  const result = [...pool];
  let idx = 0;
  while (result.length < count) {
    result.push(fallback[idx % fallback.length]);
    idx++;
  }
  return result;
}

export function getDecoyBluffs(
  category: string,
  excludeTexts: string[],
  count: number
): string[] {
  if (count <= 0) return [];
  const excluded = new Set(excludeTexts.map((t) => t.trim().toLowerCase()));
  const sameCategory = shuffle(
    SKETCH_PROMPTS.filter(
      (p) => p.category === category && !excluded.has(p.text.trim().toLowerCase())
    )
  );
  const otherCategory = shuffle(
    SKETCH_PROMPTS.filter(
      (p) => p.category !== category && !excluded.has(p.text.trim().toLowerCase())
    )
  );
  const combined = [...sameCategory, ...otherCategory];
  const picked: string[] = [];
  for (const p of combined) {
    if (picked.length >= count) break;
    if (!excluded.has(p.text.trim().toLowerCase())) {
      picked.push(p.text);
      excluded.add(p.text.trim().toLowerCase());
    }
  }
  return picked;
}
