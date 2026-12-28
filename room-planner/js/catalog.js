// Everything here is an EXAMPLE until a shop replaces it in shop mode.
// Prices are Iraqi dinars. Sizes are metres: w = width, d = depth, h = height.
// place: floor | flat (rugs, never collide) | wall | window | ceiling
// back: true = the item snaps with its back to a wall

export const KINDS = {
  sofa: { place: 'floor', back: true }, corner: { place: 'floor', back: true }, armchair: { place: 'floor' },
  diwan: { place: 'floor', back: true }, coffee: { place: 'floor' }, tvunit: { place: 'floor', back: true },
  tv: { place: 'wall', y: 1.0 }, bed: { place: 'floor', back: true }, nightstand: { place: 'floor', back: true },
  wardrobe: { place: 'floor', back: true }, dresser: { place: 'floor', back: true }, table: { place: 'floor' },
  chair: { place: 'floor' }, shelf: { place: 'floor', back: true }, desk: { place: 'floor', back: true },
  rug: { place: 'flat' }, curtain: { place: 'window' }, floorlamp: { place: 'floor', lamp: 1.5 },
  pendant: { place: 'ceiling', lamp: 0 }, plant: { place: 'floor' }, picture: { place: 'wall', y: 1.35 },
  mirror: { place: 'wall', y: .75 }, clock: { place: 'wall', y: 1.7 }, pouf: { place: 'floor' }, sidetable: { place: 'floor' }, roundtable: { place: 'floor' },
  crib: { place: 'floor', back: true }, heater: { place: 'floor', back: true }, fridge: { place: 'floor', back: true }, ac: { place: 'wall', y: 2.2 },
};

export const FABRICS = { sand: '#b9a588', grey: '#85868a', navy: '#33475e', olive: '#5d6749', clay: '#a2573d', pomegranate: '#8b2740' };
export const WOODS = { oak: '#b98f5f', walnut: '#7d5d45', dark: '#5a2c18', white: '#ecebe7' };
export const METALS = { black: '#26262a', brass: '#b58d4a', white: '#ecebe7' };
export const RUGS = { red: '#8d2131', blue: '#24425f', natural: '#cdbfa6' };
export const swatch = c => FABRICS[c] || WOODS[c] || METALS[c] || RUGS[c] || c;
const F = Object.keys(FABRICS), W = Object.keys(WOODS);

