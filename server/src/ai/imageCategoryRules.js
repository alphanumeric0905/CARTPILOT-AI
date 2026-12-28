// Fine-grained Product Taxonomy, Out-of-Catalogue Guard, and Confusable-Object Disambiguation
// Designed to prevent ImageNet-1k blind spots (e.g., phone cover misclassified as purse, wallet, or mailbox)
// and ensure unrelated objects never masquerade as high-confidence shopping matches.

export function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function hasPhrase(haystack, phrase) {
  if (!haystack || !phrase) return false;
  return new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i').test(haystack);
}

// Explicit non-catalogue / everyday background objects that ImageNet frequently predicts.
// When these dominate the prediction (without strong product text override), CartPilot MUST
// respond honestly with "no close match found" rather than mapping them to bags/accessories.
export const OUT_OF_CATALOG_OBJECTS = [
  'mailbox', 'letter box', 'letterbox', 'postbox', 'post box', 'mail box',
  'fire hydrant', 'parking meter', 'traffic light', 'street sign', 'stop sign',
  'trash can', 'garbage can', 'ashcan', 'dustbin', 'dumpster', 'manhole cover',
  'birdhouse', 'birdfeeder', 'picket fence', 'chainlink fence', 'pay-phone',
  'toilet seat', 'urinal', 'bathtub', 'washbasin', 'plunger', 'radiator',
  'window screen', 'garage door', 'sliding door', 'barn', 'church', 'castle',
  'lighthouse', 'suspension bridge', 'steel arch bridge', 'pier', 'fountain',
  'airplane', 'airliner', 'warplane', 'helicopter', 'train', 'locomotive', 'subway',
  'boat', 'ship', 'canoe', 'sailboat', 'tank', 'tractor', 'ambulance', 'fire engine',
  'golden retriever', 'labrador', 'beagle', 'poodle', 'husky', 'chihuahua', 'pug',
  'tabby', 'persian cat', 'siamese cat', 'egyptian cat', 'tiger', 'lion', 'elephant',
  'horse', 'cow', 'sheep', 'goat', 'zebra', 'giraffe', 'monkey', 'bear', 'rabbit',
  'bird', 'parrot', 'eagle', 'owl', 'penguin', 'duck', 'chicken', 'flamingo',
  'spider', 'butterfly', 'bee', 'beetle', 'ladybug', 'grasshopper', 'dragonfly',
  'fish', 'shark', 'goldfish', 'whale', 'dolphin', 'frog', 'turtle', 'snake', 'lizard',
  'mushroom', 'daisy', 'sunflower', 'rose', 'tulip', 'palm tree', 'pine tree',
  'mountain', 'volcano', 'cliff', 'valley', 'seashore', 'lakeside', 'coral reef',
  'comic book', 'crossword puzzle', 'web site', 'menu', 'envelope', 'scoreboard',
];

