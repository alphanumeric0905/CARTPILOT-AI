import { formatINR } from '../utils/ids.js';
import { checkBasketCompatibility } from './compatibilityEngine.js';
import { scoreProductFit, scoreBasketFit } from './scoringEngine.js';
import { generateText, isLlmConfigured } from './llmClient.js';
import { classifyRequestScope, generateDynamicCollectionSlots } from './catalogExplorer.js';

export const ALL_CATEGORIES = [
  'laptops', 'smartphones', 'tablets', 'monitors', 'keyboards', 'mice', 'webcams', 'chairs', 'docks',
  'audio', 'watches', 'accessories', 'mens-fashion', 'womens-fashion', 'ethnic-wear', 'footwear',
  'bags-luggage', 'jewellery', 'sunglasses', 'beauty', 'fragrances', 'home-furniture', 'home-decor',
  'kitchen', 'sports-fitness', 'groceries', 'automotive',
];

const NON_EDIBLE_REGEX = /\b(cat food|dog food|pet food|tissue|toilet|paper towel|napkin|soap|detergent|shampoo)\b/i;
const RAW_MEAT_OR_SPICE_REGEX = /\b(beef|pork|chicken meat|fish steak|steak|raw meat|chili pepper|green chili|red onions|onions|potatoes|garlic|cooking oil)\b/i;

const COLOR_WORDS = [
  'black', 'white', 'blue', 'navy', 'red', 'maroon', 'green', 'olive', 'pink', 'purple',
  'yellow', 'gold', 'silver', 'grey', 'gray', 'brown', 'tan', 'orange', 'ivory', 'cream',
];

const KNOWN_BRANDS = [
  'ApexCompute', 'AstraTech', 'Veloce', 'KeyCraft', 'ErgoNest', 'OptiView', 'NovaWave', 'VoltEdge', 'PulseGear',
  'Apple', 'Samsung', 'OnePlus', 'Xiaomi', 'boAt', 'Noise', 'Titan', "Levi's", 'Roadster', 'U.S. Polo Assn.',
  'Allen Solly', 'Biba', 'ShreeVastra', 'Manyavar', 'Vero Moda', 'H&M', 'Nike', 'Puma', 'Campus',
  'American Tourister', 'Lavie', 'Minimalist', 'Dot & Key', 'Bella Vita', 'Philips', 'Pigeon', 'Milton', 'Boldfit', 'Kore',
  'Quaker', 'Pintola', 'Dabur', 'Nescafe', "Bagrry's", 'Lipton', 'Happilo', 'Kissan', 'Yoga Bar', "Kellogg's",
  'SG', 'SS', 'MRF', 'Kookaburra', 'GM',
];

// Master Slot Library — maps natural shopping concepts to exact catalogue categories + strict match rules.
// Notice photography/TV/streaming concepts are explicitly represented so CartPilot NEVER fabricates
// unavailable products — it reports missing catalogue items honestly!
export const SLOT_LIBRARY = [
  // Cricket
  { key: 'cricket_bat', label: 'Cricket Bat', category: 'sports-fitness', domain: 'cricket', terms: ['cricket bat', 'willow bat', 'bat'], mustMatch: ['cricket bat', 'willow bat'] },
  { key: 'cricket_stumps', label: 'Cricket Stumps', category: 'sports-fitness', domain: 'cricket', terms: ['cricket stumps', 'stumps', 'wicket', 'wickets', 'bails'], mustMatch: ['stumps', 'wicket', 'wickets'] },
  { key: 'cricket_ball', label: 'Cricket Ball', category: 'sports-fitness', domain: 'cricket', terms: ['cricket ball', 'leather ball', 'ball', 'balls'], domainOnly: 'cricket', mustMatch: ['cricket ball', 'leather ball'] },
  { key: 'cricket_gloves', label: 'Batting Gloves', category: 'sports-fitness', domain: 'cricket', terms: ['batting gloves', 'cricket gloves', 'gloves'], mustMatch: ['batting gloves', 'cricket gloves', 'gloves'] },
  { key: 'cricket_pads', label: 'Batting Pads', category: 'sports-fitness', domain: 'cricket', terms: ['batting pads', 'cricket pads', 'leg guards', 'pads'], mustMatch: ['batting pads', 'cricket pads', 'leg guards', 'pads'] },
  { key: 'cricket_helmet', label: 'Cricket Helmet', category: 'sports-fitness', domain: 'cricket', terms: ['cricket helmet', 'helmet'], domainOnly: 'cricket', mustMatch: ['cricket helmet', 'helmet'] },
  { key: 'cricket_bag', label: 'Cricket Kit Bag', category: 'sports-fitness', domain: 'cricket', terms: ['cricket kit bag', 'kit bag', 'cricket bag'], mustMatch: ['kit bag', 'cricket bag'] },

  // Photography & Videography (honestly verified against live catalogue stock!)
  { key: 'camera', label: 'Mirrorless / Digital Camera', category: 'webcams', domain: 'photography', terms: ['mirrorless camera', 'dslr camera', 'dslr', 'mirrorless', 'camera'], mustMatch: ['mirrorless', 'dslr', 'digital camera'] },
  { key: 'camera_lens', label: 'Camera Lens', category: 'accessories', domain: 'photography', terms: ['camera lens', 'lens', 'lenses', 'prime lens', 'zoom lens'], mustMatch: ['camera lens', 'lens'] },
  { key: 'tripod', label: 'Tripod / Stabilizer', category: 'accessories', domain: 'photography', terms: ['tripod', 'monopod', 'gimbal', 'stabilizer', 'selfie stick'], mustMatch: ['tripod', 'monopod', 'gimbal', 'selfie stick'] },
  { key: 'studio_lighting', label: 'Studio Lighting / Ring Light', category: 'accessories', domain: 'photography', terms: ['lighting equipment', 'lighting', 'ring light', 'softbox', 'led light', 'studio light'], mustMatch: ['ring light', 'softbox', 'studio light', 'lighting'] },
  { key: 'memory_card', label: 'Memory Card / SD Card', category: 'accessories', domain: 'photography', terms: ['memory card', 'sd card', 'microsd', 'cfexpress'], mustMatch: ['memory card', 'sd card', 'microsd'] },
  { key: 'camera_bag', label: 'Camera Bag / Protective Case', category: 'bags-luggage', domain: 'photography', terms: ['camera bag', 'camera backpack', 'camera case'], mustMatch: ['camera bag', 'camera backpack', 'camera case'] },
  { key: 'cleaning_kit', label: 'Lens Cleaning Accessories', category: 'accessories', domain: 'photography', terms: ['cleaning accessories', 'cleaning kit', 'lens cleaner', 'blower'], mustMatch: ['cleaning', 'cleaner'] },

  // Home Entertainment
  { key: 'television', label: 'Smart TV / Large Display', category: 'monitors', domain: 'entertainment', terms: ['television', 'smart tv', 'tv'], mustMatch: ['tv', 'television', '4k'] },
  { key: 'streaming_device', label: 'Streaming Device', category: 'accessories', domain: 'entertainment', terms: ['streaming device', 'fire stick', 'chromecast', 'tv box'], mustMatch: ['streaming', 'fire stick', 'chromecast'] },
  { key: 'sound_system', label: 'Speakers / Soundbar', category: 'audio', terms: ['sound system', 'soundbar', 'home theater', 'bluetooth speaker', 'speaker', 'speakers'], mustMatch: ['speaker', 'soundbar', 'audio'] },
  { key: 'tv_mount', label: 'Wall Mount / HDMI Cable', category: 'accessories', domain: 'entertainment', terms: ['wall mount', 'mounting', 'hdmi cable', 'mount'], mustMatch: ['mount', 'hdmi', 'cable'] },

  // Tech & WFH / Gaming / Creator
  { key: 'laptop', label: 'Laptop', category: 'laptops', terms: ['gaming laptop', 'laptop', 'notebook', 'ultrabook', 'macbook'] },
  { key: 'smartphone', label: 'Smartphone', category: 'smartphones', terms: ['smartphone', 'phone', 'mobile', 'iphone', '5g phone'] },
  { key: 'tablet', label: 'Tablet', category: 'tablets', terms: ['tablet', 'ipad'] },
  { key: 'monitor', label: 'Monitor', category: 'monitors', terms: ['gaming monitor', 'high-refresh-rate monitor', '4k monitor', 'ultrawide monitor', 'monitor', 'display', 'screen'] },
  { key: 'keyboard', label: 'Keyboard', category: 'keyboards', terms: ['mechanical keyboard', 'wireless keyboard', 'gaming keyboard', 'keyboard', 'keypad'] },
  { key: 'mouse', label: 'Mouse', category: 'mice', terms: ['gaming mouse', 'wireless mouse', 'ergonomic mouse', 'mouse', 'mice'] },
  { key: 'mousepad', label: 'Desk Mat / Mouse Pad', category: 'accessories', terms: ['mouse pad', 'mousepad', 'desk mat'], mustMatch: ['mouse pad', 'mousepad', 'desk mat'] },
  { key: 'webcam', label: 'Webcam', category: 'webcams', terms: ['webcam', 'web cam'] },
  { key: 'chair', label: 'Ergonomic Chair', category: 'chairs', terms: ['ergonomic chair', 'office chair', 'gaming chair', 'chair'] },
  { key: 'dock', label: 'Dock / USB Hub', category: 'docks', terms: ['docking station', 'usb hub', 'multiport hub', 'dock', 'hub'] },
  { key: 'audio', label: 'Headset / Headphones', category: 'audio', terms: ['gaming headset', 'headset', 'headphones', 'headphone', 'earbuds', 'earphones', 'airpods'] },
  { key: 'watch', label: 'Watch / Smartwatch', category: 'watches', terms: ['smartwatch', 'smart watch', 'analog watch', 'watch', 'watches'] },
  { key: 'charger', label: 'GaN Charger / Power Adapter', category: 'accessories', terms: ['gan charger', 'charger', 'power bank'], mustMatch: ['charger', 'power bank', 'watt'] },
  { key: 'stand', label: 'Laptop Stand', category: 'accessories', terms: ['laptop stand', 'riser'], mustMatch: ['stand', 'riser'] },

  // Fashion & Accessories
  { key: 'shirt', label: 'Shirt / T-Shirt', category: 'mens-fashion', terms: ['cotton shirt', 'shirt', 'polo', 't-shirt', 'tshirt'], audienceAware: true },
  { key: 'jeans', label: 'Jeans / Pants', category: 'mens-fashion', terms: ['jeans', 'denim', 'trousers', 'pants'] },
  { key: 'jacket', label: 'Jacket / Hoodie', category: 'mens-fashion', terms: ['jacket', 'bomber', 'hoodie'] },
  { key: 'dress', label: 'Dress / Western Wear', category: 'womens-fashion', terms: ['dress', 'midi', 'skirt', 'gown', 'blouse', 'top'] },
  { key: 'kurta', label: 'Kurta / Ethnic Set', category: 'ethnic-wear', terms: ['kurta', 'kurti', 'anarkali', 'sherwani', 'ethnic'] },
  { key: 'saree', label: 'Saree', category: 'ethnic-wear', terms: ['saree', 'sari'] },
  { key: 'sneakers', label: 'Sneakers / Shoes', category: 'footwear', terms: ['white sneakers', 'sneakers', 'sneaker', 'running shoes', 'running shoe', 'shoes', 'shoe', 'footwear', 'sandals', 'heels', 'boots'] },
  { key: 'bag', label: 'Laptop Bag / Backpack', category: 'bags-luggage', terms: ['laptop bag', 'backpack', 'handbag', 'tote', 'purse', 'bag', 'luggage', 'suitcase'] },
  { key: 'sunglasses', label: 'Sunglasses', category: 'sunglasses', terms: ['sunglasses', 'shades', 'eyewear'] },
  { key: 'jewellery', label: 'Jewellery', category: 'jewellery', terms: ['jewellery', 'jewelry', 'necklace', 'earrings', 'bracelet', 'ring'] },

  // Beauty & Fragrances
  { key: 'serum', label: 'Face Serum', category: 'beauty', terms: ['serum', 'niacinamide'], mustMatch: ['serum'] },
  { key: 'sunscreen', label: 'Sunscreen', category: 'beauty', terms: ['sunscreen', 'spf', 'sunblock'], mustMatch: ['sunscreen'] },
  { key: 'skincare', label: 'Skincare / Beauty', category: 'beauty', terms: ['skincare', 'skin care', 'moisturizer', 'cream', 'cleanser', 'lipstick', 'makeup', 'beauty'] },
  { key: 'perfume', label: 'Perfume / Fragrance', category: 'fragrances', terms: ['perfume', 'perfumes', 'fragrance', 'fragrances', 'cologne', 'parfum', 'deo', 'deodorant'] },

  // Home, Kitchen & Fitness
  { key: 'air_fryer', label: 'Air Fryer', category: 'kitchen', terms: ['air fryer'], mustMatch: ['air fryer'] },
  { key: 'kettle', label: 'Electric Kettle', category: 'kitchen', terms: ['electric kettle', 'kettle'], mustMatch: ['kettle'] },
  { key: 'bottle', label: 'Water Bottle / Flask', category: 'kitchen', terms: ['water bottle', 'bottle', 'flask', 'thermos'], mustMatch: ['bottle', 'flask'] },
  { key: 'furniture', label: 'Desk / Furniture', category: 'home-furniture', terms: ['study desk', 'computer desk', 'desk', 'sofa', 'couch', 'bed', 'table', 'wardrobe', 'furniture'] },
  { key: 'decor', label: 'Home Decor', category: 'home-decor', terms: ['decor', 'vase', 'lamp', 'mirror', 'candle', 'cushion', 'pillow'] },
  { key: 'yoga_mat', label: 'Yoga Mat', category: 'sports-fitness', terms: ['yoga mat', 'yoga'], mustMatch: ['yoga'] },
  { key: 'dumbbells', label: 'Dumbbells / Weights', category: 'sports-fitness', terms: ['dumbbells', 'dumbbell', 'weights'], mustMatch: ['dumbbell'] },
  { key: 'helmet_auto', label: 'Riding Helmet', category: 'automotive', terms: ['bike helmet', 'riding helmet', 'motorcycle'] },

  // Breakfast & Groceries
  { key: 'oats', label: 'Rolled Oats', category: 'groceries', terms: ['oats', 'oatmeal', 'rolled oats'], mustMatch: ['oats'] },
  { key: 'muesli', label: 'Muesli', category: 'groceries', terms: ['muesli', 'granola'], mustMatch: ['muesli'] },
  { key: 'cornflakes', label: 'Corn Flakes', category: 'groceries', terms: ['cornflakes', 'corn flakes', 'cereal'], mustMatch: ['corn flakes', 'cornflakes'] },
  { key: 'peanut_butter', label: 'Peanut Butter / Spread', category: 'groceries', terms: ['peanut butter', 'nut butter', 'spread'], mustMatch: ['peanut butter', 'spread'] },
  { key: 'honey', label: 'Pure Honey', category: 'groceries', terms: ['honey'], mustMatch: ['honey'] },
  { key: 'jam', label: 'Fruit Jam', category: 'groceries', terms: ['jam', 'jelly'], mustMatch: ['jam'] },
  { key: 'coffee', label: 'Coffee', category: 'groceries', terms: ['coffee', 'nescafe'], mustMatch: ['coffee'] },
  { key: 'tea', label: 'Tea / Green Tea', category: 'groceries', terms: ['green tea', 'tea', 'chai'], mustMatch: ['tea'] },
  { key: 'almonds', label: 'Almonds / Nuts', category: 'groceries', terms: ['almonds', 'almond', 'dry fruits', 'nuts'], mustMatch: ['almonds', 'almond', 'nuts'] },
  { key: 'protein_bar', label: 'Protein Bars', category: 'groceries', terms: ['protein bar', 'protein bars', 'protein'], mustMatch: ['protein'] },
];