const p = (sku, kind, group, en, ckb, w, d, h, price, colors) => ({ sku, kind, group, name: { en, ckb }, w, d, h, price, colors, on: true, ex: true });
export const PRODUCTS = [
  p('sofa3', 'sofa', 'living', 'Sofa, 3 seats', 'قەنەفەی ٣ کەسی', 2.1, .9, .82, 650000, F),
  p('sofa2', 'sofa', 'living', 'Sofa, 2 seats', 'قەنەفەی ٢ کەسی', 1.5, .88, .82, 480000, F),
  p('corner', 'corner', 'living', 'Corner sofa', 'قەنەفەی گۆشە', 2.6, 1.7, .82, 1250000, F),
  p('armchair', 'armchair', 'living', 'Armchair', 'کورسی قەنەفە', .85, .85, .84, 275000, F),
  p('diwan', 'diwan', 'living', 'Floor seating', 'دۆشەک و پشتی', 2, .75, .5, 180000, ['pomegranate', 'navy', 'olive', 'sand']),
  p('coffee', 'coffee', 'living', 'Coffee table', 'مێزی ناوەڕاست', 1.1, .6, .42, 120000, W),
  p('tvunit', 'tvunit', 'living', 'TV unit', 'مێزی تەلەفزیۆن', 1.8, .42, .5, 220000, W),
  p('tv55', 'tv', 'living', 'TV, 55 inch', 'تەلەفزیۆن ٥٥ ئینج', 1.23, .06, .71, 480000, ['black']),
  p('sidetable', 'sidetable', 'living', 'Side table', 'مێزی تەنیشت', .45, .45, .55, 60000, W),
  p('pouf', 'pouf', 'living', 'Pouf', 'پۆف', .5, .5, .4, 45000, F),
  p('shelf', 'shelf', 'living', 'Bookshelf', 'ڕەفەی کتێب', .8, .3, 1.8, 160000, W),
  p('bed160', 'bed', 'bedroom', 'Double bed', 'قەرەوێڵەی دوو کەسی', 1.7, 2.1, 1.1, 750000, F),
  p('bed90', 'bed', 'bedroom', 'Single bed', 'قەرەوێڵەی یەک کەسی', 1, 2.05, 1, 380000, F),
  p('nightstand', 'nightstand', 'bedroom', 'Nightstand', 'مێزی تەنیشت قەرەوێڵە', .48, .4, .5, 75000, W),
  p('wardrobe', 'wardrobe', 'bedroom', 'Wardrobe', 'کەنتۆر', 1.8, .6, 2.15, 690000, W),
  p('dresser', 'dresser', 'bedroom', 'Dresser', 'کۆمیدی', 1.1, .45, .8, 260000, W),
  p('crib', 'crib', 'bedroom', 'Baby bed', 'قەرەوێڵەی منداڵ', 1.25, .68, .95, 230000, ['white', 'oak', 'walnut']),
  p('table', 'table', 'dining', 'Dining table', 'مێزی نانخواردن', 1.6, .9, .75, 350000, W),
  p('chair', 'chair', 'dining', 'Dining chair', 'کورسی نانخواردن', .46, .52, .86, 55000, F),
  p('roundtable', 'roundtable', 'dining', 'Round table', 'مێزی خڕ', 1.1, 1.1, .75, 260000, W),
  p('fridge', 'fridge', 'dining', 'Fridge', 'سەلاجە', .7, .68, 1.8, 620000, ['white', 'black']),
  p('desk', 'desk', 'dining', 'Desk', 'مێزی نووسین', 1.2, .6, .75, 180000, W),
  p('rug', 'rug', 'decor', 'Carpet, 2 × 3 m', 'فەرشی ٢ × ٣', 3, 2, .015, 190000, ['red', 'blue', 'natural']),
  p('rugS', 'rug', 'decor', 'Carpet, 1.5 × 2.2 m', 'فەرشی ١٫٥ × ٢٫٢', 2.2, 1.5, .015, 120000, ['red', 'blue', 'natural']),
  p('curtain', 'curtain', 'decor', 'Curtains, pair', 'پەردە', 2, .16, 2.5, 85000, F),
  p('picture', 'picture', 'decor', 'Framed picture', 'تابلۆ', .7, .04, .9, 40000, ['oak', 'dark', 'black']),
  p('mirror', 'mirror', 'decor', 'Mirror', 'ئاوێنە', .7, .04, 1.2, 70000, ['brass', 'black', 'oak']),
  p('clock', 'clock', 'decor', 'Wall clock', 'کاتژمێری دیوار', .4, .05, .4, 30000, ['black', 'brass', 'oak']),
  p('plant', 'plant', 'decor', 'Plant in a pot', 'ڕووەک بە گوڵدان', .5, .5, 1.3, 35000, ['white', 'clay', 'black']),
  p('floorlamp', 'floorlamp', 'light', 'Floor lamp', 'گڵۆپی سەر زەوی', .42, .42, 1.6, 65000, ['black', 'brass', 'white']),
  p('pendant', 'pendant', 'light', 'Ceiling lamp', 'گڵۆپی سەقف', .5, .5, .8, 90000, ['black', 'brass', 'white']),
  p('heater', 'heater', 'light', 'Heater', 'سۆپا', .55, .45, .75, 140000, ['black', 'white']),
  p('ac', 'ac', 'light', 'Split AC', 'سپلیت', .85, .22, .3, 550000, ['white']),
];
export const GROUPS = ['living', 'bedroom', 'dining', 'decor', 'light'];

// "Furnish for me": kinds in order of importance
export const SETS = {
  living: ['sofa', 'rug', 'coffee', 'tvunit', 'tv', 'curtain', 'armchair', 'floorlamp', 'picture', 'plant', 'pendant', 'ac', 'sidetable'],
  diwan: ['diwan', 'diwan', 'rug', 'coffee', 'curtain', 'diwan', 'heater', 'tv', 'pendant', 'picture', 'clock'],
  bedroom: ['bed', 'wardrobe', 'curtain', 'nightstand', 'nightstand', 'rug', 'dresser', 'mirror', 'pendant', 'ac', 'plant'],
  dining: ['table', 'chair', 'chair', 'chair', 'chair', 'pendant', 'curtain', 'picture', 'plant', 'clock', 'fridge'],
  office: ['desk', 'chair', 'shelf', 'curtain', 'floorlamp', 'picture', 'plant', 'rug', 'clock', 'ac'],
  baby: ['crib', 'dresser', 'curtain', 'rug', 'armchair', 'shelf', 'picture', 'pouf', 'floorlamp', 'clock'],
};

// per square metre, example prices
export const FLOORS = {
  laminate: { price: 18000, size: 1.6, c: '#a08463' }, planks: { price: 28000, size: 1.2, c: '#76553a' },
  herringbone: { price: 32000, size: 1.5, c: '#8a6544' }, porcelain: { price: 16000, size: 1.2, c: '#e4e2de' }, stone: { price: 24000, size: 2.2, c: '#c6b48e' },
};
export const PAINTS = ['#eeebe4', '#dccfbd', '#b9c0ae', '#93a39a', '#c79c86', '#a9b7c0', '#7c3a45', '#3d4a52'];
export const PAINT_PRICE = 4000;
