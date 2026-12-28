export function formatINR(amount) {
  const n = Math.round(Number(amount) || 0);
  return `₹${n.toLocaleString('en-IN')}`;
}

export function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const CATEGORY_LABELS = {
  laptops: 'Laptops',
  smartphones: 'Smartphones',
  tablets: 'Tablets',
  monitors: 'Monitors',
  keyboards: 'Keyboards',
  mice: 'Mice',
  webcams: 'Webcams',
  docks: 'Docks & Hubs',
  audio: 'Audio & Earbuds',
  watches: 'Watches & Smartwatches',
  accessories: 'Chargers & Tech',
  'mens-fashion': "Men's Fashion",
  'womens-fashion': "Women's Fashion",
  'ethnic-wear': 'Ethnic & Kurtis',
  footwear: 'Footwear & Sneakers',
  'bags-luggage': 'Bags & Backpacks',
  jewellery: 'Jewellery',
  sunglasses: 'Sunglasses',
  beauty: 'Beauty & Skincare',
  fragrances: 'Perfumes & Fragrances',
  chairs: 'Ergonomic Chairs',
  'home-furniture': 'Home Furniture',
  'home-decor': 'Home Decor',
  kitchen: 'Kitchen & Appliances',
  'sports-fitness': 'Sports & Fitness',
  groceries: 'Groceries & Daily',
  automotive: 'Automotive',
};

export function categoryLabel(slug) {
  return (
    CATEGORY_LABELS[slug] ||
    String(slug || '')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function humanSpecKey(key) {
  const map = {
    cpu: 'Processor',
    cpuTier: 'CPU Tier',
    ramGb: 'RAM',
    storageGb: 'Storage',
    gpu: 'Graphics',
    gpuTier: 'GPU Tier',
    screenInch: 'Screen Size',
    sizeInch: 'Display Size',
    resolution: 'Resolution',
    refreshHz: 'Refresh Rate',
    weightKg: 'Weight',
    batteryHrs: 'Battery Life',
    chargerWatt: 'Charger Wattage',
    os: 'Operating System',
    usbCPowerW: 'USB-C PD Output',
    colorGamut: 'Color Gamut',
    panel: 'Panel Type',
    vesa: 'VESA Mount',
    connectivity: 'Connectivity',
    switches: 'Switches',
    layout: 'Layout',
    backlight: 'Backlight',
    wireless: 'Wireless',
    dpi: 'Max DPI',
    weightG: 'Weight',
    ergonomic: 'Ergonomic Shape',
    interface: 'Interface',
    fps: 'Frame Rate',
    mic: 'Built-in Mic',
    autofocus: 'Autofocus',
    privacyShutter: 'Privacy Shutter',
    lumbar: 'Lumbar Support',
    armrests: 'Armrests',
    maxLoadKg: 'Max Load',
    meshBack: 'Mesh Back',
    headrest: 'Headrest',
    reclineDeg: 'Max Recline',
    upstream: 'Host Connection',
    maxPdW: 'Max PD Pass-through',
    usbAPorts: 'USB-A Ports',
    ethernet: 'Gigabit Ethernet',
    anc: 'Active Noise Cancellation',
    driverMm: 'Driver Size',
    wattage: 'Output Wattage',
    connector: 'Connector',
    cableIncluded: 'Cable Included',
    ports: 'Ports',
    videoOut: 'Video Outputs',
    inputs: 'Inputs',
    netWeight: 'Net Weight',
    netContent: 'Net Content',
    shelfLife: 'Shelf Life',
    dietary: 'Dietary Type',
    energyPer100g: 'Energy (per 100g)',
    proteinPer100g: 'Protein (per 100g)',
    proteinPerBar: 'Protein (per Bar)',
    fibrePerBar: 'Fibre (per Bar)',
    sugarAdded: 'Added Sugar',
    servings: 'Servings',
    roast: 'Roast Profile',
    inTheBox: 'In the Box',
    returnPolicy: 'Returns',
    shipping: 'Delivery',
    origin: 'Country of Origin',
    testing: 'Quality Testing',
    calories: 'Calories',
    vitamins: 'Vitamins & Minerals',
    packSize: 'Pack Size',
    packType: 'Packaging',
    mainIngredients: 'Key Ingredients',
    mainFruits: 'Fruit Ingredients',
    ingredients: 'Ingredients',
    dimensions: 'Dimensions',
    sku: 'SKU',
    brand: 'Brand',
    category: 'Department',
    warranty: 'Warranty',
    waterResistance: 'Water Resistance',
    capacityL: 'Capacity',
    capacityMl: 'Capacity',
    thicknessMm: 'Thickness',
    totalWeightKg: 'Total Weight',
    volumeMl: 'Volume',
    keyIngredient: 'Active Ingredient',
    skinType: 'Skin Type',
    fragranceFree: 'Fragrance-Free',
    spf: 'Sun Protection',
    finish: 'Finish',
    concentration: 'Concentration',
    notes: 'Fragrance Notes',
    material: 'Material',
    fit: 'Fit',
    sleeve: 'Sleeve',
    occasion: 'Occasion',
    gender: 'Gender',
    sizes: 'Available Sizes',
    pieces: 'Set Contents',
    length: 'Length',
    upper: 'Upper Material',
    sole: 'Sole',
    closure: 'Closure',
    dialColor: 'Dial Color',
    strap: 'Strap',
    display: 'Display',
    batteryDays: 'Battery Backup',
    calling: 'Bluetooth Calling',
    batteryMah: 'Battery Capacity',
    cameraMp: 'Main Camera',
    chargingW: 'Fast Charging',
    stylus: 'Stylus Included',
    laptopFitInch: 'Max Laptop Size',
    compartments: 'Compartments',
    insulationHrs: 'Temperature Retention',
  };
  return map[key] || String(key).replace(/([A-Z])/g, ' $1').replace(/^\w/, (c) => c.toUpperCase());
}

export function formatSpecValue(key, val) {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.map((v) => String(v).replace(/_/g, ' ').toUpperCase()).join(', ');
  if (key === 'ramGb') return `${val} GB`;
  if (key === 'storageGb') return val >= 1024 ? `${val / 1024} TB SSD` : `${val} GB SSD`;
  if (key === 'weightKg') return `${val} kg`;
  if (key === 'weightG') return `${val} g`;
  if (key === 'batteryHrs') return val > 0 ? `Up to ${val} hrs` : 'Wired';
  if (key === 'chargerWatt' || key === 'usbCPowerW' || key === 'maxPdW' || key === 'wattage')
    return `${val} W`;
  if (key === 'screenInch' || key === 'sizeInch') return `${val}"`;
  if (key === 'refreshHz') return `${val} Hz`;
  if (key === 'reclineDeg') return `${val}°`;
  if (key === 'maxLoadKg') return `${val} kg`;
  if (key === 'driverMm') return `${val} mm`;
  if (key === 'fps') return `${val} fps`;
  return String(val);
}

export const ORDER_STATUS_META = {
  confirmed: { label: 'Confirmed', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  packed: { label: 'Packed', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  shipped: { label: 'Shipped', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  out_for_delivery: { label: 'Out for Delivery', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  delivered: { label: 'Delivered', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Cancelled', color: 'bg-rose-50 text-rose-700 border-rose-200' },
};