// Category-aware scenario blueprints separating:
//   - tier: 'recommended' (genuinely essential/useful complement auto-added to basket)
//   - tier: 'optional'    (nice-to-have add-on surfaced separately so users opt in!)
//   - why: clear customer-friendly reason explaining why CartPilot suggests it
const SCENARIO_BLUEPRINTS = {
  gaming: [
    { key: 'laptop', tier: 'recommended', why: 'Dedicated GPU performance drives modern games smoothly if you do not already own a gaming system.' },
    { key: 'monitor', tier: 'recommended', why: 'High-refresh-rate display improves motion clarity and responsiveness in gaming.' },
    { key: 'keyboard', tier: 'recommended', why: 'Responsive keyboard improves control and comfort during long gaming sessions.' },
    { key: 'mouse', tier: 'recommended', why: 'High-DPI ergonomic mouse ensures accurate aiming and tracking.' },
    { key: 'audio', tier: 'recommended', why: 'Gaming headset provides directional audio and clear voice chat with teammates.' },
    { key: 'mousepad', tier: 'optional', why: 'Large desk mat gives smooth mouse glide and protects your desk surface.' },
    { key: 'chair', tier: 'optional', why: 'Supportive chair improves posture during multi-hour gaming sessions.' },
  ],
  wfh: [
    { key: 'monitor', tier: 'recommended', why: 'External monitor expands screen space for spreadsheets, coding, and multitasking.' },
    { key: 'keyboard', tier: 'recommended', why: 'Comfortable external keyboard boosts typing ergonomics across a full workday.' },
    { key: 'mouse', tier: 'recommended', why: 'Ergonomic mouse reduces wrist strain compared with laptop trackpads.' },
    { key: 'webcam', tier: 'recommended', why: 'Crisp webcam keeps video meetings clear and professional.' },
    { key: 'chair', tier: 'recommended', why: 'Lumbar-supported chair helps prevent back fatigue during 8-hour workdays.' },
    { key: 'audio', tier: 'optional', why: 'Headset or earbuds reduce background noise on remote calls.' },
    { key: 'dock', tier: 'optional', why: 'USB-C hub connects monitor, peripherals, and power with one cable.' },
    { key: 'stand', tier: 'optional', why: 'Laptop stand elevates the screen to eye level for better posture.' },
  ],
  video_editing: [
    { key: 'laptop', tier: 'recommended', why: 'High-RAM system with strong GPU accelerates timeline scrubbing, grading, and rendering.' },
    { key: 'monitor', tier: 'recommended', why: 'Color-accurate high-resolution monitor is key for editing and color grading.' },
    { key: 'audio', tier: 'recommended', why: 'Clear headphones help monitor dialogue, music levels, and noise reduction accurately.' },
    { key: 'mouse', tier: 'recommended', why: 'Precision mouse improves timeline trimming and masking accuracy.' },
    { key: 'keyboard', tier: 'optional', why: 'Full keyboard speeds up editing shortcuts and keyframe navigation.' },
    { key: 'dock', tier: 'optional', why: 'Multiport dock connects external drives, SD readers, and displays cleanly.' },
  ],
  creator: [
    { key: 'laptop', tier: 'recommended', why: 'Strong CPU/GPU and memory handle editing, design, and multitasking workflows.' },
    { key: 'monitor', tier: 'recommended', why: 'Larger crisp display gives more canvas room for editing and design.' },
    { key: 'audio', tier: 'recommended', why: 'Clear monitoring audio helps balance tracks and voiceovers.' },
    { key: 'dock', tier: 'optional', why: 'Simplifies connecting storage, display, and peripherals.' },
  ],
  photography: [
    { key: 'camera', tier: 'recommended', why: 'Core camera body for capturing high-resolution photos and videos.' },
    { key: 'camera_lens', tier: 'recommended', why: 'Versatile compatible lens shapes framing, depth of field, and low-light performance.' },
    { key: 'tripod', tier: 'recommended', why: 'Stabilizes long exposures, portraits, and video recording.' },
    { key: 'studio_lighting', tier: 'recommended', why: 'Consistent lighting dramatically improves indoor portraits and product shots.' },
    { key: 'memory_card', tier: 'recommended', why: 'Fast reliable storage is essential for RAW photos and HD/4K video.' },
    { key: 'camera_bag', tier: 'optional', why: 'Padded bag protects your camera body and lenses while traveling.' },
    { key: 'cleaning_kit', tier: 'optional', why: 'Keeps lenses and sensors free of dust and smudges.' },
  ],
  college: [
    { key: 'laptop', tier: 'recommended', why: 'Reliable portable laptop handles lectures, assignments, and research.' },
    { key: 'mouse', tier: 'recommended', why: 'Compact mouse speeds up study work and presentations.' },
    { key: 'audio', tier: 'recommended', why: 'Headphones/earbuds help focus in hostels, libraries, and commutes.' },
    { key: 'bag', tier: 'recommended', why: 'Padded backpack protects your laptop and books on campus.' },
    { key: 'bottle', tier: 'optional', why: 'Insulated water bottle keeps hydration handy through long college days.' },
    { key: 'charger', tier: 'optional', why: 'Compact spare charger or power bank prevents mid-day battery drain.' },
  ],
  home_entertainment: [
    { key: 'television', tier: 'recommended', why: 'Primary large screen for movies, sports, and streaming.' },
    { key: 'sound_system', tier: 'recommended', why: 'Dedicated speakers significantly improve dialogue clarity and bass.' },
    { key: 'streaming_device', tier: 'optional', why: 'Adds smart streaming apps if your display lacks built-in support.' },
    { key: 'tv_mount', tier: 'optional', why: 'Helps mount the display cleanly and connect HDMI devices.' },
  ],
  programming: [
    { key: 'laptop', tier: 'recommended', why: '16GB+ RAM and fast SSD handle IDEs, containers, and local builds smoothly.' },
    { key: 'mouse', tier: 'optional', why: 'External ergonomic mouse makes long coding sessions more comfortable.' },
    { key: 'dock', tier: 'optional', why: 'Makes docking to an external monitor and desk setup effortless.' },
  ],
  cricket: [
    { key: 'cricket_bat', tier: 'recommended', why: 'Essential primary bat tailored to your playing tier.' },
    { key: 'cricket_stumps', tier: 'recommended', why: 'Required stumps and bails for match play or net practice.' },
    { key: 'cricket_ball', tier: 'recommended', why: 'Match-grade leather cricket ball completes the play setup.' },
    { key: 'cricket_gloves', tier: 'recommended', why: 'Protects fingers and improves bat grip against impact.' },
    { key: 'cricket_pads', tier: 'recommended', why: 'Leg guards protect shins and knees during leather-ball batting.' },
    { key: 'cricket_helmet', tier: 'recommended', why: 'Steel-grille safety helmet is vital for head and face protection.' },
    { key: 'cricket_bag', tier: 'optional', why: 'Spacious wheelie kit bag stores bats, pads, helmet, and gear together.' },
  ],
  breakfast: [
    { key: 'oats', tier: 'recommended', why: 'Wholesome wholegrain base ready in minutes for daily breakfasts.' },
    { key: 'peanut_butter', tier: 'recommended', why: 'Protein-rich spread for toast, oats, or smoothies.' },
    { key: 'honey', tier: 'recommended', why: 'Natural sweetener pairing well with oats, tea, or toast.' },
    { key: 'coffee', tier: 'recommended', why: 'Quick morning beverage to round out the breakfast setup.' },
    { key: 'cornflakes', tier: 'optional', why: 'Easy ready-to-eat cereal alternative for busy mornings.' },
  ],
  snacks: [
    { key: 'almonds', tier: 'recommended', why: 'Nutrient-dense raw almonds for healthy between-meal snacking.' },
    { key: 'protein_bar', tier: 'recommended', why: 'Convenient high-protein snack for desk or gym hours.' },
    { key: 'muesli', tier: 'recommended', why: 'Versatile crunchy cereal/snack with fruits and nuts.' },
    { key: 'tea', tier: 'optional', why: 'Light antioxidant green tea to pair with afternoon snacks.' },
  ],
  hostel: [
    { key: 'kettle', tier: 'recommended', why: 'Quick hot water for coffee, tea, and instant meals in hostel rooms.' },
    { key: 'bottle', tier: 'recommended', why: 'Insulated flask keeps water hot or cold all day.' },
    { key: 'oats', tier: 'recommended', why: 'Easy zero-fuss nutritious breakfast option.' },
    { key: 'coffee', tier: 'recommended', why: 'Essential fuel for late-night study sessions.' },
    { key: 'audio', tier: 'optional', why: 'Headphones help study quietly in shared rooms.' },
  ],
  coffee_corner: [
    { key: 'kettle', tier: 'recommended', why: 'Heats water fast for daily coffee or tea brewing.' },
    { key: 'coffee', tier: 'recommended', why: 'Core instant coffee staple for the setup.' },
    { key: 'honey', tier: 'optional', why: 'Natural sweetener option alongside milk or black coffee.' },
  ],
  healthy_cooking: [
    { key: 'air_fryer', tier: 'recommended', why: 'Crispy oil-light cooking for everyday healthy meals.' },
    { key: 'oats', tier: 'recommended', why: 'High-fibre wholegrain breakfast staple.' },
    { key: 'honey', tier: 'recommended', why: 'Natural sweetener for dressings and bowls.' },
    { key: 'almonds', tier: 'optional', why: 'Healthy fats and vitamin E for meal topping.' },
  ],
  home_gym: [
    { key: 'yoga_mat', tier: 'recommended', why: 'Non-slip cushioning for floor workouts, stretching, and core exercises.' },
    { key: 'dumbbells', tier: 'recommended', why: 'Adjustable resistance weights for progressive strength training.' },
    { key: 'bottle', tier: 'recommended', why: 'Stay hydrated during indoor workout sessions.' },
  ],
  summer_vacation: [
    { key: 'shirt', tier: 'recommended', why: 'Breathable casual wear suited for warm weather.' },
    { key: 'sunglasses', tier: 'recommended', why: 'UV protection for bright outdoor travel days.' },
    { key: 'sunscreen', tier: 'recommended', why: 'Broad-spectrum protection against sun damage.' },
    { key: 'sneakers', tier: 'recommended', why: 'Comfortable walking shoes for sightseeing.' },
  ],
  skincare: [
    { key: 'serum', tier: 'recommended', why: 'Targeted active care step for skin tone and hydration.' },
    { key: 'sunscreen', tier: 'recommended', why: 'Essential daily UV protection completing any skincare routine.' },
    { key: 'skincare', tier: 'optional', why: 'Additional moisturizing or daily care complement.' },
  ],
  gift_women: [
    { key: 'serum', tier: 'recommended', why: 'Popular self-care skincare gift staple.' },
    { key: 'perfume', tier: 'recommended', why: 'Thoughtful signature fragrance for special occasions.' },
    { key: 'bag', tier: 'optional', why: 'Stylish accessory to complete the gift bundle.' },
  ],
  gift_men: [
    { key: 'perfume', tier: 'recommended', why: 'Classic everyday fragrance gift.' },
    { key: 'watch', tier: 'recommended', why: 'Timeless practical accessory suited for work or casual wear.' },
    { key: 'audio', tier: 'optional', why: 'Useful wireless audio upgrade for daily commutes.' },
  ],
  office_men: [
    { key: 'shirt', tier: 'recommended', why: 'Clean smart-casual staple for daily office wear.' },
    { key: 'sneakers', tier: 'recommended', why: 'All-day comfortable footwear.' },
    { key: 'watch', tier: 'optional', why: 'Refines the overall workwear look.' },
  ],
  office_women: [
    { key: 'dress', tier: 'recommended', why: 'Versatile polished look suitable for workdays.' },
    { key: 'sneakers', tier: 'recommended', why: 'Comfortable footwear for commuting and office hours.' },
    { key: 'bag', tier: 'optional', why: 'Structured bag for everyday essentials.' },
  ],
  festive_women: [
    { key: 'kurta', tier: 'recommended', why: 'Traditional festive centerpiece for celebrations.' },
    { key: 'jewellery', tier: 'recommended', why: 'Completes the ethnic outfit with festive accents.' },
    { key: 'sneakers', tier: 'optional', why: 'Comfortable footwear option for long events.' },
  ],
  festive_men: [
    { key: 'kurta', tier: 'recommended', why: 'Classic festive ethnic centerpiece.' },
    { key: 'perfume', tier: 'optional', why: 'Finishing fragrance touch for celebrations.' },
  ],
  casual_men: [
    { key: 'shirt', tier: 'recommended', why: 'Versatile everyday top.' },
    { key: 'jeans', tier: 'recommended', why: 'Durable casual bottom pairing easily with shirts.' },
    { key: 'sneakers', tier: 'recommended', why: 'Clean sneakers tie the casual outfit together.' },
  ],
  casual_women: [
    { key: 'dress', tier: 'recommended', why: 'Easy everyday silhouette.' },
    { key: 'sneakers', tier: 'recommended', why: 'Comfortable footwear for outings.' },
    { key: 'bag', tier: 'optional', why: 'Practical everyday carry bag.' },
  ],
};

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(haystack, phrase) {
  return new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i').test(haystack);
}