// Fine-grained subcategory taxonomy mapping ImageNet / Vision LLM / User text labels
// to both CartPilot's catalogue category AND a specific productType for sharp reranking.
export const PRODUCT_TYPE_RULES = [
  {
    type: 'phone_cover',
    label: 'Phone Cover / Case',
    cat: 'accessories',
    terms: [
      'phone cover', 'phone case', 'mobile cover', 'mobile case', 'back cover',
      'smartphone case', 'iphone case', 'samsung case', 'silicone case',
      'transparent case', 'clear case', 'bumper case', 'flip cover', 'magsafe case',
      'cellphone case', 'mobile back cover', 'screen guard', 'screen protector', 'tempered glass',
      'holster', 'cigarette case',
    ],
    // Weak ImageNet labels that sometimes fire on phone covers (never sufficient alone to claim phone_cover)
    weakImageNetAliases: ['wallet', 'billfold', 'purse', 'pencil box', 'packet', 'binder', 'book jacket', 'hard disc'],
    productMatchTerms: ['case', 'cover', 'bumper', 'silicone', 'protector', 'magsafe', 'guard', 'iphone', 'phone', 'sleeve'],
    weight: 1.25,
  },
  {
    type: 'smartphone',
    label: 'Smartphone',
    cat: 'smartphones',
    terms: [
      'smartphone', 'mobile phone', 'cellphone', 'cellular telephone', 'cellular phone',
      'iphone', 'android phone', '5g phone', 'oneplus', 'galaxy', 'pixel', 'redmi', 'realme',
      'hand-held computer', 'handheld computer', 'ipod', 'mobile', 'phone',
    ],
    productMatchTerms: ['smartphone', '5g', 'phone', 'iphone', 'galaxy', 'oneplus', 'redmi', 'pixel', 'mobile'],
    weight: 1.1,
  },
  {
    type: 'tablet',
    label: 'Tablet',
    cat: 'tablets',
    terms: ['tablet', 'ipad', 'ebook reader', 'kindle', 'slate', 'tab'],
    productMatchTerms: ['tablet', 'ipad', 'tab', 'pad'],
    weight: 1.1,
  },
  {
    type: 'laptop',
    label: 'Laptop',
    cat: 'laptops',
    terms: [
      'laptop', 'laptop computer', 'notebook', 'notebook computer', 'macbook',
      'ultrabook', 'netbook', 'chromebook', 'gaming laptop', 'workstation',
      'personal computer', 'desktop computer',
    ],
    productMatchTerms: ['laptop', 'book', 'macbook', 'ultrabook', 'notebook', 'ram', 'ssd'],
    weight: 1.15,
  },
  {
    type: 'monitor',
    label: 'Monitor / Display',
    cat: 'monitors',
    terms: [
      'monitor', 'computer monitor', 'desktop display', 'flat screen', 'television',
      'television system', 'crt screen', 'screen', 'display', 'oscilloscope', 'tv',
    ],
    productMatchTerms: ['monitor', 'display', 'ips', 'hz', '4k', 'qhd', 'fhd', 'inch'],
    weight: 1.05,
  },
  {
    type: 'keyboard',
    label: 'Keyboard',
    cat: 'keyboards',
    terms: [
      'computer keyboard', 'keyboard', 'typewriter keyboard', 'typewriter',
      'space bar', 'mechanical keyboard', 'wireless keyboard', 'keypad',
    ],
    productMatchTerms: ['keyboard', 'mechanical', 'switches', 'keycap', 'wireless', 'tkl'],
    weight: 1.2,
  },
  {
    type: 'mouse',
    label: 'Mouse',
    cat: 'mice',
    terms: ['computer mouse', 'wireless mouse', 'gaming mouse', 'mouse', 'trackpad', 'joystick'],
    productMatchTerms: ['mouse', 'dpi', 'ergonomic', 'wireless', 'gaming'],
    weight: 1.2,
  },
  {
    type: 'webcam',
    label: 'Webcam / Camera',
    cat: 'webcams',
    terms: ['webcam', 'web cam', 'digital camera', 'reflex camera', 'polaroid camera', 'camcorder', 'camera lens', 'camera'],
    productMatchTerms: ['webcam', 'camera', '1080p', '4k', 'hd', 'autofocus'],
    weight: 1.15,
  },
  {
    type: 'dock',
    label: 'Dock / USB Hub',
    cat: 'docks',
    terms: ['docking station', 'usb hub', 'multiport hub', 'dock', 'modem', 'router', 'hard drive', 'hard disc', 'flash drive', 'network switch'],
    productMatchTerms: ['dock', 'hub', 'usb-c', 'multiport', 'ethernet', 'adapter'],
    weight: 1.1,
  },
  {
    type: 'headphones',
    label: 'Headphones / Earbuds / Audio',
    cat: 'audio',
    terms: [
      'headphone', 'headphones', 'headset', 'earphone', 'earphones', 'earbuds', 'airpods',
      'loudspeaker', 'speaker', 'soundbar', 'subwoofer', 'microphone', 'mike', 'boombox',
      'radio', 'cd player', 'cassette player', 'tape player', 'audio', 'stethoscope',
    ],
    productMatchTerms: ['headphone', 'headset', 'earbud', 'earphone', 'airpod', 'speaker', 'anc', 'sound', 'audio'],
    weight: 1.15,
  },
  {
    type: 'charger',
    label: 'Charger / Power Accessory',
    cat: 'accessories',
    terms: [
      'charger', 'power bank', 'gan charger', 'charging cable', 'usb cable',
      'wireless charger', 'adapter plug', 'power adapter', 'magsafe charger',
      'laptop stand', 'desk mat', 'mousepad', 'tripod', 'selfie stick',
      'plug', 'battery', 'cable',
    ],
    productMatchTerms: ['charger', 'power bank', 'watt', 'gan', 'cable', 'adapter', 'stand', 'mat', 'selfie', 'wireless'],
    weight: 1.05,
  },
  {
    type: 'watch',
    label: 'Watch / Smartwatch',
    cat: 'watches',
    terms: [
      'wristwatch', 'smartwatch', 'smart watch', 'analog watch', 'digital watch',
      'watch', 'watches', 'stopwatch', 'chronometer', 'timepiece', 'pocket watch',
      'digital clock', 'wall clock', 'analog clock', 'clock',
    ],
    productMatchTerms: ['watch', 'smartwatch', 'amoled', 'chronograph', 'strap', 'dial', 'rolex'],
    weight: 1.2,
  },
  {
    type: 'wallet',
    label: 'Wallet',
    cat: 'bags-luggage',
    terms: ['wallet', 'billfold', 'card holder', 'cardholder', 'money clip'],
    productMatchTerms: ['wallet', 'leather', 'card', 'bifold', 'clutch'],
    weight: 0.9, // moderate weight because ImageNet sometimes confuses phone covers with wallets
  },
  {
    type: 'purse',
    label: 'Purse / Handbag',
    cat: 'bags-luggage',
    terms: ['purse', 'handbag', 'shoulder bag', 'clutch', 'tote bag', 'tote', 'satchel', 'evening bag'],
    productMatchTerms: ['purse', 'handbag', 'tote', 'clutch', 'bag', 'shoulder', 'leather', 'prada', 'gucci', 'lavie'],
    weight: 0.95,
  },
  {
    type: 'backpack',
    label: 'Backpack / Luggage',
    cat: 'bags-luggage',
    terms: ['backpack', 'knapsack', 'rucksack', 'school bag', 'laptop bag', 'suitcase', 'luggage', 'duffel', 'briefcase', 'mailbag'],
    productMatchTerms: ['backpack', 'luggage', 'suitcase', 'bag', 'duffel', 'briefcase', 'travel', 'trolley'],
    weight: 1.15,
  },
  {
    type: 'shoes',
    label: 'Shoes / Footwear',
    cat: 'footwear',
    terms: [
      'running shoe', 'sneaker', 'sneakers', 'athletic shoe', 'shoe', 'shoes',
      'boot', 'boots', 'sandal', 'sandals', 'loafer', 'loafers', 'heel', 'heels',
      'high heel', 'clog', 'footwear', 'trainer', 'slipper', 'flip-flop', 'cowboy boot', 'combat boot',
    ],
    productMatchTerms: ['shoe', 'sneaker', 'runner', 'boot', 'sandal', 'loafer', 'heel', 'footwear', 'nike', 'puma', 'adidas'],
    weight: 1.2,
  },
  {
    type: 'mens_clothing',
    label: "Men's Clothing",
    cat: 'mens-fashion',
    terms: [
      'mens shirt', 'cotton shirt', 'formal shirt', 'polo', 'jersey', 't-shirt', 'tshirt', 'tee shirt',
      'shirt', 'suit', 'blazer', 'jacket', 'bomber', 'hoodie', 'sweater', 'jeans', 'blue jean',
      'denim', 'trousers', 'pants', 'sweatshirt', 'cargo', 'cardigan', 'tie', 'bow tie', 'menswear',
    ],
    productMatchTerms: ['shirt', 'polo', 'jacket', 'jeans', 'trouser', 'hoodie', 'tee', 'cotton', 'slim', 'men'],
    weight: 1.0,
  },
  {
    type: 'womens_clothing',
    label: "Women's Clothing",
    cat: 'womens-fashion',
    terms: [
      'dress', 'gown', 'skirt', 'miniskirt', 'overskirt', 'blouse', 'midi dress',
      'crop top', 'wrap dress', 'women top', 'evening dress', 'sundress', 'trench coat', 'poncho',
      'kimono', 'swimsuit', 'cardigan',
    ],
    productMatchTerms: ['dress', 'gown', 'skirt', 'top', 'blouse', 'midi', 'women', 'floral', 'frock'],
    weight: 1.0,
  },
  {
    type: 'ethnic_wear',
    label: 'Ethnic Wear / Kurta / Saree',
    cat: 'ethnic-wear',
    terms: ['saree', 'sari', 'kurta', 'kurti', 'salwar', 'dupatta', 'lehenga', 'anarkali', 'sherwani', 'ethnic wear', 'indian dress', 'shawl', 'sarong'],
    productMatchTerms: ['saree', 'kurta', 'kurti', 'lehenga', 'anarkali', 'ethnic', 'silk', 'festive'],
    weight: 1.15,
  },
  {
    type: 'chair',
    label: 'Ergonomic / Office Chair',
    cat: 'chairs',
    terms: ['office chair', 'swivel chair', 'ergonomic chair', 'desk chair', 'gaming chair', 'armchair', 'chair', 'rocking chair', 'folding chair'],
    productMatchTerms: ['chair', 'ergonomic', 'lumbar', 'mesh', 'recline', 'office', 'gaming'],
    weight: 1.1,
  },
  {
    type: 'furniture',
    label: 'Furniture',
    cat: 'home-furniture',
    terms: ['sofa', 'couch', 'studio couch', 'bed', 'four-poster', 'dining table', 'desk', 'table', 'bookcase', 'wardrobe', 'cabinet', 'stool', 'sideboard', 'dresser', 'furniture'],
    productMatchTerms: ['sofa', 'bed', 'table', 'desk', 'cabinet', 'shelf', 'wardrobe', 'wood', 'chair'],
    weight: 0.95,
  },
  {
    type: 'decor',
    label: 'Home Decor',
    cat: 'home-decor',
    terms: ['vase', 'candle', 'pillow', 'cushion', 'mirror', 'picture frame', 'flowerpot', 'lamp', 'table lamp', 'lampshade', 'curtain', 'rug', 'doormat', 'quilt', 'decor', 'ornament'],
    productMatchTerms: ['vase', 'lamp', 'candle', 'cushion', 'mirror', 'frame', 'plant', 'decor', 'swing'],
    weight: 1.0,
  },
  {
    type: 'bottle',
    label: 'Water Bottle / Flask',
    cat: 'kitchen',
    terms: ['water bottle', 'flask', 'thermos', 'insulated bottle', 'sipper', 'steel bottle', 'tumbler', 'vacuum flask', 'canteen', 'bottle'],
    productMatchTerms: ['bottle', 'flask', 'thermos', 'steel', 'sipper', 'insulated', 'litre', 'ml'],
    weight: 0.95,
  },
  {
    type: 'kitchenware',
    label: 'Kitchen & Appliances',
    cat: 'kitchen',
    terms: [
      'electric kettle', 'kettle', 'air fryer', 'coffeepot', 'espresso maker', 'espresso',
      'coffee maker', 'toaster', 'microwave', 'blender', 'mixer', 'frying pan', 'skillet',
      'wok', 'saucepan', 'pot', 'dutch oven', 'crock pot', 'mug', 'coffee mug', 'teapot',
      'plate', 'bowl', 'mixing bowl', 'spatula', 'ladle', 'whisk', 'strainer', 'cleaver',
      'utensil', 'cookware', 'stove', 'refrigerator', 'knife',
    ],
    productMatchTerms: ['kettle', 'fryer', 'pan', 'pot', 'mug', 'bowl', 'plate', 'mixer', 'knife', 'spoon', 'kitchen', 'cook'],
    weight: 1.05,
  },
  {
    type: 'sunglasses',
    label: 'Sunglasses',
    cat: 'sunglasses',
    terms: ['sunglasses', 'sunglass', 'dark glasses', 'shades', 'spectacles', 'eyewear', 'aviator'],
    productMatchTerms: ['sunglass', 'shades', 'aviator', 'uv', 'polar', 'eyewear'],
    weight: 1.2,
  },
  {
    type: 'jewellery',
    label: 'Jewellery',
    cat: 'jewellery',
    terms: ['necklace', 'earring', 'earrings', 'bracelet', 'bangle', 'pendant', 'brooch', 'tiara', 'ring', 'jewellery', 'jewelry'],
    productMatchTerms: ['necklace', 'earring', 'bracelet', 'ring', 'gold', 'silver', 'pendant', 'bangle'],
    weight: 1.1,
  },
  {
    type: 'beauty',
    label: 'Beauty & Skincare',
    cat: 'beauty',
    terms: [
      'lipstick', 'lip gloss', 'mascara', 'foundation', 'serum', 'sunscreen', 'moisturizer',
      'lotion', 'cream', 'face wash', 'cleanser', 'skincare', 'makeup', 'cosmetic', 'cosmetics',
      'nail polish', 'hair spray', 'face powder', 'soap dispenser', 'dropper', 'hair dryer',
    ],
    productMatchTerms: ['serum', 'sunscreen', 'cream', 'lipstick', 'mascara', 'lotion', 'nail', 'powder', 'palette', 'skin', 'spf'],
    weight: 1.05,
  },
  {
    type: 'fragrance',
    label: 'Perfume / Fragrance',
    cat: 'fragrances',
    terms: ['perfume', 'parfum', 'cologne', 'fragrance', 'eau de parfum', 'deodorant', 'atomizer', 'scent', 'spray bottle'],
    productMatchTerms: ['perfume', 'parfum', 'eau', 'cologne', 'fragrance', 'scent', 'dior', 'chanel', 'gucci', 'calvin', 'spray'],
    weight: 1.1,
  },
  {
    type: 'cricket',
    label: 'Cricket Gear',
    cat: 'sports-fitness',
    terms: ['cricket bat', 'cricket ball', 'cricket stumps', 'stumps', 'wicket', 'batting gloves', 'batting pads', 'cricket helmet', 'kit bag', 'cricket'],
    productMatchTerms: ['cricket', 'bat', 'stumps', 'wicket', 'gloves', 'pads', 'helmet', 'willow'],
    weight: 1.25,
  },
  {
    type: 'sports',
    label: 'Sports & Fitness',
    cat: 'sports-fitness',
    terms: [
      'dumbbell', 'barbell', 'yoga mat', 'yoga', 'basketball', 'soccer ball', 'football',
      'tennis ball', 'baseball', 'volleyball', 'golf ball', 'ping-pong ball', 'badminton',
      'racket', 'bicycle', 'fitness', 'workout', 'gym',
    ],
    productMatchTerms: ['dumbbell', 'yoga', 'ball', 'bat', 'racket', 'gym', 'fitness', 'sports', 'golf', 'tennis'],
    weight: 1.1,
  },
  {
    type: 'groceries',
    label: 'Groceries & Food',
    cat: 'groceries',
    terms: [
      'oats', 'muesli', 'cornflakes', 'corn flakes', 'cereal', 'peanut butter', 'honey', 'jam',
      'coffee', 'tea', 'almonds', 'nuts', 'protein bar', 'apple', 'orange', 'banana', 'strawberry',
      'lemon', 'mango', 'milk', 'bread', 'chocolate', 'biscuit', 'snack', 'grocery', 'groceries',
      'broccoli', 'cucumber', 'tomato', 'juice', 'food',
    ],
    productMatchTerms: ['oats', 'muesli', 'corn', 'peanut', 'honey', 'jam', 'coffee', 'tea', 'almond', 'protein', 'apple', 'milk', 'juice', 'egg'],
    weight: 1.0,
  },
  {
    type: 'automotive',
    label: 'Automotive & Helmets',
    cat: 'automotive',
    terms: ['motorcycle', 'scooter', 'moped', 'crash helmet', 'bike helmet', 'car', 'sports car', 'convertible', 'sedan', 'suv', 'tire', 'wheel', 'automotive'],
    productMatchTerms: ['helmet', 'car', 'bike', 'motorcycle', 'scooter', 'tire', 'suv', 'dodge', 'chrysler'],
    weight: 1.05,
  },
];

