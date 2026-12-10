// Pure data: every icon in the game, as @iconify-json/noto names.
// Rendered by src/ui/GameIcon.tsx (compile-time SVGs, no runtime fetch).
export const ICON_NAMES = [
  // relics
  'yellow-heart', 'gem-stone', 'four-leaf-clover', 'spade-suit', 'slot-machine',
  'game-die', 'pig-face', 'pound-banknote', 'prince', 'shrimp', 'abacus',
  'pool-8-ball', 'eye', 'wind-face', 'stopwatch', 'label', 'broom', 'mirror',
  'keycap-7', 'classical-building', 'ticket', 'detective', 'crown', 'bullseye',
  'snowflake', 'phoenix', 'infinity', 'coin', 'megaphone', 'person-juggling',
  'sparkles', 'repeat-button', 'house', 'crab', 'scroll', 'firecracker', 'hole',
  'rock', 'honey-pot', 'receipt', 'broken-heart',
  // consumables
  'shuffle-tracks-button', 'wrapped-gift', 'clown-face', 'footprints',
  'kangaroo', 'magic-wand',
  // packs
  'envelope', 'package',
  // map nodes
  'joker', 'red-question-mark', 'skull-and-crossbones', 'ogre', 'bed', 'money-bag',
  // HUD / misc
  'red-heart', 'flower-playing-cards', 'trophy', 'fire',
] as const;
export type IconName = typeof ICON_NAMES[number];