function getSlotByKey(key) {
  return SLOT_LIBRARY.find((s) => s.key === key) || null;
}

function matchesAudience(product, audience) {
  if (!audience) return true;
  const g = String(product.specs?.gender || '').toLowerCase();
  const hay = `${product.name} ${product.subcategory || ''} ${product.category}`.toLowerCase();
  if (audience === 'men') {
    if (g === 'women' || g === 'female') return false;
    if (/\b(women|womens|woman|ladies|girl|girls|saree|kurti|lehenga|anarkali|dress|midi|lipstick|mascara|handbag|tote|jewellery|heels)\b/.test(hay)) return false;
  }
  if (audience === 'women') {
    if (g === 'men' || g === 'male') return false;
    if (product.category === 'mens-fashion' || /\b(men's|mens|gents|ceo man|sherwani|men classic)\b/.test(hay)) return false;
  }
  return true;
}

// Intelligent Budget Intent Parser:
//   'strict'      -> hard ceiling (never exceed!)
//   'soft_target' -> target spending preference (trade-offs explained, NOT hard blocked)
//   'unlimited'   -> explicitly no budget concern
//   'none'        -> no budget mentioned (ZERO hidden default cap!)
function parseBudgetIntent(text) {
  const lower = String(text || '').toLowerCase().replace(/,/g, '');

  // Explicit unlimited / undecided phrases
  if (/\b(no budget|haven'?t decided|havent decided|not decided|undecided|without a budget|price is not|price doesn'?t matter|cost is not|no limit|no spending limit|budget is open|any budget|open budget|money is no object)\b/.test(lower)) {
    return {
      budgetMode: /\b(price is not|no limit|money is no object|cost is not|regardless of price)\b/.test(lower) ? 'unlimited' : 'none',
      maxBudget: null,
      targetBudget: null,
      budgetWasSpecified: false,
    };
  }

  // Extract monetary value first
  let amount = null;
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/);
  if (lakhMatch) amount = Math.round(Number(lakhMatch[1]) * 100000);
  if (amount === null) {
    const kMatch = lower.match(/(?:under|below|within|less\s+than|around|approx(?:imately)?|roughly|about|near|target|budget(?:\s+of|\s+is|:)?|max(?:imum)?|keep\s+budget|up\s+to|₹|rs\.?|inr|\b)\s*(\d+(?:\.\d+)?)\s*k\b/);
    if (kMatch) amount = Math.round(Number(kMatch[1]) * 1000);
  }
  if (amount === null) {
    const rupeeMatch = lower.match(/(?:under|below|within|less\s+than|keep\s+budget(?:\s+of|\s+is|:)?|budget(?:\s+of|\s+is|:)?|max(?:imum)?|around|approx(?:imately)?|roughly|about|near|target|up\s+to|for|₹|rs\.?|inr)\s*(\d{2,7})/);
    if (rupeeMatch) amount = Math.round(Number(rupeeMatch[1]));
  }
  if (amount === null) {
    const trailingMatch = lower.match(/\b(\d{2,7})\s*(?:rs|inr|rupees|₹)\b/);
    if (trailingMatch) amount = Math.round(Number(trailingMatch[1]));
  }
  if (amount === null) {
    const plainMatch = lower.match(/\b(\d{3,7})\b/);
    if (plainMatch) {
      const n = Number(plainMatch[1]);
      // Avoid confusing specs like "1080" or "2024" or "144" with INR budgets unless context suggests money
      if (n >= 500 && n <= 1000000 && n !== 1080 && n !== 1440 && n !== 2160 && n !== 1920 && n !== 2024 && n !== 2025 && n !== 2026) {
        amount = n;
      }
    }
  }

  if (amount === null || amount < 100) {
    return { budgetMode: 'none', maxBudget: null, targetBudget: null, budgetWasSpecified: false };
  }

  // Classify strict vs soft target language
  const isSoft = /\b(around|approx|approximately|roughly|about|prefer to spend|ideally|target|close to|near|ballpark|give or take)\b/.test(lower);
  const isStrict = /\b(under|below|within|less than|maximum|max|not more than|no more than|strictly|keep budget|at most|cap|up to|limit)\b/.test(lower);

  if (isSoft && !isStrict) {
    return { budgetMode: 'soft_target', maxBudget: null, targetBudget: amount, budgetWasSpecified: true };
  }
  return { budgetMode: 'strict', maxBudget: amount, targetBudget: null, budgetWasSpecified: true };
}

// Extract items/categories the customer ALREADY OWNS or explicitly EXCLUDES
// e.g. "I already have a laptop, don't recommend another one" or "already own headphones and a mouse"
function parseOwnedAndExcluded(text, useCase) {
  const lower = String(text || '').toLowerCase();
  const ownedSlotKeys = new Set();
  const ownedLabels = new Set();
  const excludedTerms = [];

  // Split into sentence/clause chunks so "I already have a laptop. I need a monitor" stays cleanly isolated!
  const clauses = lower.split(/[.!?;,\n]+/).map((c) => c.trim()).filter(Boolean);
  const ownOrExcludeClauseRe = /\b(i already have|already have|already own|already got|have my own|don'?t recommend|do not recommend|don'?t suggest|do not suggest|don'?t include|do not include|don'?t add|do not add|don'?t need|do not need|skip the|skip|exclude|excluding|without|no need for|not looking for)\b/;

  for (const clause of clauses) {
    if (!ownOrExcludeClauseRe.test(clause)) continue;

    // Detect brand exclusions inside clause
    for (const b of KNOWN_BRANDS) {
      if (new RegExp(`\\b(?:no|without|not|exclude|don'?t want|avoid)\\s+${escapeRegExp(b)}\\b`, 'i').test(clause)) {
        excludedTerms.push(b.toLowerCase());
      }
    }

    // Detect excluded/owned slots inside THIS clause ONLY
    for (const slot of SLOT_LIBRARY) {
      if (slot.domainOnly && slot.domainOnly !== useCase) continue;
      if (slot.terms.some((t) => hasWord(clause, t))) {
        ownedSlotKeys.add(slot.key);
        ownedLabels.add(slot.label);
      }
    }

    // Also capture raw excluded nouns (e.g. "without mirrors", "skip vases", "exclude kettles")
    // so dynamic broad exploration works for ANY catalogue item even outside SLOT_LIBRARY!
    const rawExMatch = clause.match(/(?:without|skip(?:\s+the)?|exclude|excluding|no\s+need\s+for|already\s+(?:have|own|got)|don'?t\s+(?:recommend|suggest|include|add|need)|do\s+not\s+(?:recommend|suggest|include|add|need))\s+(?:a|an|any|another|the|my)?\s*([a-z][a-z\s-]{2,28})/g);
    if (rawExMatch) {
      const filler = new Set(['one', 'more', 'other', 'items', 'item', 'products', 'product', 'anything', 'things', 'stuff', 'please', 'thanks', 'for', 'and', 'but']);
      for (const phrase of rawExMatch) {
        const words = phrase
          .replace(/^(?:without|skip(?:\s+the)?|exclude|excluding|no\s+need\s+for|already\s+(?:have|own|got)|don'?t\s+(?:recommend|suggest|include|add|need)|do\s+not\s+(?:recommend|suggest|include|add|need))\s+(?:a|an|any|another|the|my)?\s*/i, '')
          .split(/[\s,]+/)
          .map((w) => w.trim())
          .filter((w) => w.length >= 3 && !filler.has(w));
        for (const w of words) {
          excludedTerms.push(w);
          if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) excludedTerms.push(w.slice(0, -1));
        }
      }
    }
  }

  // Also catch explicit "no <brand>" anywhere in text
  for (const b of KNOWN_BRANDS) {
    if (new RegExp(`\\b(?:no|without|not|exclude)\\s+${escapeRegExp(b)}\\b`, 'i').test(lower)) {
      excludedTerms.push(b.toLowerCase());
    }
  }

  return {
    ownedSlotKeys,
    ownedLabels: [...ownedLabels],
    excludedTerms: [...new Set(excludedTerms)],
  };
}

function parseRequestedCount(text) {
  const m = String(text || '').toLowerCase().match(/\b([2-6])\s+(?:diff(?:erent)?\s+)?(?:perfumes|fragrances|shirts|t-?shirts|shoes|sneakers|watches|items|products|groceries|snacks|bars|earbuds|gifts|bats|balls)\b/);
  return m ? Number(m[1]) : 0;
}

export function deterministicParseGoal(goalText = '', products = []) {
  const text = String(goalText || '').trim();
  const lower = text.toLowerCase();

  const budgetInfo = parseBudgetIntent(text);
  const requestedCount = parseRequestedCount(text);

  let audience = null;
  if (/\b(women|woman|girl|girls|girlfriend|gf|female|ladies|wife|mom|mother|sister)\b/.test(lower)) audience = 'women';
  else if (/\b(men|man|boy|boys|boyfriend|bf|male|gents|husband|dad|father|brother)\b/.test(lower)) audience = 'men';

  // Detect scenario context (handles both spaces and hyphens, e.g. "work-from-home")
  const isCricket = /\b(cricket|stumps|wicket|wickets|batting|bails|ipl|willow)\b/.test(lower);
  const isPhotography = /\b(photography|photo[-\s]+kit|photographer|mirrorless|dslr|camera[-\s]+kit|shoot[-\s]+photos|photo[-\s]*shoot)\b/.test(lower);
  const isVideoEditing = /\b(video[-\s]+editing|video[-\s]+edit|4k[-\s]+edit|premiere|davinci|after[-\s]+effects|filmmaking)\b/.test(lower);
  const isEntertainment = /\b(home[-\s]+entertainment|home[-\s]+theater|home[-\s]+theatre|movie[-\s]+setup|living[-\s]+room[-\s]+tv|tv[-\s]+setup)\b/.test(lower);
  const explicitlyAsksAppliance = /\b(air[-\s]+fryer|kettle|electric[-\s]+kettle|toaster|mixer|blender|cookware|frying[-\s]+pan|appliance|coffee[-\s]+maker)\b/.test(lower);

  let useCase = 'everyday';
  if (isCricket) useCase = 'cricket';
  else if (isPhotography) useCase = 'photography';
  else if (isVideoEditing) useCase = 'video_editing';
  else if (isEntertainment) useCase = 'home_entertainment';
  else if (/\b(hostel|dorm|pg[-\s]+room|bachelor)\b/.test(lower) && !/\b(food|breakfast|snack)\b/.test(lower)) useCase = 'hostel';
  else if (/\b(coffee[-\s]+corner|coffee[-\s]+station|coffee[-\s]+setup|chai[-\s]+setup)\b/.test(lower)) useCase = 'coffee_corner';
  else if (/\b(cook[-\s]+healthy|healthy[-\s]+cooking|healthy[-\s]+meals|meal[-\s]+prep)\b/.test(lower)) useCase = 'healthy_cooking';
  else if (!explicitlyAsksAppliance && /\b(breakfast|brunch|meal|snack|snacks|lunch|dinner|grocery|groceries|pantry|ration|kirana|oats|muesli|corn[-\s]*flakes|peanut[-\s]+butter|honey|jam|almonds|dry[-\s]+fruits|protein[-\s]+bar|chai|coffee|green[-\s]+tea)\b/.test(lower)) {
    useCase = /\b(snack|snacks)\b/.test(lower) && !/\bbreakfast\b/.test(lower) ? 'snacks' : 'breakfast';
  } else if (/\b(summer[-\s]+vacation|vacation|beach[-\s]+trip|holiday[-\s]+trip|summer[-\s]+trip|summer[-\s]+wardrobe)\b/.test(lower)) useCase = 'summer_vacation';
  else if (/\b(gaming|gamer|esports|fps|rtx|graphics|aaa|bgmi)\b/.test(lower)) useCase = 'gaming';
  else if (/\b(creator|design|photoshop|lightroom|streaming|stream)\b/.test(lower)) useCase = 'creator';
  else if (/\b(wfh|work[-\s]+from[-\s]+home|remote[-\s]+work|home[-\s]+office|office[-\s]+setup|desk[-\s]+setup)\b/.test(lower)) useCase = 'wfh';
  else if (/\b(program|programming|coding|code|developer|software|docker|dev)\b/.test(lower)) useCase = 'programming';
  else if (/\b(wedding|shaadi|festive|diwali|ethnic|traditional)\b/.test(lower)) useCase = audience === 'women' ? 'festive_women' : 'festive_men';
  else if (/\b(gym|workout|fitness|yoga|dumbbell|home[-\s]+gym|exercise)\b/.test(lower)) useCase = 'home_gym';
  else if (/\b(skin[-\s]*care|glow|acne|sunscreen|beauty|serum)\b/.test(lower)) useCase = 'skincare';
  else if (/\b(gift|birthday|present|anniversary|surprise)\b/.test(lower)) useCase = audience === 'women' ? 'gift_women' : 'gift_men';
  else if (/\b(office|formal|interview|work[-\s]*wear|corporate)\b/.test(lower) && /\b(outfit|look|wear|dress|shirt|jeans|shoes|clothes|wardrobe)\b/.test(lower)) useCase = audience === 'women' ? 'office_women' : 'office_men';
  else if (/\b(college|student|campus|study|school)\b/.test(lower)) useCase = 'college';
  else if (/\b(casual|outfit|wardrobe|party|date[-\s]+night)\b/.test(lower)) useCase = audience === 'women' ? 'casual_women' : 'casual_men';

  // Parse owned & excluded items BEFORE extracting requested slots!
  const { ownedSlotKeys, ownedLabels, excludedTerms } = parseOwnedAndExcluded(text, useCase);

  // Build positive clauses (exclude negative "I already have X / don't recommend Y" clauses)
  const ownClauseRe = /\b(i already have|already have|already own|already got|have my own|don'?t recommend|do not recommend|don'?t suggest|do not suggest|don'?t include|do not include|don'?t add|do not add|don'?t need|do not need|skip|exclude|excluding|without|no need for|not looking for)\b/;
  const positiveText = lower
    .split(/[.!?;,\n]+/)
    .map((c) => c.trim())
    .filter((c) => c && !ownClauseRe.test(c))
    .join(' , ');

  // Extract EXPLICITLY REQUESTED slots from positive text only!
  const requestedSlots = [];
  const usedSlotKeys = new Set();
  for (const slot of SLOT_LIBRARY) {
    if (ownedSlotKeys.has(slot.key)) continue;
    if (slot.domainOnly && slot.domainOnly !== useCase && !(slot.domainOnly === 'cricket' && isCricket) && !(slot.domainOnly === 'photography' && isPhotography) && !(slot.domainOnly === 'entertainment' && isEntertainment)) continue;
    if (isCricket && slot.category === 'sports-fitness' && slot.domain !== 'cricket') continue;
    if ((useCase === 'breakfast' || useCase === 'snacks') && !explicitlyAsksAppliance && slot.category === 'kitchen') continue;
    if (slot.key === 'shirt' && audience === 'women' && !hasWord(positiveText, 'shirt')) continue;
    // Prevent "camera" matching both webcam and camera
    if (slot.key === 'webcam' && isPhotography && !hasWord(positiveText, 'webcam')) continue;
    if (slot.key === 'camera' && !isPhotography && hasWord(positiveText, 'webcam')) continue;

    if (slot.terms.some((t) => hasWord(positiveText, t))) {
      if (!usedSlotKeys.has(slot.key)) {
        requestedSlots.push({
          ...slot,
          role: 'requested',
          originLabel: 'Requested by you',
          whySuggested: `Explicitly requested in your shopping goal.`,
        });
        usedSlotKeys.add(slot.key);
      }
    }
  }

  // Handle counted single-slot requests (e.g. "3 perfumes")
  let finalRequested = [...requestedSlots];
  if (requestedCount >= 2 && finalRequested.length === 1) {
    const baseSlot = finalRequested[0];
    finalRequested = Array.from({ length: requestedCount }, (_, i) => ({
      ...baseSlot,
      key: `${baseSlot.key}_${i + 1}`,
      label: `${baseSlot.label} #${i + 1}`,
    }));
  }

  // Intelligently suggest complementary items from the category-aware blueprint!
  // Always separate:
  //   - recommendedSlots (essential/genuinely useful complements added to the basket)
  //   - optionalSlots    (nice-to-have add-ons surfaced separately for user opt-in)
  const blueprint = SCENARIO_BLUEPRINTS[useCase] || [];
  const recommendedSlots = [];
  const optionalSlots = [];

  for (const bp of blueprint) {
    if (usedSlotKeys.has(bp.key) || ownedSlotKeys.has(bp.key)) continue;
    const slot = getSlotByKey(bp.key);
    if (!slot) continue;

    // Never double-add laptop if user asked for laptop-equivalent or already owns one
    if (bp.key === 'laptop' && ownedSlotKeys.has('laptop')) continue;

    // Don't force unrelated breakfast extras past 5 items
    if ((useCase === 'breakfast' || useCase === 'snacks') && finalRequested.length + recommendedSlots.length >= 5 && bp.tier === 'recommended') continue;

    const enriched = {
      ...slot,
      role: bp.tier === 'optional' ? 'optional' : 'recommended',
      originLabel: bp.tier === 'optional' ? 'Optional' : 'Recommended by CartPilot',
      whySuggested: bp.why,
    };
    if (bp.tier === 'optional') optionalSlots.push(enriched);
    else recommendedSlots.push(enriched);
    usedSlotKeys.add(bp.key);
  }

  // Detect whether customer wants ONE specific product vs a MULTI-PRODUCT collection/basket
  const requestScope = classifyRequestScope(text, finalRequested);

  // A broad/plural single-category request (e.g. "suggest some home decor items", "some watches",
  // "suggest some laptops products") should NOT trap Mission Mode into returning just 1 item!
  const BROAD_SLOTS = new Set([
    'decor', 'furniture', 'skincare', 'charger', 'watch', 'sneakers', 'bag',
    'jewellery', 'sunglasses', 'perfume', 'audio', 'laptop', 'smartphone', 'tablet',
    'monitor', 'keyboard', 'mouse', 'webcam', 'chair', 'dock', 'helmet_auto',
  ]);
  const specificSubItemMentioned = /\b(vase|table lamp|floor lamp|mirror|candle|cushion|pillow|sofa|bed|wardrobe|serum|sunscreen|lipstick|mascara|gan charger|power bank|smartwatch|analog watch|running shoe|backpack|handbag|necklace|earring|bracelet)\b/i.test(positiveText);
  const hasExplicitPluralWord = /\b(some|several|multiple|various|different|collection|options|ideas|items|products|list|accessories|essentials)\b/i.test(lower);
  const onlyBroadSingleSlot =
    finalRequested.length === 1 &&
    BROAD_SLOTS.has(finalRequested[0].key) &&
    !specificSubItemMentioned &&
    (hasExplicitPluralWord || !/\b(a|an|one)\b/i.test(positiveText));

  // Dynamic, catalogue-driven multi-item exploration:
  // Works universally for EVERY existing & future category/subcategory whenever the user asks
  // for a collection, plural items, room/workspace makeover, or open-ended broad goal!
  let dynamicPrimaryCats = [];
  const wantsDynamicExpansion =
    products.length > 0 &&
    requestScope === 'collection' &&
    (
      (useCase === 'everyday' && (recommendedSlots.length === 0 || onlyBroadSingleSlot || finalRequested.length === 0)) ||
      (onlyBroadSingleSlot && recommendedSlots.length === 0) ||
      (recommendedSlots.length === 0 && /\b(suggest|other|useful|more|also|too|else|complete|setup|everything|decorate|organize|improve|upgrade|prepare)\b/i.test(lower))
    );

  if (wantsDynamicExpansion) {
    // Release broad single catch-all slot so the explorer covers ALL diverse subcategories/types in that category
    const preservedRequested = onlyBroadSingleSlot ? [] : finalRequested;
    const dyn = generateDynamicCollectionSlots({
      goalText: text,
      products,
      existingSlots: preservedRequested,
      ownedSlotKeys,
      ownedTerms: excludedTerms,
      excludedTerms,
      audience,
      desiredCount: requestedCount,
      targetRecommended: preservedRequested.length > 0 ? Math.max(2, 5 - preservedRequested.length) : 4,
      targetOptional: 2,
    });
    if (dyn.recommendedSlots.length > 0 || dyn.optionalSlots.length > 0) {
      if (onlyBroadSingleSlot) finalRequested = [];
      for (const rs of dyn.recommendedSlots) {
        if (!usedSlotKeys.has(rs.key)) {
          recommendedSlots.push(rs);
          usedSlotKeys.add(rs.key);
        }
      }
      for (const os of dyn.optionalSlots) {
        if (!usedSlotKeys.has(os.key)) {
          optionalSlots.push(os);
          usedSlotKeys.add(os.key);
        }
      }
      dynamicPrimaryCats = dyn.primaryCats || [];
    }
  } else if (requestScope === 'single' && finalRequested.length === 1 && useCase !== 'programming' && useCase !== 'photography') {
    // Respect single-product intent: do NOT bloat "find a wireless mouse" or "recommend a table lamp"
    // into a multi-item setup basket!
    recommendedSlots.length = 0;
    optionalSlots.length = 0;
  }

  // Combine basket slots (requested + recommended) — optional slots stay opt-in so we never bloat total!
  const plannedSlots = [...finalRequested, ...recommendedSlots];
  const mandatoryCategories = [...new Set(finalRequested.map((s) => s.category))];
  const allCategories = [...new Set(plannedSlots.map((s) => s.category))];

  // Spec extraction
  const requiredSpecs = {};
  const ramMatch = lower.match(/(\d{1,2})\s*gb\s*(?:ram|memory)/);
  if (ramMatch) requiredSpecs.minRamGb = Number(ramMatch[1]);
  else if (useCase === 'programming' && allCategories.includes('laptops')) requiredSpecs.minRamGb = 16;
  else if (useCase === 'video_editing' && allCategories.includes('laptops')) requiredSpecs.minRamGb = 16;

  const storageMatch = lower.match(/(\d{3,4})\s*gb\s*ssd|(\d)\s*tb\s*ssd/);
  if (storageMatch) requiredSpecs.minStorageGb = storageMatch[1] ? Number(storageMatch[1]) : Number(storageMatch[2]) * 1024;
  if (/\b(lightweight|light weight|portable|thin|slim|travel)\b/.test(lower) && allCategories.includes('laptops')) requiredSpecs.maxWeightKg = 1.5;
  if (/\b(good battery|long battery|all[- ]day battery|battery life)\b/.test(lower) && allCategories.includes('laptops')) requiredSpecs.minBatteryHrs = 8;
  if (/\b(powerful.*graphics|good graphics|rtx|dedicated gpu|graphics card|gpu)\b/.test(lower) || ((useCase === 'gaming' || useCase === 'video_editing') && allCategories.includes('laptops'))) {
    requiredSpecs.dedicatedGpu = true;
  }
  const hzMatch = lower.match(/(\d{2,3})\s*hz/);
  if (hzMatch) requiredSpecs.minRefreshHz = Number(hzMatch[1]);
  else if ((useCase === 'gaming' || /\bhigh[- ]refresh\b/.test(lower)) && allCategories.includes('monitors')) requiredSpecs.minRefreshHz = 144;
  if (/\b(usb[- ]c monitor|single cable|type[- ]c display)\b/.test(lower)) requiredSpecs.usbCMonitor = true;
  if (/\b(1080p|full hd webcam|fhd webcam|crisp webcam)\b/.test(lower)) requiredSpecs.minWebcamRes = '1080p';

  const preferredFeatures = ['wireless', 'bluetooth', 'mechanical', 'ergonomic', 'quiet', 'silent', 'lightweight', 'usb-c', 'thunderbolt', 'anc', 'mesh', 'privacy', '4k', '2k', 'qhd', 'ips', 'rgb', 'cotton', 'silk', 'waterproof', 'leather', 'running', 'casual', 'formal', 'slim', 'floral', 'healthy', 'protein', 'english willow', 'kashmir willow'].filter((f) => lower.includes(f));
  const preferredColors = COLOR_WORDS.filter((c) => hasWord(lower, c));
  const preferredBrands = KNOWN_BRANDS.filter((b) => hasWord(lower, b.toLowerCase()) && !excludedTerms.includes(b.toLowerCase()));

  // Non-blocking clarifying questions for genuinely ambiguous open-ended goals
  const clarifyingQuestions = [];
  if (useCase === 'video_editing' && !ownedSlotKeys.has('laptop') && !/\b(laptop|portable|desktop)\b/.test(lower)) {
    clarifyingQuestions.push('Do you prefer a portable laptop workstation or a desktop monitor-led setup?');
  }
  if (useCase === 'gaming' && !ownedSlotKeys.has('laptop') && !/\b(laptop|pc|desktop)\b/.test(lower) && !finalRequested.some((s) => s.key === 'laptop')) {
    clarifyingQuestions.push('Showing laptop-based gaming options — let us know if you already own a gaming PC or laptop.');
  }
  if (useCase === 'photography' && !/\b(beginner|pro|professional|product|portrait|wedding|travel)\b/.test(lower)) {
    clarifyingQuestions.push('Is this photography kit mainly for travel/portraits, studio/product shoots, or video vlogging?');
  }

  const objLabels = {
    cricket: 'Complete Cricket Kit Basket',
    photography: 'Photography Starter Setup',
    video_editing: 'Video Editing Workstation',
    home_entertainment: 'Home Entertainment Setup',
    breakfast: 'Breakfast & Pantry Basket',
    snacks: 'Healthy Snacks Basket',
    hostel: 'Hostel Starter Kit',
    coffee_corner: 'Coffee Corner Setup',
    healthy_cooking: 'Healthy Cooking Kit',
    summer_vacation: 'Summer Vacation Pack',
    gaming: 'Gaming Setup',
    programming: 'Programming Laptop Setup',
    creator: 'Creator Workstation',
    wfh: 'Work-From-Home Setup',
    festive_women: 'Festive Ethnic Look (Women)',
    festive_men: 'Festive Ethnic Look (Men)',
    office_men: 'Office Wardrobe (Men)',
    office_women: 'Office Wardrobe (Women)',
    home_gym: 'Home Gym Workout Kit',
    skincare: 'Skincare Routine',
    college: 'College Essentials Kit',
    gift_women: 'Curated Gift Bundle for Her',
    gift_men: 'Curated Gift Bundle for Him',
    casual_men: 'Casual Outfit (Men)',
    casual_women: 'Casual Outfit (Women)',
    everyday: plannedSlots.length > 1 ? `Custom ${plannedSlots.length}-Item Basket` : 'Personalized Shopping Basket',
  };

  // Detect explicit "premium" preference so Balanced/Premium reflect user intent
  const prefersPremium = /\b(premium|best|flagship|top[- ]tier|high[- ]end|pro)\b/.test(lower);

  const dynamicObjective =
    useCase === 'everyday' && dynamicPrimaryCats.length > 0
      ? `${dynamicPrimaryCats[0].replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())} Collection`
      : null;

  return {
    originalGoal: text,
    objective: dynamicObjective || objLabels[useCase] || 'Personalized Shopping Basket',
    useCase,
    requestScope,
    audience,
    // ZERO hidden default budget!
    budgetMode: budgetInfo.budgetMode,
    maxBudget: budgetInfo.maxBudget,
    targetBudget: budgetInfo.targetBudget,
    budgetWasSpecified: budgetInfo.budgetWasSpecified,
    prefersPremium,
    requestedCount,
    plannedSlots: plannedSlots.map(serializeSlot),
    optionalSlots: optionalSlots.map(serializeSlot),
    requestedSlotKeys: finalRequested.map((s) => s.key),
    recommendedSlotKeys: recommendedSlots.map((s) => s.key),
    ownedItems: ownedLabels,
    ownedSlotKeys: [...ownedSlotKeys],
    mandatoryCategories: mandatoryCategories.length > 0 ? mandatoryCategories : allCategories,
    allCategories,
    requiredSpecs,
    preferredFeatures,
    preferredColors,
    preferredBrands,
    excludedTerms,
    clarifyingQuestions,
  };
}

function serializeSlot(s) {
  return {
    key: s.key,
    label: s.label,
    category: s.category,
    domain: s.domain || null,
    dynamic: Boolean(s.dynamic),
    anchorProductId: s.anchorProductId || null,
    clusterTerms: s.clusterTerms || [],
    role: s.role || 'recommended',
    originLabel: s.originLabel || 'Recommended by CartPilot',
    whySuggested: s.whySuggested || '',
    terms: s.terms || [],
    mustMatch: s.mustMatch || [],
  };
}

export async function parseShoppingGoal(goalText, overrides = {}, products = []) {
  const base = deterministicParseGoal(goalText, products);

  // Optional LLM enrichment when key configured — always validated against SLOT_LIBRARY & real catalogue!
  if (isLlmConfigured() && String(goalText || '').trim().length > 10) {
    try {
      const llmParsed = await generateText({
        json: true,
        temperature: 0.15,
        system: 'You parse shopping goals for CartPilot AI. Never invent product prices or stock. Respond ONLY JSON.',
        prompt: `Goal: "${goalText}"
Return JSON: {"clarifyingQuestions": string[], "additionalSuggestedSlotKeys": string[], "objective": string}.
Only pick slot keys from: ${SLOT_LIBRARY.map((s) => s.key).join(', ')}.`,
      });
      if (llmParsed?.objective && typeof llmParsed.objective === 'string') {
        base.objective = llmParsed.objective.slice(0, 60);
      }
      if (Array.isArray(llmParsed?.clarifyingQuestions) && base.clarifyingQuestions.length === 0) {
        base.clarifyingQuestions = llmParsed.clarifyingQuestions.slice(0, 2).map((q) => String(q));
      }
      if (Array.isArray(llmParsed?.additionalSuggestedSlotKeys)) {
        const used = new Set([...base.plannedSlots.map((s) => s.key), ...base.optionalSlots.map((s) => s.key), ...(base.ownedSlotKeys || [])]);
        for (const sk of llmParsed.additionalSuggestedSlotKeys.slice(0, 3)) {
          if (used.has(sk)) continue;
          const slot = getSlotByKey(sk);
          if (slot) {
            base.optionalSlots.push(serializeSlot({ ...slot, role: 'optional', originLabel: 'Optional', whySuggested: `Complementary addition suggested for your goal.` }));
            used.add(sk);
          }
        }
      }
    } catch {
      // stay deterministic on LLM error
    }
  }

  // Honor explicit UI budget mode overrides (including REMOVING budget completely!)
  if (overrides.budgetMode === 'none' || overrides.budgetMode === 'unlimited') {
    base.budgetMode = overrides.budgetMode;
    base.maxBudget = null;
    base.targetBudget = null;
    base.budgetWasSpecified = false;
  } else if (overrides.budgetMode === 'soft_target' && Number(overrides.targetBudget || overrides.maxBudget) >= 100) {
    base.budgetMode = 'soft_target';
    base.targetBudget = Math.round(Number(overrides.targetBudget || overrides.maxBudget));
    base.maxBudget = null;
    base.budgetWasSpecified = true;
  } else if (overrides.budgetMode === 'strict' && Number(overrides.maxBudget) >= 100) {
    base.budgetMode = 'strict';
    base.maxBudget = Math.round(Number(overrides.maxBudget));
    base.targetBudget = null;
    base.budgetWasSpecified = true;
  } else if (overrides.maxBudget === null) {
    base.budgetMode = 'none';
    base.maxBudget = null;
    base.targetBudget = null;
    base.budgetWasSpecified = false;
  } else if (overrides.maxBudget !== undefined && Number(overrides.maxBudget) >= 100) {
    base.budgetMode = 'strict';
    base.maxBudget = Math.round(Number(overrides.maxBudget));
    base.targetBudget = null;
    base.budgetWasSpecified = true;
  }

  if (overrides.audience === 'men' || overrides.audience === 'women') base.audience = overrides.audience;
  else if (overrides.audience === 'any') base.audience = null;

  if (Array.isArray(overrides.mandatoryCategories) && overrides.mandatoryCategories.length > 0) {
    const allowedSet = new Set(overrides.mandatoryCategories.filter((c) => ALL_CATEGORIES.includes(c)));
    const kept = base.plannedSlots.filter((s) => allowedSet.has(s.category));
    const coveredCats = new Set(kept.map((s) => s.category));
    for (const c of allowedSet) {
      if (!coveredCats.has(c)) {
        const generic = SLOT_LIBRARY.find((s) => s.category === c) || {
          key: `cat_${c}`,
          label: c.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
          category: c,
          terms: [c.replace(/-/g, ' ')],
          mustMatch: [],
        };
        kept.push(serializeSlot({ ...generic, role: 'requested', originLabel: 'Requested by you', whySuggested: 'Added by you.' }));
      }
    }
    base.plannedSlots = kept;
    base.mandatoryCategories = [...allowedSet];
  }

  return base;
}

function findCandidatesForSlot(slot, products, req, strategy) {
  const pool = products.filter((p) => {
    if (!p.active || p.stock <= 0) return false;
    if (p.category !== slot.category) return false;
    if (!matchesAudience(p, req.audience)) return false;

    const metaHay = `${p.name} ${p.subcategory || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
    const hay = `${metaHay} ${p.description || ''}`.toLowerCase();

    if (slot.category === 'groceries' && NON_EDIBLE_REGEX.test(hay)) return false;
    if ((req.useCase === 'breakfast' || req.useCase === 'snacks' || req.useCase === 'hostel') && slot.category === 'groceries' && RAW_MEAT_OR_SPICE_REGEX.test(p.name)) return false;
    if ((req.excludedTerms || []).some((ex) => `${p.name} ${p.brand}`.toLowerCase().includes(ex))) return false;

    if (slot.domain === 'cricket') {
      if (!hasWord(metaHay, 'cricket') && !hasWord(metaHay, 'willow') && !hasWord(metaHay, 'stump') && !hasWord(metaHay, 'stumps') && !hasWord(metaHay, 'wicket')) {
        return false;
      }
    }

    if (slot.mustMatch && slot.mustMatch.length > 0) {
      const ok = slot.mustMatch.some((m) => hasWord(metaHay, m));
      if (!ok) return false;
    }

    return true;
  });

  const referenceCap =
    req.budgetMode === 'strict' && req.maxBudget
      ? Math.max(200, Math.round(req.maxBudget / Math.max(1, (req.plannedSlots || []).length)))
      : req.budgetMode === 'soft_target' && req.targetBudget
      ? Math.max(200, Math.round(req.targetBudget / Math.max(1, (req.plannedSlots || []).length)))
      : null;

  const scored = pool.map((p) => {
    let clusterBoost = 0;
    if (slot.dynamic) {
      const hay = `${p.name} ${p.subcategory || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      if (slot.anchorProductId && p.id === slot.anchorProductId) clusterBoost += 40;
      if (Array.isArray(slot.clusterTerms) && slot.clusterTerms.some((t) => t && hasWord(hay, t))) {
        clusterBoost += 22;
      }
    }
    return {
      product: p,
      fit: scoreProductFit(p, req, referenceCap),
      _clusterBoost: clusterBoost,
    };
  });

  const suitable = scored.filter((x) => x.fit.suitable);
  const finalPool = suitable.length > 0 ? suitable : scored;

  return finalPool.sort((a, b) => {
    if (slot.dynamic && strategy === 'balanced' && b._clusterBoost !== a._clusterBoost) {
      return b._clusterBoost - a._clusterBoost;
    }
    if (slot.dynamic && (a._clusterBoost >= 22) !== (b._clusterBoost >= 22)) {
      return b._clusterBoost - a._clusterBoost;
    }
    if (strategy === 'value') {
      return a.product.price - b.product.price || b.fit.score - a.fit.score;
    }
    if (strategy === 'premium') {
      return (
        ((b.product.qualityTier || 3) * 24 + b.fit.score + b.product.price / 4000) -
        ((a.product.qualityTier || 3) * 24 + a.fit.score + a.product.price / 4000)
      );
    }
    const scoreA = a.fit.score * 1.4 + (a.product.qualityTier || 3) * 8 + (a.product.rating || 4) * 3;
    const scoreB = b.fit.score * 1.4 + (b.product.qualityTier || 3) * 8 + (b.product.rating || 4) * 3;
    return scoreB - scoreA;
  });
}

function buildOptionalSuggestions(req, products, usedIds, strategy) {
  const suggestions = [];
  for (const slot of req.optionalSlots || []) {
    const ranked = findCandidatesForSlot(slot, products, req, strategy);
    const pick = ranked.find((c) => !usedIds.has(c.product.id));
    if (pick) {
      const p = pick.product;
      suggestions.push({
        slotKey: slot.key,
        slotLabel: slot.label,
        role: 'optional',
        originLabel: 'Optional',
        whySuggested: slot.whySuggested,
        available: true,
        productId: p.id,
        category: p.category,
        name: p.name,
        brand: p.brand,
        image: p.images?.[0],
        source: p.source || null,
        price: p.price,
        mrp: p.mrp,
        stock: p.stock,
        rating: p.rating,
        fit: pick.fit,
      });
    } else {
      suggestions.push({
        slotKey: slot.key,
        slotLabel: slot.label,
        role: 'optional',
        originLabel: 'Optional',
        whySuggested: slot.whySuggested,
        available: false,
        message: `${slot.label} is not currently stocked in our catalogue.`,
      });
    }
  }
  return suggestions;
}

function buildSlotBasedBasket({ strategy, title, tagline, req, products, lockedMap = {}, quantityMap = {} }) {
  const slots = req.plannedSlots || [];
  const budgetMode = req.budgetMode || 'none';
  const strictMax = budgetMode === 'strict' && req.maxBudget ? req.maxBudget : null;
  const softTarget = budgetMode === 'soft_target' && req.targetBudget ? req.targetBudget : null;

  const usedIds = new Set();
  const candidatesBySlot = {};
  const chosenBySlot = {};
  const slotChecklist = [];
  const missingRequirements = [];

  for (const slot of slots) {
    const lockedId = lockedMap[slot.key];
    if (lockedId && !usedIds.has(lockedId)) {
      const lp = products.find((p) => p.id === lockedId && p.active && p.stock > 0);
      if (lp) {
        const entry = { product: lp, fit: scoreProductFit(lp, req, null), locked: true };
        candidatesBySlot[slot.key] = [entry];
        chosenBySlot[slot.key] = entry;
        usedIds.add(lp.id);
        slotChecklist.push({
          slotKey: slot.key,
          label: slot.label,
          role: slot.role,
          originLabel: slot.originLabel,
          status: 'fulfilled',
          productName: lp.name,
        });
        continue;
      }
    }

    const ranked = findCandidatesForSlot(slot, products, req, strategy);
    candidatesBySlot[slot.key] = ranked;
    const pick = ranked.find((c) => !usedIds.has(c.product.id));
    if (pick) {
      chosenBySlot[slot.key] = pick;
      usedIds.add(pick.product.id);
      slotChecklist.push({
        slotKey: slot.key,
        label: slot.label,
        role: slot.role,
        originLabel: slot.originLabel,
        status: 'fulfilled',
        productName: pick.product.name,
      });
    } else {
      missingRequirements.push(`${slot.label} is not currently available in our catalogue.`);
      slotChecklist.push({
        slotKey: slot.key,
        label: slot.label,
        role: slot.role,
        originLabel: slot.originLabel,
        status: 'missing',
        productName: null,
      });
    }
  }

  const totalCost = () =>
    Object.values(chosenBySlot).reduce(
      (s, e) => s + e.product.price * Math.max(1, Number(quantityMap[e.product.id] || 1)),
      0
    );

  // Strict max budget step-down (NEVER applies when budgetMode is 'none' or 'unlimited'!)
  const activeCap = strictMax || (softTarget ? softTarget : null);
  if (strictMax) {
    let guard = 0;
    while (totalCost() > strictMax && guard < 120) {
      guard += 1;
      let bestDowngrade = null;
      for (const slot of slots) {
        const cur = chosenBySlot[slot.key];
        if (!cur || cur.locked) continue;
        const otherUsed = new Set(Object.entries(chosenBySlot).filter(([k]) => k !== slot.key).map(([, e]) => e.product.id));
        const cheaper = (candidatesBySlot[slot.key] || [])
          .filter((c) => !otherUsed.has(c.product.id) && c.product.price < cur.product.price)
          .sort((a, b) => b.product.price - a.product.price);
        if (cheaper.length > 0) {
          const next = cheaper[0];
          const qty = Math.max(1, Number(quantityMap[cur.product.id] || 1));
          const saving = (cur.product.price - next.product.price) * qty;
          const fitLoss = Math.max(0, cur.fit.score - next.fit.score);
          const ratio = fitLoss / Math.max(1, saving);
          if (!bestDowngrade || ratio < bestDowngrade.ratio) bestDowngrade = { slotKey: slot.key, next, ratio };
        }
      }
      if (!bestDowngrade) break;
      chosenBySlot[bestDowngrade.slotKey] = bestDowngrade.next;
    }
  } else if (softTarget && strategy !== 'premium') {
    // Soft target: gently try to move closer to target on Value & Balanced without sacrificing hard requirements
    let guard = 0;
    while (totalCost() > softTarget * 1.1 && guard < 40) {
      guard += 1;
      let bestDowngrade = null;
      for (const slot of slots) {
        const cur = chosenBySlot[slot.key];
        if (!cur || cur.locked) continue;
        const otherUsed = new Set(Object.entries(chosenBySlot).filter(([k]) => k !== slot.key).map(([, e]) => e.product.id));
        const cheaper = (candidatesBySlot[slot.key] || [])
          .filter((c) => !otherUsed.has(c.product.id) && c.product.price < cur.product.price && c.fit.suitable)
          .sort((a, b) => b.product.price - a.product.price);
        if (cheaper.length > 0) {
          const next = cheaper[0];
          const fitLoss = Math.max(0, cur.fit.score - next.fit.score);
          if (fitLoss <= 12 && (!bestDowngrade || fitLoss < bestDowngrade.fitLoss)) {
            bestDowngrade = { slotKey: slot.key, next, fitLoss };
          }
        }
      }
      if (!bestDowngrade) break;
      chosenBySlot[bestDowngrade.slotKey] = bestDowngrade.next;
    }
  }

  // Upgrade pass for Balanced & Premium when headroom exists (or unlimited!)
  if (strictMax && (strategy === 'premium' || strategy === 'balanced')) {
    let upGuard = 0;
    while (upGuard < 60) {
      upGuard += 1;
      const remaining = strictMax - totalCost();
      if (remaining <= 0) break;
      let bestUpgrade = null;
      for (const slot of slots) {
        const cur = chosenBySlot[slot.key];
        if (!cur || cur.locked) continue;
        const otherUsed = new Set(Object.entries(chosenBySlot).filter(([k]) => k !== slot.key).map(([, e]) => e.product.id));
        const qty = Math.max(1, Number(quantityMap[cur.product.id] || 1));
        const better = (candidatesBySlot[slot.key] || []).filter(
          (c) =>
            !otherUsed.has(c.product.id) &&
            c.product.price > cur.product.price &&
            (c.product.price - cur.product.price) * qty <= remaining &&
            (strategy === 'premium'
              ? (c.product.qualityTier || 3) >= (cur.product.qualityTier || 3)
              : c.fit.score >= cur.fit.score && (c.product.qualityTier || 3) > (cur.product.qualityTier || 3))
        );
        if (better.length > 0) {
          better.sort((a, b) => (b.product.qualityTier || 3) * 20 + b.fit.score - ((a.product.qualityTier || 3) * 20 + a.fit.score));
          const cand = better[0];
          const gain = (cand.product.qualityTier - cur.product.qualityTier) * 20 + (cand.fit.score - cur.fit.score) + 1;
          if (gain > 0 && (!bestUpgrade || gain > bestUpgrade.gain)) bestUpgrade = { slotKey: slot.key, cand, gain };
        }
      }
      if (!bestUpgrade) break;
      chosenBySlot[bestUpgrade.slotKey] = bestUpgrade.cand;
    }
  }

  const items = [];
  const selectedProducts = [];
  const finalUsedIds = new Set();
  const advantages = [];
  const tradeoffs = [];

  for (const slot of slots) {
    const entry = chosenBySlot[slot.key];
    if (!entry) continue;
    const p = entry.product;
    const qty = Math.max(1, Math.min(p.stock, Number(quantityMap[p.id] || 1)));
    selectedProducts.push(p);
    finalUsedIds.add(p.id);

    const roleExplanation =
      slot.role === 'requested'
        ? `Requested by you — selected for ${strategy === 'value' ? 'practical value' : strategy === 'premium' ? 'top quality & specs' : 'balanced performance & price'}.`
        : slot.whySuggested || `Suggested complement for your ${req.objective}.`;

    items.push({
      slotKey: slot.key,
      slotLabel: slot.label,
      role: slot.role,
      originLabel: slot.originLabel,
      whySuggested: slot.whySuggested || '',
      category: p.category,
      productId: p.id,
      name: p.name,
      brand: p.brand,
      image: p.images?.[0],
      source: p.source || null,
      price: p.price,
      mrp: p.mrp,
      stock: p.stock,
      quantity: qty,
      lineTotal: p.price * qty,
      locked: Boolean(entry.locked),
      highlights: p.highlights || [],
      rating: p.rating,
      reviewCount: p.reviewCount,
      specs: p.specs,
      fit: entry.fit,
      reason: roleExplanation,
      alternatives: (candidatesBySlot[slot.key] || [])
        .filter((c) => c.product.id !== p.id)
        .slice(0, 6)
        .map((c) => ({
          productId: c.product.id,
          name: c.product.name,
          brand: c.product.brand,
          price: c.product.price,
          image: c.product.images?.[0],
          source: c.product.source || null,
          rating: c.product.rating,
          stock: c.product.stock,
          fitScore: c.fit.score,
          suitable: c.fit.suitable,
          priceDelta: c.product.price - p.price,
        })),
    });

    if (!entry.fit.suitable && entry.fit.hardViolations?.length) {
      tradeoffs.push(`${p.name}: ${entry.fit.hardViolations[0]}`);
    }
  }

  const total = totalCost();
  const mrpTotal = items.reduce((s, it) => s + (it.mrp || it.price) * it.quantity, 0);
  const withinBudget = strictMax ? total <= strictMax : true;
  const remainingBudget = strictMax ? strictMax - total : null;
  const targetDelta = softTarget ? total - softTarget : null;
  const compatibility = checkBasketCompatibility(selectedProducts, products);
  const missingSlots = slotChecklist.filter((s) => s.status === 'missing');

  if (budgetMode === 'none' || budgetMode === 'unlimited') {
    if (items.length > 0) {
      advantages.push(`No budget cap applied — showing ${items.length}/${slots.length} matched items at ${formatINR(total)}.`);
    }
    if (strategy === 'value') tradeoffs.push('Prioritizes affordability over top-tier specs.');
    if (strategy === 'premium') tradeoffs.push('Higher upfront cost for strongest available specs & build quality.');
  } else if (budgetMode === 'soft_target' && softTarget) {
    if (total <= softTarget) {
      advantages.push(`Stays ${formatINR(softTarget - total)} below your ~${formatINR(softTarget)} soft target.`);
    } else {
      tradeoffs.unshift(`Total is ${formatINR(total - softTarget)} above your ~${formatINR(softTarget)} soft target for stronger suitability.`);
    }
  } else if (strictMax) {
    if (withinBudget && items.length > 0) {
      advantages.push(`Strictly within ${formatINR(strictMax)} limit (${formatINR(remainingBudget)} remaining).`);
    } else if (!withinBudget) {
      tradeoffs.unshift(`Minimum available basket exceeds strict budget by ${formatINR(total - strictMax)}.`);
    }
  }

  if (compatibility.compatible && items.length > 1) {
    advantages.push('All selected products passed compatibility checks.');
  } else if (!compatibility.compatible) {
    tradeoffs.unshift(compatibility.summary);
  }
  if (mrpTotal > total) advantages.push(`Saves ${formatINR(mrpTotal - total)} off combined MRP.`);

  const basketFit = scoreBasketFit({
    items,
    total,
    maxBudget: strictMax,
    targetBudget: softTarget,
    budgetMode,
    req,
    compatibility,
    missingCategories: missingSlots.map((m) => m.label),
  });

  const optionalSuggestions = buildOptionalSuggestions(req, products, finalUsedIds, strategy);

  return {
    strategy,
    title,
    tagline,
    budgetMode,
    items,
    optionalSuggestions,
    slotChecklist,
    total,
    mrpTotal,
    savings: Math.max(0, mrpTotal - total),
    maxBudget: strictMax,
    targetBudget: softTarget,
    withinBudget,
    remainingBudget,
    targetDelta,
    compatibility,
    basketFit,
    advantages: [...new Set(advantages)].slice(0, 4),
    tradeoffs: [...new Set(tradeoffs)].slice(0, 4),
    missingRequirements,
    activeCap,
  };
}

export async function generateMissionBaskets({ goalText, products, overrides = {}, lockedMap = {}, quantityMap = {} }) {
  const requirements = await parseShoppingGoal(goalText, overrides, products);

  const strategies = [
    {
      strategy: 'value',
      title: 'Value Basket',
      tagline:
        requirements.budgetMode === 'none' || requirements.budgetMode === 'unlimited'
          ? 'Practical, well-rated essentials at the most sensible price'
          : 'Lowest practical total meeting your requested items',
    },
    {
      strategy: 'balanced',
      title: 'Balanced Basket',
      tagline: 'Optimal blend of quality, features, ratings, and value',
    },
    {
      strategy: 'premium',
      title: 'Premium Basket',
      tagline:
        requirements.budgetMode === 'strict'
          ? 'Best-in-class upgrades staying inside your strict maximum'
          : 'Strongest available specifications and build quality (no hidden cap)',
    },
  ];

  if (!requirements.plannedSlots?.length) {
    return {
      requirements,
      feasible: false,
      infeasibilityAdvice: {
        reason: `Could not identify matching product slots for "${goalText}". Try naming specific items or choose departments below.`,
        minimumRequiredBudget: 0,
        deficit: 0,
        suggestions: ['Pick departments manually below and click Re-optimize.'],
      },
      recommendedStrategy: 'balanced',
      baskets: [],
      generatedAt: new Date().toISOString(),
    };
  }

  const baskets = strategies.map((s) =>
    buildSlotBasedBasket({ ...s, req: requirements, products, lockedMap, quantityMap })
  );

  const minBasket = baskets[0];
  const hasStrictViolation = requirements.budgetMode === 'strict' && requirements.maxBudget && !minBasket.withinBudget;
  const hasMissing = (minBasket?.missingRequirements?.length || 0) > 0;
  const feasible = Boolean(minBasket && !hasStrictViolation && !hasMissing && minBasket.items.length > 0);
  let infeasibilityAdvice = null;

  if (!feasible) {
    const deficit = hasStrictViolation ? Math.max(0, (minBasket?.total || 0) - requirements.maxBudget) : 0;
    const suggestions = [];
    if (deficit > 0) {
      suggestions.push(`Increase budget to at least ${formatINR(minBasket.total)} (+${formatINR(deficit)}), or switch to a soft target.`);
    }
    if (hasMissing) {
      suggestions.push('Some items are not currently stocked in CartPilot — we never invent unavailable products. Available matched items are shown below.');
    }
    infeasibilityAdvice = {
      reason: hasMissing
        ? minBasket.missingRequirements.join(' ')
        : `Minimum cost for requested items is ${formatINR(minBasket.total)}, which is ${formatINR(deficit)} over your strict ${formatINR(requirements.maxBudget)} limit.`,
      minimumRequiredBudget: minBasket?.total || 0,
      deficit,
      suggestions,
    };
  }

  const recommendedStrategy = requirements.prefersPremium && requirements.budgetMode !== 'strict'
    ? 'premium'
    : hasStrictViolation
    ? 'value'
    : 'balanced';

  return {
    requirements,
    feasible,
    infeasibilityAdvice,
    recommendedStrategy,
    baskets,
    generatedAt: new Date().toISOString(),
  };
}

export function revalidateMissionSnapshot(mission, currentProducts = [], priceHistory = {}) {
  const productMap = new Map(currentProducts.map((p) => [p.id, p]));
  const snapshot = mission.savedBasket || { items: [] };
  const updatedItems = [];
  const changes = [];
  const selectedCurrentProducts = [];

  for (const snapItem of snapshot.items || []) {
    const cur = productMap.get(snapItem.productId);
    if (!cur || !cur.active) {
      changes.push({ type: 'unavailable', productId: snapItem.productId, name: snapItem.name, message: `${snapItem.name} is no longer available.` });
      const replacement = currentProducts
        .filter((p) => p.active && p.stock > 0 && p.category === snapItem.category)
        .sort((a, b) => Math.abs(a.price - snapItem.price) - Math.abs(b.price - snapItem.price))[0];
      if (replacement) {
        selectedCurrentProducts.push(replacement);
        updatedItems.push({ ...snapItem, replacedFrom: snapItem.productId, productId: replacement.id, name: replacement.name, brand: replacement.brand, image: replacement.images?.[0], source: replacement.source || null, price: replacement.price, stock: replacement.stock, lineTotal: replacement.price * snapItem.quantity, priceDelta: replacement.price - snapItem.price, reason: 'Suggested replacement.' });
      }
      continue;
    }
    const priceDelta = cur.price - snapItem.price;
    if (priceDelta !== 0) {
      changes.push({ type: priceDelta > 0 ? 'price_increase' : 'price_drop', productId: cur.id, name: cur.name, oldPrice: snapItem.price, newPrice: cur.price, delta: priceDelta, message: priceDelta > 0 ? `${cur.name} increased by ${formatINR(priceDelta)}.` : `${cur.name} dropped by ${formatINR(Math.abs(priceDelta))}!` });
    }
    if (cur.stock === 0) {
      changes.push({ type: 'out_of_stock', productId: cur.id, name: cur.name, message: `${cur.name} is currently out of stock.` });
      continue;
    }
    selectedCurrentProducts.push(cur);
    updatedItems.push({ ...snapItem, price: cur.price, stock: cur.stock, lineTotal: cur.price * Math.min(snapItem.quantity, Math.max(1, cur.stock)), priceDelta, historicalPrices: priceHistory[cur.id] || [] });
  }

  const updatedTotal = updatedItems.reduce((s, it) => s + it.lineTotal, 0);
  const compatibility = checkBasketCompatibility(selectedCurrentProducts, currentProducts);
  const strictMax = mission.requirements?.budgetMode === 'strict' ? mission.requirements?.maxBudget : null;

  return {
    checkedAt: new Date().toISOString(),
    hasChanges: changes.length > 0,
    changes,
    originalTotal: snapshot.total || 0,
    updatedTotal,
    totalDelta: updatedTotal - (snapshot.total || 0),
    updatedBasket: {
      ...snapshot,
      items: updatedItems,
      total: updatedTotal,
      maxBudget: strictMax || null,
      remainingBudget: strictMax ? strictMax - updatedTotal : null,
      withinBudget: strictMax ? updatedTotal <= strictMax : true,
      compatibility,
    },
  };
}