export const COLOR_SYNONYMS = [
  'black', 'white', 'blue', 'navy', 'red', 'maroon', 'green', 'olive', 'pink',
  'purple', 'yellow', 'gold', 'silver', 'grey', 'gray', 'brown', 'tan', 'orange',
  'ivory', 'cream', 'beige', 'rose', 'transparent', 'clear',
];

export const STYLE_ATTRIBUTES = [
  'transparent', 'clear', 'matte', 'glossy', 'silicone', 'leather', 'hard', 'soft',
  'magnetic', 'magsafe', 'wireless', 'wired', 'bluetooth', 'mechanical', 'ergonomic',
  'waterproof', 'lightweight', 'slim', 'rugged', 'cotton', 'silk', 'oversized', 'printed',
  'stainless', 'insulated', 'wooden', 'metallic', 'glass', 'ceramic', 'gaming', 'formal', 'casual',
];

export function matchProductTypesFromText(weightedItems = []) {
  const typeScores = {};
  const catScores = {};

  for (const raw of weightedItems) {
    const label = String(raw?.className || raw || '').toLowerCase();
    const weight = Number(raw?.probability) > 0 ? Number(raw.probability) : 0.75;
    if (!label) continue;

    for (const rule of PRODUCT_TYPE_RULES) {
      for (const term of rule.terms) {
        if (hasPhrase(label, term)) {
          const phraseBoost = term.includes(' ') ? 1.45 : term.length >= 7 ? 1.15 : 1.0;
          const genericPenalty = ['bottle', 'box', 'packet', 'table', 'lamp', 'chain', 'ring', 'phone', 'tie', 'mobile', 'bag'].includes(term) ? 0.55 : 1.0;
          const pts = weight * rule.weight * phraseBoost * genericPenalty;
          typeScores[rule.type] = Math.max(typeScores[rule.type] || 0, pts);
          catScores[rule.cat] = (catScores[rule.cat] || 0) + pts;
        }
      }
    }
  }

  const rankedTypes = Object.entries(typeScores)
    .map(([type, score]) => {
      const rule = PRODUCT_TYPE_RULES.find((r) => r.type === type);
      return { type, label: rule?.label || type, cat: rule?.cat, score, rule };
    })
    .sort((a, b) => b.score - a.score);

  const rankedCats = Object.entries(catScores)
    .map(([cat, score]) => ({ cat, score }))
    .sort((a, b) => b.score - a.score);

  return { rankedTypes, rankedCats };
}

