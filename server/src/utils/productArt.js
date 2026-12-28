// Generates crisp, studio-style vector SVG product artwork on the fly so
// every product always renders cleanly offline with zero broken external images.

const CATEGORY_BACKDROPS = {
  laptops: ['#EEF2FF', '#E0E7FF'],
  monitors: ['#ECFEFF', '#E0F2FE'],
  keyboards: ['#F5F3FF', '#EDE9FE'],
  mice: ['#F0FDF4', '#DCFCE7'],
  webcams: ['#FFF7ED', '#FFEDD5'],
  chairs: ['#F8FAFC', '#E2E8F0'],
  docks: ['#F1F5F9', '#E2E8F0'],
  audio: ['#FDF2F8', '#FCE7F3'],
  accessories: ['#FEFCE8', '#FEF3C7'],
  smartphones: ['#EFF6FF', '#DBEAFE'],
  tablets: ['#F0F9FF', '#E0F2FE'],
  watches: ['#F8FAFC', '#E2E8F0'],
  'mens-fashion': ['#EEF2FF', '#E2E8F0'],
  'womens-fashion': ['#FDF2F8', '#FCE7F3'],
  'ethnic-wear': ['#FFF1F2', '#FFE4E6'],
  footwear: ['#F0FDF4', '#E2E8F0'],
  'bags-luggage': ['#FFFBEB', '#FEF3C7'],
  jewellery: ['#FEFCE8', '#FDE68A'],
  sunglasses: ['#F1F5F9', '#CBD5E1'],
  beauty: ['#FDF2F8', '#F5F3FF'],
  fragrances: ['#FFFBEB', '#FDE68A'],
  'home-furniture': ['#F8FAFC', '#E2E8F0'],
  'home-decor': ['#ECFDF5', '#D1FAE5'],
  kitchen: ['#F0F9FF', '#E2E8F0'],
  'sports-fitness': ['#F5F3FF', '#EDE9FE'],
  groceries: ['#F0FDF4', '#DCFCE7'],
  automotive: ['#F1F5F9', '#E2E8F0'],
};

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLaptop(accent, body, screenGlow) {
  return `
    <ellipse cx="240" cy="288" rx="145" ry="14" fill="#0F172A" opacity="0.10"/>
    <rect x="108" y="102" width="264" height="162" rx="14" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="120" y="114" width="240" height="138" rx="6" fill="url(#screen)"/>
    <rect x="136" y="132" width="90" height="10" rx="5" fill="#FFFFFF" opacity="0.72"/>
    <rect x="136" y="150" width="136" height="8" rx="4" fill="#FFFFFF" opacity="0.35"/>
    <rect x="136" y="166" width="112" height="8" rx="4" fill="#FFFFFF" opacity="0.28"/>
    <rect x="136" y="186" width="64" height="24" rx="6" fill="${accent}" opacity="0.9"/>
    <circle cx="296" cy="184" r="30" fill="${screenGlow}" opacity="0.35"/>
    <circle cx="296" cy="184" r="16" fill="#FFFFFF" opacity="0.25"/>
    <path d="M78 266 H402 L416 280 C418 284 415 288 410 288 H70 C65 288 62 284 64 280 Z" fill="#CBD5E1"/>
    <rect x="206" y="266" width="68" height="6" rx="3" fill="#94A3B8"/>
    <circle cx="240" cy="108" r="2.5" fill="#64748B"/>
  `;
}

function renderMonitor(accent, body) {
  return `
    <ellipse cx="240" cy="296" rx="108" ry="12" fill="#0F172A" opacity="0.10"/>
    <rect x="224" y="238" width="32" height="46" rx="4" fill="#64748B"/>
    <path d="M180 292 C180 280 202 276 240 276 C278 276 300 280 300 292 Z" fill="#475569"/>
    <rect x="86" y="84" width="308" height="168" rx="12" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="96" y="94" width="288" height="142" rx="6" fill="url(#screen)"/>
    <rect x="118" y="116" width="122" height="54" rx="8" fill="#FFFFFF" opacity="0.16"/>
    <rect x="130" y="128" width="76" height="8" rx="4" fill="#FFFFFF" opacity="0.72"/>
    <rect x="130" y="144" width="96" height="6" rx="3" fill="#FFFFFF" opacity="0.38"/>
    <rect x="252" y="116" width="110" height="96" rx="8" fill="#FFFFFF" opacity="0.12"/>
    <path d="M268 190 L292 162 L316 174 L344 136" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="118" y="182" width="122" height="30" rx="6" fill="${accent}" opacity="0.88"/>
    <circle cx="240" cy="244" r="2.5" fill="${accent}"/>
  `;
}

