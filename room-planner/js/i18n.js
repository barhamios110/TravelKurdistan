const T = {
  en: {
    dir: 'ltr', brand: 'Zhûr', tagline: 'Plan your room in 3D and see the cost',
    startTitle: 'How big is your room?', width: 'Width', length: 'Length', height: 'Ceiling', m: 'm',
    startFurnished: 'Start with furniture', startEmpty: 'Start empty',
    items: 'Items', room: 'Room', list: 'Cost', shop: 'Shop', done: 'Done',
    all: 'All', living: 'Living room', bedroom: 'Bedroom', dining: 'Dining and desk', decor: 'Decor', light: 'Lamps and AC',
    search: 'Search items', noItems: 'No items match.', add: 'Add',
    view3d: '3D', plan: 'Plan', inside: 'Inside', day: 'Day', night: 'Night',
    hint3d: 'Drag to turn the room. Tap an item to move it.', hintIn: 'Drag to look around. Tap the floor to walk there.',
    size: 'Room size', doorsWindows: 'Doors and windows', addDoor: 'Add door', addWindow: 'Add window', owTip: 'Tap a door or window in the room, then drag it along the wall.',
    wall: 'Wall colour', floor: 'Floor', other: 'Other', rooms: 'My rooms', newRoom: 'New room', deleteRoom: 'Delete room', roomName: 'Room name', myRoom: 'My room',
    laminate: 'Oak laminate', planks: 'Dark planks', herringbone: 'Herringbone', porcelain: 'White porcelain', stone: 'Stone tile',
    total: 'Total', example: 'Example prices, not from real shops yet.', exTag: 'example', empty: 'Nothing here yet. Add items to see the cost.',
    paint: 'Wall paint', include: 'Count floor and paint', each: 'each', rate: '1 USD in IQD', copy: 'Copy list', copied: 'Copied', whatsapp: 'Send on WhatsApp', picture: 'Save picture',
    copyFail: 'Copy is blocked here. Select the text below.', budget: 'Your budget', left: 'left', over: 'over budget',
    rotate: 'Turn', turnLittle: 'Turn a little', duplicate: 'Copy', remove: 'Remove', narrower: 'Narrower', wider: 'Wider', up: 'Higher', down: 'Lower', undo: 'Undo', redo: 'Redo',
    overlap: 'Overlaps another item', blocks: 'Blocks the door', tooBig: 'Too big for this room', tallWin: 'Covers a window', door: 'Door', window: 'Window',
    noSpace: 'No free wall space for this', needWindow: 'Add a window first', sizeErr: 'Use 1.5 to 12 m, and a ceiling of 2.2 to 4.5 m',
    shopTitle: 'Your shop', shopIntro: 'Change the examples to what you really sell. Customers see your prices in their room.', shopName: 'Shop name', shopPhone: 'WhatsApp number', shopPhoneTip: 'with country code, like 964750…',
    price: 'Price, IQD', dims: 'Width × depth × height, cm', show: 'Show', newItem: 'Add your item', type: 'Looks like', nameEn: 'Name in English', nameKu: 'Name in Kurdish', colour: 'Colour', save: 'Save item',
    local: 'Saved on this device only for now.', exportB: 'Copy my catalogue', importB: 'Load a catalogue', importTip: 'Paste a copied catalogue here', load: 'Load', loaded: 'Catalogue loaded', badImport: 'This is not a catalogue from this app.', reset: 'Back to examples', resetSure: 'Tap again to erase your prices', need: 'Fill in a name, a price and the sizes',
    loading: 'Building your room', noGl: 'This browser cannot show 3D. Try the newest Chrome or Safari.', close: 'Close', area: 'Floor area',
  },
  ckb: {
    dir: 'rtl', brand: 'ژوور', tagline: 'ژوورەکەت بە 3D ڕێک بخە و تێچووەکەی ببینە',
    startTitle: 'ژوورەکەت چەند گەورەیە؟', width: 'پانی', length: 'درێژی', height: 'بەرزی سەقف', m: 'م',
    startFurnished: 'بە کەلوپەلەوە دەست پێ بکە', startEmpty: 'بە بەتاڵی دەست پێ بکە',
    items: 'کەلوپەل', room: 'ژوور', list: 'تێچوو', shop: 'دوکان', done: 'تەواو',
    all: 'هەموو', living: 'ژووری دانیشتن', bedroom: 'ژووری نووستن', dining: 'نانخواردن و نووسین', decor: 'دیکۆر', light: 'گڵۆپ و سپلیت',
    search: 'گەڕان بۆ کەلوپەل', noItems: 'هیچ نەدۆزرایەوە.', add: 'زیادکردن',
    view3d: '3D', plan: 'نەخشە', inside: 'ناوەوە', day: 'ڕۆژ', night: 'شەو',
    hint3d: 'ڕایبکێشە بۆ سووڕاندن. دەست لە کەلوپەلێک بدە بۆ جووڵاندنی.', hintIn: 'ڕایبکێشە بۆ سەیرکردنی دەوروبەر. دەست لە زەوی بدە بۆ ڕۆیشتن.',
    size: 'قەبارەی ژوور', doorsWindows: 'دەرگا و پەنجەرە', addDoor: 'دەرگا زیاد بکە', addWindow: 'پەنجەرە زیاد بکە', owTip: 'لە ژوورەکەدا دەست لە دەرگا یان پەنجەرە بدە و بەسەر دیوارەکەدا ڕایبکێشە.',
    wall: 'ڕەنگی دیوار', floor: 'زەوی', other: 'تر', rooms: 'ژوورەکانم', newRoom: 'ژووری نوێ', deleteRoom: 'سڕینەوەی ژوور', roomName: 'ناوی ژوور', myRoom: 'ژوورەکەم',
    laminate: 'لامینەیتی بەڕوو', planks: 'تەختەی تۆخ', herringbone: 'پارکێتی هێرینگبۆن', porcelain: 'پۆرسەلینی سپی', stone: 'کاشی بەرد',
    total: 'کۆی گشتی', example: 'نرخەکان نموونەن، هێشتا هی دوکانی ڕاستەقینە نین.', exTag: 'نموونە', empty: 'هێشتا هیچ نییە. کەلوپەل زیاد بکە بۆ بینینی تێچوو.',
    paint: 'بۆیەی دیوار', include: 'زەوی و بۆیەش هەژمار بکە', each: 'دانەی', rate: '١ دۆلار بە دینار', copy: 'لیستەکە کۆپی بکە', copied: 'کۆپی کرا', whatsapp: 'بە واتساپ بینێرە', picture: 'وێنە پاشەکەوت بکە',
    copyFail: 'لێرە کۆپیکردن ڕێگەپێدراو نییە. دەقەکەی خوارەوە هەڵبژێرە.', budget: 'بودجەکەت', left: 'ماوە', over: 'زیاترە لە بودجە',
    rotate: 'سووڕاندن', turnLittle: 'کەمێک سووڕاندن', duplicate: 'کۆپی', remove: 'لابردن', narrower: 'تەسکتر', wider: 'پانتر', up: 'بەرزتر', down: 'نزمتر', undo: 'گەڕانەوە', redo: 'دووبارە',
    overlap: 'لەگەڵ کەلوپەلێکی تر تێکەڵ بووە', blocks: 'ڕێی دەرگاکە دەگرێت', tooBig: 'بۆ ئەم ژوورە زۆر گەورەیە', tallWin: 'پەنجەرەکە دادەپۆشێت', door: 'دەرگا', window: 'پەنجەرە',
    noSpace: 'شوێنی بەتاڵ لەسەر دیوار نییە', needWindow: 'سەرەتا پەنجەرەیەک زیاد بکە', sizeErr: 'لە ١٫٥ تا ١٢ مەتر، بەرزی سەقفیش لە ٢٫٢ تا ٤٫٥ مەتر',
    shopTitle: 'دوکانەکەت', shopIntro: 'نموونەکان بگۆڕە بۆ ئەو شتانەی بەڕاستی دەیانفرۆشیت. کڕیار نرخەکانت لە ژوورەکەیدا دەبینێت.', shopName: 'ناوی دوکان', shopPhone: 'ژمارەی واتساپ', shopPhoneTip: 'لەگەڵ کۆدی وڵات، وەک 964750…',
    price: 'نرخ بە دینار', dims: 'پانی × قووڵی × بەرزی بە سم', show: 'پیشاندان', newItem: 'کاڵای خۆت زیاد بکە', type: 'لە چی دەچێت', nameEn: 'ناو بە ئینگلیزی', nameKu: 'ناو بە کوردی', colour: 'ڕەنگ', save: 'پاشەکەوتکردنی کاڵا',
    local: 'لە ئێستادا تەنها لەسەر ئەم ئامێرە پاشەکەوت دەبێت.', exportB: 'کۆپیکردنی کاتەلۆگەکەم', importB: 'هێنانی کاتەلۆگ', importTip: 'کاتەلۆگی کۆپیکراو لێرە دابنێ', load: 'هێنان', loaded: 'کاتەلۆگەکە هێنرا', badImport: 'ئەمە کاتەلۆگی ئەم ئەپە نییە.', reset: 'گەڕانەوە بۆ نموونەکان', resetSure: 'دووبارە دەست لێ بدە بۆ سڕینەوەی نرخەکانت', need: 'ناو و نرخ و قەبارەکان پڕ بکەرەوە',
    loading: 'ژوورەکەت دروست دەکرێت', noGl: 'ئەم وێبگەڕە 3D پیشان نادات. نوێترین Chrome یان Safari تاقی بکەرەوە.', close: 'داخستن', area: 'ڕووبەری زەوی',
  },
};
export let lang = 'en';
export const setLang = l => { lang = T[l] ? l : 'en'; };
export const t = k => T[lang][k] ?? T.en[k] ?? k;
export const nameOf = p => p.name[lang] || p.name.en || p.name.ckb;
// people here type both 3.5 and ٣٫٥
export const num = s => parseFloat(String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٬\s]/g, '').replace(/٫/g, '.').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