export function detectOutOfCatalogue(predictedLabels = []) {
  if (!Array.isArray(predictedLabels) || predictedLabels.length === 0) return null;
  let oocScore = 0;
  let oocLabel = null;

  for (let i = 0; i < Math.min(4, predictedLabels.length); i++) {
    const pred = predictedLabels[i];
    const text = String(pred?.className || '').toLowerCase();
    const prob = Number(pred?.probability) || 0;
    const hit = OUT_OF_CATALOG_OBJECTS.find((o) => hasPhrase(text, o));
    if (hit) {
      const rankWeight = i === 0 ? 1.0 : i === 1 ? 0.7 : 0.45;
      if (prob * rankWeight > oocScore) {
        oocScore = prob * rankWeight;
        oocLabel = hit;
      }
    }
  }

  // Also compare strongest valid shopping prediction
  const { rankedTypes } = matchProductTypesFromText(predictedLabels);
  const bestShopScore = rankedTypes[0]?.score || 0;

  // Mailbox / hydrant / animal / monument strongly beats any shopping guess
  if (oocLabel && oocScore >= 0.22 && oocScore >= bestShopScore * 0.65) {
    return {
      isOutOfCatalogue: true,
      detectedObject: oocLabel,
      confidence: Number(Math.min(0.99, oocScore).toFixed(2)),
    };
  }
  return null;
}