function renderKeyboard(accent, body) {
  let keys = '';
  const rows = [
    { y: 152, count: 13, w: 22, gap: 4, startX: 84 },
    { y: 178, count: 12, w: 23, gap: 4.5, startX: 86 },
    { y: 204, count: 11, w: 24, gap: 5, startX: 90 },
  ];
  for (const r of rows) {
    for (let i = 0; i < r.count; i++) {
      const x = r.startX + i * (r.w + r.gap);
      const isAccent = (r.y === 152 && i === 0) || (r.y === 178 && i === r.count - 1);
      const fill = isAccent ? accent : '#FFFFFF';
      keys += `<rect x="${x}" y="${r.y}" width="${r.w}" height="20" rx="4" fill="${fill}" opacity="${isAccent ? 0.95 : 0.9}" stroke="#CBD5E1" stroke-width="0.8"/>`;
    }
  }
  return `
    <ellipse cx="240" cy="266" rx="168" ry="14" fill="#0F172A" opacity="0.10"/>
    <rect x="64" y="132" width="352" height="128" rx="18" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="74" y="142" width="332" height="108" rx="12" fill="#1E293B" opacity="0.22"/>
    ${keys}
    <rect x="150" y="230" width="180" height="16" rx="4" fill="#FFFFFF" opacity="0.92" stroke="#CBD5E1" stroke-width="0.8"/>
    <rect x="84" y="230" width="28" height="16" rx="4" fill="${accent}" opacity="0.88"/>
    <rect x="118" y="230" width="26" height="16" rx="4" fill="#FFFFFF" opacity="0.9"/>
    <rect x="336" y="230" width="28" height="16" rx="4" fill="#FFFFFF" opacity="0.9"/>
    <rect x="370" y="230" width="26" height="16" rx="4" fill="${accent}" opacity="0.88"/>
  `;
}

function renderMouse(accent, body) {
  return `
    <ellipse cx="240" cy="286" rx="76" ry="12" fill="#0F172A" opacity="0.10"/>
    <path d="M240 88 C292 88 318 134 318 198 C318 250 286 282 240 282 C194 282 162 250 162 198 C162 134 188 88 240 88 Z" fill="${body}" stroke="#334155" stroke-width="2"/>
    <path d="M168 172 H312" stroke="#64748B" stroke-width="1.5" opacity="0.45"/>
    <path d="M240 90 V172" stroke="#64748B" stroke-width="1.5" opacity="0.45"/>
    <rect x="232" y="116" width="16" height="36" rx="8" fill="${accent}"/>
    <circle cx="240" cy="226" r="6" fill="${accent}" opacity="0.5"/>
    <path d="M180 198 C184 236 202 260 226 266" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="0.22" stroke-linecap="round"/>
  `;
}

function renderWebcam(accent, body) {
  return `
    <ellipse cx="240" cy="284" rx="86" ry="11" fill="#0F172A" opacity="0.10"/>
    <path d="M188 244 L172 280 H308 L292 244 Z" fill="#475569"/>
    <rect x="216" y="218" width="48" height="30" rx="6" fill="#334155"/>
    <rect x="116" y="114" width="248" height="114" rx="28" fill="${body}" stroke="#334155" stroke-width="2"/>
    <circle cx="240" cy="171" r="40" fill="#0F172A" stroke="#475569" stroke-width="4"/>
    <circle cx="240" cy="171" r="26" fill="url(#screen)"/>
    <circle cx="240" cy="171" r="11" fill="#020617"/>
    <circle cx="231" cy="161" r="5" fill="#FFFFFF" opacity="0.65"/>
    <circle cx="156" cy="171" r="5" fill="${accent}"/>
    <rect x="308" y="164" width="28" height="14" rx="7" fill="#475569"/>
    <circle cx="322" cy="171" r="4" fill="#CBD5E1"/>
  `;
}

function renderChair(accent, body) {
  return `
    <ellipse cx="240" cy="304" rx="92" ry="11" fill="#0F172A" opacity="0.10"/>
    <path d="M240 246 V294" stroke="#475569" stroke-width="10" stroke-linecap="round"/>
    <path d="M240 278 L174 298 M240 278 L306 298 M240 278 L208 302 M240 278 L272 302" stroke="#334155" stroke-width="7" stroke-linecap="round"/>
    <circle cx="174" cy="298" r="7" fill="#0F172A"/>
    <circle cx="306" cy="298" r="7" fill="#0F172A"/>
    <circle cx="208" cy="302" r="7" fill="#0F172A"/>
    <circle cx="272" cy="302" r="7" fill="#0F172A"/>
    <rect x="172" y="216" width="136" height="32" rx="14" fill="${body}" stroke="#334155" stroke-width="2"/>
    <path d="M148 186 V218 H172 M332 186 V218 H308" fill="none" stroke="#475569" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="134" y="178" width="32" height="10" rx="5" fill="#1E293B"/>
    <rect x="314" y="178" width="32" height="10" rx="5" fill="#1E293B"/>
    <rect x="176" y="88" width="128" height="122" rx="34" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="190" y="102" width="100" height="94" rx="24" fill="${accent}" opacity="0.20"/>
    <rect x="198" y="152" width="84" height="30" rx="12" fill="${accent}" opacity="0.82"/>
    <rect x="206" y="60" width="68" height="24" rx="12" fill="${body}" stroke="#334155" stroke-width="2"/>
  `;
}

