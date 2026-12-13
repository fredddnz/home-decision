/** Stable, appearance-only contract shared by editor, stage and account API. */
export const ROLE_IDS = Object.freeze(['market', 'finance', 'property', 'location', 'preference', 'verification']);
export const SHAPE_IDS = Object.freeze(['round','triangle','pill','ears','cloud','heart','butterfly','sprout','scallop','hexagon','diamond','bunny','cat','bear','panda','fox','shiba-inu','frog','penguin','owl','chick','hamster','octopus','alien','robot']);
export const MATERIAL_IDS = Object.freeze(['ceramic','pearl','plush','longfur','felt','clay','vinyl','jelly','glass','chrome']);
export const STYLE_IDS = Object.freeze(['artist','scholar','cool','music','gentleman','outdoor','dreamer','minimal','gardener','sweetheart','playful','futuristic','cosmic','wizard','pirate','detective','chef','astronaut','royal','ninja','gamer','athlete','sleepy','flower','lady','bow','princess','flowercrown','heartshades','kittyphones','witch','sunhat']);
export const GENDER_IDS = Object.freeze(['male', 'female']);
export const APPEARANCE_KEYS = Object.freeze(['schemaVersion','shape','color','material','style','gender']);

// A curated Morandi wardrobe: nine muted hue families, plus black, white and
// eight neutral greys. Keeping one palette here also constrains saved/imported
// looks and the account API, not just the random-outfit control.
export const APPEARANCE_PALETTE = Object.freeze([
  '#000000','#1A1A1A','#333333','#4D4D4D','#666666','#808080','#999999','#B3B3B3','#D9D9D9','#FFFFFF',
  '#54403B','#785B54','#9B776F','#B49993','#CDBBB7','#E6DDDB', // Rose
  '#54473B','#786654','#9B856F','#B4A393','#CDC2B7','#E6E0DB', // Clay
  '#544F3B','#787154','#9B926F','#B4AD93','#CDC8B7','#E6E4DB', // Sand
  '#4D543B','#6D7854','#8D9B6F','#AAB493','#C6CDB7','#E3E6DB', // Olive
  '#40543B','#5B7854','#779B6F','#99B493','#BBCDB7','#DDE6DB', // Sage
  '#3B544D','#54786D','#6F9B8D','#93B4AA','#B7CDC6','#DBE6E3', // Sea glass
  '#3B4A54','#546A78','#6F899B','#93A7B4','#B7C4CD','#DBE2E6', // Blue grey
  '#3D3B54','#575478','#736F9B','#9693B4','#B9B7CD','#DCDBE6', // Lavender
  '#543B54','#785478','#9B6F9B','#B493B4','#CDB7CD','#E6DBE6', // Mauve
]);
const colorChannels = color => [1,3,5].map(index => parseInt(color.slice(index,index + 2),16));
const paletteChannels = APPEARANCE_PALETTE.map(colorChannels);

export class AppearanceValidationError extends TypeError {
  constructor(message, field = null) {
    super(message);
    this.name = 'AppearanceValidationError';
    this.code = 'INVALID_APPEARANCE';
    this.field = field;
  }
}

/** Keep legacy and imported colours inside the same wardrobe as new outfits. */
export function normalizeAppearanceColor(input) {
  if (typeof input !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(input)) {
    throw new AppearanceValidationError('Color must be a six-digit hex value', 'color');
  }
  const color = input.toUpperCase();
  if (APPEARANCE_PALETTE.includes(color)) return color;
  const channels = colorChannels(color);
  let nearest = 0, distance = Infinity;
  for (const [index, candidate] of paletteChannels.entries()) {
    const difference = candidate.reduce((sum, channel, axis) => sum + (channel - channels[axis]) ** 2, 0);
    if (difference < distance) { nearest = index; distance = difference; }
  }
  return APPEARANCE_PALETTE[nearest];
}

/** Reject rather than silently drop identity, script, URL or unknown version fields. */
export function normalizeAppearance(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AppearanceValidationError('Appearance must be a plain object');
  }
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new AppearanceValidationError('Appearance must be a plain object');
  }
  const ownKeys = Reflect.ownKeys(input);
  if (ownKeys.length !== APPEARANCE_KEYS.length) {
    throw new AppearanceValidationError('Appearance requires exactly the six V1 fields');
  }
  for (const key of ownKeys) {
    if (typeof key !== 'string' || !APPEARANCE_KEYS.includes(key)) {
      throw new AppearanceValidationError('Unknown appearance field', typeof key === 'string' ? key : null);
    }
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) {
      throw new AppearanceValidationError('Appearance fields must be data values', key);
    }
  }
  if (input.schemaVersion !== 1) throw new AppearanceValidationError('Unsupported appearance version', 'schemaVersion');
  // Retired finishes can occur in device/account records and their saved undo.
  // Keep the rest of the chosen look intact without exposing the old finish.
  const material = ['stoneware','crackle'].includes(input.material) ? 'ceramic' : input.material;
  for (const [field, ids] of [['shape', SHAPE_IDS], ['material', MATERIAL_IDS], ['style', STYLE_IDS], ['gender', GENDER_IDS]]) {
    const value = field === 'material' ? material : input[field];
    if (typeof value !== 'string' || value.length > 32 || !ids.includes(value)) {
      throw new AppearanceValidationError(`Unknown ${field}`, field);
    }
  }
  return {schemaVersion: 1, shape: input.shape, color: normalizeAppearanceColor(input.color), material, style: input.style, gender: input.gender};
}

const appearance = (shape, color, style, gender = 'male') => Object.freeze(normalizeAppearance({schemaVersion:1, shape, color, material:'ceramic', style, gender}));
/** Role identity is immutable; only appearance values are copied into account records. */
export const DEFAULT_APPEARANCES = Object.freeze({
  market: appearance('cloud', '#93A7B4', 'outdoor'),
  finance: appearance('pill', '#CDC8B7', 'scholar', 'female'),
  property: appearance('round', '#B49993', 'detective'),
  location: appearance('triangle', '#93B4AA', 'outdoor'),
  preference: appearance('heart', '#CDBBB7', 'music', 'female'),
  verification: appearance('hexagon', '#B9B7CD', 'scholar', 'female'),
});