export function parseRefinementText(text = '') {
  const lower = String(text || '').toLowerCase().replace(/,/g, ' ');
  let maxPrice = null;
  const kMatch = lower.match(/(?:under|below|max|within|less than|₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) maxPrice = Math.round(Number(kMatch[1]) * 1000);
  else {
    const rMatch = lower.match(/(?:under|below|max|within|less than|₹|rs\.?|inr)\s*(\d{2,7})/);
    if (rMatch) maxPrice = Math.round(Number(rMatch[1]));
  }
  const stopWords = new Set([
    'find', 'something', 'similar', 'like', 'this', 'under', 'below', 'with', 'for', 'the', 'and',
    'show', 'me', 'want', 'need', 'look', 'looking', 'give', 'within', 'less', 'than', 'price',
    'rs', 'inr', 'max', 'item', 'product', 'preferably', 'prefer', 'please', 'maybe', 'some', 'a', 'an', 'in', 'of',
  ]);
  const tokens = lower.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+$/.test(t));
  const colors = tokens.filter((t) => COLOR_SYNONYMS.includes(t));
  const attributes = tokens.filter((t) => STYLE_ATTRIBUTES.includes(t));
  const { rankedTypes, rankedCats } = matchProductTypesFromText([{ className: lower, probability: 1.0 }]);

  return {
    maxPrice,
    tokens,
    colors,
    attributes,
    productType: rankedTypes[0] || null,
    categoryMatches: rankedCats,
  };
}