function renderDock(accent, body) {
  let ports = '';
  for (let i = 0; i < 6; i++) {
    const x = 114 + i * 44;
    ports += `<rect x="${x}" y="190" width="28" height="16" rx="3" fill="#0F172A" stroke="#475569" stroke-width="1"/>`;
    ports += `<rect x="${x + 5}" y="196" width="18" height="4" rx="1.5" fill="${i < 2 ? accent : '#94A3B8'}"/>`;
  }
  return `
    <ellipse cx="240" cy="256" rx="160" ry="13" fill="#0F172A" opacity="0.10"/>
    <rect x="82" y="160" width="316" height="82" rx="18" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="94" y="170" width="292" height="8" rx="4" fill="#FFFFFF" opacity="0.14"/>
    ${ports}
    <circle cx="110" cy="224" r="4" fill="#10B981"/>
    <rect x="336" y="220" width="38" height="8" rx="4" fill="${accent}" opacity="0.8"/>
    <path d="M240 160 V116 C240 96 276 96 276 116" fill="none" stroke="#475569" stroke-width="7" stroke-linecap="round"/>
    <rect x="268" y="112" width="16" height="24" rx="4" fill="${accent}"/>
  `;
}

function renderAudio(accent, body) {
  return `
    <ellipse cx="240" cy="288" rx="92" ry="12" fill="#0F172A" opacity="0.10"/>
    <path d="M138 196 C138 118 184 78 240 78 C296 78 342 118 342 196" fill="none" stroke="${body}" stroke-width="22" stroke-linecap="round"/>
    <path d="M138 196 C138 118 184 78 240 78 C296 78 342 118 342 196" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round" opacity="0.85"/>
    <rect x="114" y="176" width="54" height="92" rx="26" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="148" y="186" width="20" height="72" rx="10" fill="${accent}" opacity="0.88"/>
    <rect x="312" y="176" width="54" height="92" rx="26" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="312" y="186" width="20" height="72" rx="10" fill="${accent}" opacity="0.88"/>
  `;
}

function renderAccessory(accent, body) {
  return `
    <ellipse cx="240" cy="278" rx="92" ry="12" fill="#0F172A" opacity="0.10"/>
    <rect x="152" y="118" width="176" height="148" rx="28" fill="${body}" stroke="#334155" stroke-width="2"/>
    <rect x="184" y="150" width="112" height="58" rx="12" fill="${accent}" opacity="0.18"/>
    <path d="M248 156 L224 184 H240 L232 204 L256 176 H240 Z" fill="${accent}"/>
    <rect x="196" y="230" width="32" height="12" rx="3" fill="#0F172A"/>
    <rect x="252" y="230" width="32" height="12" rx="3" fill="#0F172A"/>
    <rect x="186" y="92" width="18" height="28" rx="4" fill="#94A3B8"/>
    <rect x="276" y="92" width="18" height="28" rx="4" fill="#94A3B8"/>
  `;
}

export function generateProductSvg(product, variant = 0) {
  const category = product?.category || 'accessories';
  const [bg1, bg2] = CATEGORY_BACKDROPS[category] || ['#F8FAFC', '#E2E8F0'];
  const accent = product?.visualProfile?.accentHex || '#4F46E5';
  const body = product?.visualProfile?.bodyHex || '#1E293B';
  const screenGlow = variant === 1 ? '#38BDF8' : accent;

  let shape = '';
  switch (category) {
    case 'laptops':
      shape = renderLaptop(accent, body, screenGlow);
      break;
    case 'monitors':
      shape = renderMonitor(accent, body);
      break;
    case 'keyboards':
      shape = renderKeyboard(accent, body);
      break;
    case 'mice':
      shape = renderMouse(accent, body);
      break;
    case 'webcams':
      shape = renderWebcam(accent, body);
      break;
    case 'chairs':
      shape = renderChair(accent, body);
      break;
    case 'docks':
      shape = renderDock(accent, body);
      break;
    case 'audio':
      shape = renderAudio(accent, body);
      break;
    default:
      shape = renderAccessory(accent, body);
      break;
  }

  const brand = escapeXml(product?.brand || 'CartPilot');
  const shortTag = escapeXml(product?.shortTag || category.toUpperCase());

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" width="480" height="360" role="img" aria-label="${escapeXml(product?.name || 'Product')}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${variant === 1 ? bg2 : bg1}"/>
      <stop offset="100%" stop-color="${variant === 1 ? bg1 : bg2}"/>
    </linearGradient>
    <linearGradient id="screen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect width="480" height="360" fill="url(#bg)"/>
  <circle cx="410" cy="60" r="90" fill="${accent}" opacity="0.06"/>
  <circle cx="64" cy="310" r="80" fill="${accent}" opacity="0.05"/>
  ${shape}
  <rect x="20" y="18" width="96" height="24" rx="12" fill="#FFFFFF" opacity="0.88"/>
  <text x="68" y="34" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="700" fill="#0F172A">${brand}</text>
  <text x="460" y="34" text-anchor="end" font-family="Inter,system-ui,sans-serif" font-size="10" font-weight="700" letter-spacing="0.8" fill="#475569">${shortTag}</text>
</svg>`;
}