// Resolve final recognized category & product type with confusable-object disambiguation
// (prevents phone covers from being mapped to purses, wallets, or mailboxes!).
export function resolveVisualRecognition({
  exactHit = null,
  nearExactHit = null,
  visionResult = null,
  predictedLabels = [],
  filenameText = '',
  parsedRef = null,
  fingerprint = null,
  categoryFilter = '',
}) {
  const notes = [];
  const mlRes = matchProductTypesFromText(predictedLabels);
  const fileRes = matchProductTypesFromText(filenameText ? [{ className: filenameText, probability: 0.85 }] : []);
  const ooc = detectOutOfCatalogue(predictedLabels);

  const topMl = mlRes.rankedTypes[0] || null;
  const secondMl = mlRes.rankedTypes[1] || null;
  const rawTopProb = Number(predictedLabels[0]?.probability) || 0;
  const isMultiObjectAmbiguous = Boolean(
    topMl &&
      secondMl &&
      topMl.cat !== secondMl.cat &&
      secondMl.score >= topMl.score * 0.72 &&
      topMl.score < 0.85
  );

  // Explicit filter selected by user
  if (categoryFilter) {
    return {
      category: categoryFilter,
      productType: parsedRef?.productType?.cat === categoryFilter ? parsedRef.productType : null,
      confidence: 0.98,
      source: 'user_filter',
      isOutOfCatalogue: false,
      ambiguous: false,
      disambiguationNotes: notes,
    };
  }

  // Exact or near-exact catalogue image ALWAYS determines the true category
  if (exactHit) {
    return {
      category: exactHit.product.category,
      productType: null,
      confidence: 1.0,
      source: 'exact_image_match',
      isOutOfCatalogue: false,
      ambiguous: false,
      disambiguationNotes: ['Matched exact product image from CartPilot catalogue.'],
    };
  }
  if (nearExactHit) {
    return {
      category: nearExactHit.product.category,
      productType: null,
      confidence: 0.94,
      source: 'near_duplicate_match',
      isOutOfCatalogue: false,
      ambiguous: false,
      disambiguationNotes: ['Matched near-duplicate product image layout from CartPilot catalogue.'],
    };
  }

  // Vision LLM (when configured) produces strong semantic product-type & category understanding
  if (visionResult?.category && visionResult.category !== 'unknown') {
    const vText = [visionResult.objectName, visionResult.productType, ...(visionResult.keywords || [])].filter(Boolean).join(' ');
    const vMatch = matchProductTypesFromText([{ className: vText, probability: 1.0 }]);
    return {
      category: visionResult.category,
      productType: vMatch.rankedTypes[0] || null,
      confidence: Number(visionResult.confidence || 0.9),
      source: 'vision_llm',
      isOutOfCatalogue: Boolean(visionResult.isOutOfCatalogue),
      detectedObject: visionResult.objectName || visionResult.productType || null,
      ambiguous: false,
      disambiguationNotes: visionResult.isOutOfCatalogue
        ? [`Detected "${visionResult.objectName || 'non-catalogue object'}" which is not stocked in CartPilot's catalogue.`]
        : [],
    };
  }

  // Confusable-object disambiguation:
  // If user text refinement names a specific product type (e.g. "phone cover", "transparent case")
  // AND ImageNet is either ambiguous, out-of-catalogue (mailbox), or guessed a known alias (purse/wallet/holster):
  const refType = parsedRef?.productType || null;
  if (refType) {
    const mlWeakOrConfusable =
      !topMl ||
      topMl.score < 0.72 ||
      isMultiObjectAmbiguous ||
      Boolean(ooc) ||
      (refType.type === 'phone_cover' &&
        (topMl.type === 'wallet' || topMl.type === 'purse' || topMl.type === 'smartphone' || topMl.type === 'backpack'));

    if (mlWeakOrConfusable) {
      if (refType.type === 'phone_cover' && (topMl?.type === 'purse' || topMl?.type === 'wallet' || ooc)) {
        notes.push(
          `Disambiguated as Phone Cover / Case (overriding ambiguous "${ooc?.detectedObject || topMl?.label}" visual cue using your description).`
        );
      }
      return {
        category: refType.cat,
        productType: refType,
        confidence: 0.86,
        source: 'visual_plus_text_disambiguation',
        isOutOfCatalogue: false,
        ambiguous: false,
        disambiguationNotes: notes,
      };
    }

    // If visual prediction IS strongly confident in a DIFFERENT category (e.g. clear laptop photo + user types "black"),
    // DO NOT let generic text override the clearly recognized visual category!
    if (topMl.cat !== refType.cat && rawTopProb >= 0.65) {
      notes.push(`Kept visually recognized category (${topMl.label}) rather than overriding with text.`);
    }
  }

  // Out-of-catalogue guard (mailbox, fire hydrant, animal, monument, etc.)
  if (ooc) {
    // Special case: if filename explicitly says phone case/cover, respect it as user upload hint
    if (fileRes.rankedTypes[0]?.type === 'phone_cover') {
      notes.push(`Detected ambiguous "${ooc.detectedObject}" visual cue; matched Phone Cover / Case from image metadata.`);
      return {
        category: 'accessories',
        productType: fileRes.rankedTypes[0],
        confidence: 0.72,
        source: 'filename_disambiguation',
        isOutOfCatalogue: false,
        ambiguous: true,
        disambiguationNotes: notes,
      };
    }
    return {
      category: null,
      productType: null,
      confidence: ooc.confidence,
      source: 'out_of_catalogue_guard',
      isOutOfCatalogue: true,
      detectedObject: ooc.detectedObject,
      ambiguous: false,
      disambiguationNotes: [
        `Image appears to show a "${ooc.detectedObject}", which does not match any product category stocked in CartPilot's catalogue.`,
      ],
    };
  }

  // Special phone-cover vs wallet/purse visual check when aspect ratio is tall/phone-shaped
  if (
    topMl &&
    (topMl.type === 'purse' || topMl.type === 'wallet') &&
    fingerprint?.aspectRatio &&
    fingerprint.aspectRatio >= 0.42 &&
    fingerprint.aspectRatio <= 0.68 &&
    mlRes.rankedTypes.some((t) => t.type === 'smartphone' || t.type === 'phone_cover')
  ) {
    const phoneCoverRule = PRODUCT_TYPE_RULES.find((r) => r.type === 'phone_cover');
    notes.push('Tall phone-proportioned object with phone/case cues — prioritizing Phone Covers & Smartphones over bags.');
    return {
      category: 'accessories',
      productType: { type: 'phone_cover', label: 'Phone Cover / Case', cat: 'accessories', score: 0.68, rule: phoneCoverRule },
      confidence: 0.64,
      source: 'aspect_disambiguation',
      isOutOfCatalogue: false,
      ambiguous: true,
      disambiguationNotes: notes,
    };
  }

  if (topMl && topMl.score >= 0.25) {
    if (isMultiObjectAmbiguous) {
      notes.push(`Multiple object cues detected (${topMl.label} vs ${secondMl.label}). Refine with a 1–2 word hint for sharper results.`);
    }
    return {
      category: topMl.cat,
      productType: topMl,
      confidence: Number(Math.min(0.95, Math.max(0.32, rawTopProb > 0 ? rawTopProb : topMl.score)).toFixed(2)),
      source: 'mobilenet_v2',
      isOutOfCatalogue: false,
      ambiguous: isMultiObjectAmbiguous,
      alternativeTypes: isMultiObjectAmbiguous ? [topMl.label, secondMl.label] : [],
      disambiguationNotes: notes,
    };
  }

  if (fileRes.rankedTypes[0]) {
    return {
      category: fileRes.rankedTypes[0].cat,
      productType: fileRes.rankedTypes[0],
      confidence: 0.58,
      source: 'filename_hint',
      isOutOfCatalogue: false,
      ambiguous: true,
      disambiguationNotes: ['Identified likely category from image name because visual cues were inconclusive.'],
    };
  }

  return {
    category: null,
    productType: null,
    confidence: 0,
    source: 'unresolved',
    isOutOfCatalogue: false,
    ambiguous: true,
    disambiguationNotes: [],
  };
}

export function productMatchesProductType(product, productType) {
  if (!productType?.rule?.productMatchTerms?.length) return 0;
  const hay = `${product.name} ${product.subcategory || ''} ${(product.tags || []).join(' ')}`.toLowerCase();
  const hits = productType.rule.productMatchTerms.filter((t) => hasPhrase(hay, t)).length;
  return hits;
}
