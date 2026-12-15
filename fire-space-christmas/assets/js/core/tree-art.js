/* The illustrated Christmas tree, generated as inline SVG so ornaments can
   sit on top of it and remain interactive. */

export const TREE_CAPACITY = 168;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TIERS = [
  { top: 82, bottom: 205, half: 62 },
  { top: 124, bottom: 262, half: 104 },
  { top: 170, bottom: 322, half: 146 },
  { top: 220, bottom: 382, half: 188 },
  { top: 275, bottom: 444, half: 222 },
  { top: 334, bottom: 508, half: 246 },
  { top: 396, bottom: 574, half: 262 },
  { top: 462, bottom: 640, half: 272 },
  { top: 530, bottom: 704, half: 280 },
  { top: 596, bottom: 748, half: 288 }
];

function tierPath(topY, bottomY, half) {
  const cx = 300;
  const left = cx - half;
  const right = cx + half;
  const scallops = 8;
  let d = `M${cx} ${topY} C${cx - half * 0.32} ${topY + 26} ${left + 16} ${bottomY - 48} ${left} ${bottomY}`;
  for (let i = 0; i < scallops; i += 1) {
    const x1 = left + (2 * half * (i + 0.5)) / scallops;
    const x2 = left + (2 * half * (i + 1)) / scallops;
    const dip = 14 + (i % 2) * 8;
    d += ` Q${x1.toFixed(1)} ${(bottomY + dip).toFixed(1)} ${x2.toFixed(1)} ${bottomY}`;
  }
  d += ` C${right - 16} ${bottomY - 48} ${cx + half * 0.32} ${topY + 26} ${cx} ${topY} Z`;
  return d;
}

function needleTexture(random) {
  let out = "";
  TIERS.forEach((tier, index) => {
    const branches = 8;
    for (let i = 0; i < branches; i += 1) {
      const t = (i + 0.55) / branches;
      const x = 300 - tier.half + 2 * tier.half * t;
      const y = tier.bottom - 8;
      const startX = 300 + (random() - 0.5) * 24;
      const startY = tier.top + 20 + random() * 30;
      const midX = (startX + x) / 2 + (random() - 0.5) * 18;
      const midY = (startY + y) / 2 + 8;
      out += `<path d="M${startX.toFixed(1)} ${startY.toFixed(1)} Q${midX.toFixed(1)} ${midY.toFixed(
        1
      )} ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="#173426" stroke-width="1.5" opacity="${
        index > 5 ? 0.55 : 0.42
      }"/>`;
      for (let n = 0; n < 5; n += 1) {
        const nt = 0.25 + n * 0.16;
        const px = startX + (x - startX) * nt + (random() - 0.5) * 8;
        const py = startY + (y - startY) * nt + (random() - 0.5) * 8;
        const len = 5 + random() * 7;
        const up = n % 2 === 0 ? -1 : 1;
        out += `<path d="M${px.toFixed(1)} ${py.toFixed(1)} l${(len * (0.6 + random() * 0.6)).toFixed(
          1
        )} ${(up * len * 0.45).toFixed(1)}" stroke="#2f563f" stroke-width="1" stroke-linecap="round" opacity="${
          0.35 + random() * 0.25
        }"/>`;
      }
    }
  });
  return out;
}

function lightsMarkup(random) {
  let out = "";
  TIERS.forEach((tier, index) => {
    const count = 6 + Math.round(index * 0.7);
    for (let i = 0; i < count; i += 1) {
      const x = 300 + (random() * 2 - 1) * tier.half * 0.82;
      const y = tier.bottom - 18 - random() * 52;
      const r = 1.8 + random() * 1.7;
      const delay = (random() * 6).toFixed(2);
      out += `<circle class="tree-light" cx="${x.toFixed(1)}" cy="${y.toFixed(
        1
      )}" r="${r.toFixed(1)}" fill="#FFE2A0" style="animation-delay:${delay}s" opacity=".85"/>`;
    }
  });
  return out;
}

function goldStars(random) {
  let out = "";
  for (let i = 0; i < 9; i += 1) {
    const tier = TIERS[2 + Math.floor(random() * 7)];
    const x = 300 + (random() * 2 - 1) * tier.half * 0.72;
    const y = tier.bottom - 40 - random() * 80;
    const s = 2 + random() * 3;
    out += `<path d="M${x} ${y - s} C${x + s * 0.18} ${y - s * 0.18} ${x + s * 0.18} ${
      y - s * 0.18
    } ${x + s} ${y} C${x + s * 0.18} ${y + s * 0.18} ${x + s * 0.18} ${y + s * 0.18} ${x} ${
      y + s
    } C${x - s * 0.18} ${y + s * 0.18} ${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} C${
      x - s * 0.18
    } ${y - s * 0.18} ${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z" fill="#EDC484" opacity="${
      0.35 + random() * 0.35
    }"/>`;
  }
  return out;
}

export function treeSvgMarkup() {
  const random = mulberry32(20261225);
  const foliage = TIERS.map((tier, index) => {
    const dark = index % 2 === 0 ? "#1B3A29" : "#1E3F2C";
    return `<path d="${tierPath(tier.top, tier.bottom, tier.half)}" fill="${dark}" stroke="#10281C" stroke-width=".5"/>`;
  }).join("");
  const innerFoliage = TIERS.map(
    (tier, index) =>
      `<path d="${tierPath(tier.top + 16, tier.bottom - 16, tier.half * 0.78)}" fill="${
        index % 2 === 0 ? "#2A4B36" : "#31553E"
      }" opacity=".68"/>`
  ).join("");
  const sheen = TIERS.map(
    (tier) =>
      `<path d="M${300 - tier.half * 0.58} ${tier.bottom - 52} C${300 - tier.half * 0.22} ${
        tier.bottom - 110
      } ${300 + tier.half * 0.14} ${tier.bottom - 92} ${300 + tier.half * 0.5} ${
        tier.bottom - 56
      }" fill="none" stroke="#6E9070" stroke-width="1.4" opacity=".16"/>`
  ).join("");

  return `
  <svg class="tree-svg" viewBox="0 0 600 800" role="img" aria-label="Un gran ?rbol de Navidad suavemente iluminado, esperando ser decorado">
    <defs>
      <radialGradient id="treeHalo" cx="50%" cy="47%" r="52%">
        <stop offset="0" stop-color="#FFF3D9" stop-opacity=".9"/>
        <stop offset=".55" stop-color="#F6DFC0" stop-opacity=".42"/>
        <stop offset="1" stop-color="#F6DFC0" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="trunkGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#4A2A18"/>
        <stop offset=".5" stop-color="#7A4B2B"/>
        <stop offset="1" stop-color="#3A2012"/>
      </linearGradient>
      <linearGradient id="potGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#9A6B35"/>
        <stop offset=".45" stop-color="#D9AE63"/>
        <stop offset="1" stop-color="#8A5A2B"/>
      </linearGradient>
      <linearGradient id="skirtGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9B1222"/>
        <stop offset=".55" stop-color="#740107"/>
        <stop offset="1" stop-color="#4A0004"/>
      </linearGradient>
      <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#FFF6D8" stop-opacity=".95"/>
        <stop offset=".4" stop-color="#F3D9B4" stop-opacity=".55"/>
        <stop offset="1" stop-color="#F3D9B4" stop-opacity="0"/>
      </radialGradient>
      <filter id="treeSoft" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="9"/>
      </filter>
    </defs>

    <ellipse cx="300" cy="402" rx="320" ry="360" fill="url(#treeHalo)"/>
    <ellipse cx="300" cy="752" rx="230" ry="26" fill="#3E0207" opacity=".18" filter="url(#treeSoft)"/>

    <!-- trunk and stand -->
    <rect x="284" y="680" width="32" height="88" rx="6" fill="url(#trunkGrad)"/>
    <path d="M250 744h100l-8 44h-84z" fill="url(#potGrad)" stroke="#7C531E" stroke-width="1"/>
    <path d="M254 756h92M258 772h84" stroke="#F3D9B4" stroke-width="2" opacity=".28"/>
    <path d="M268 788v10M332 788v10" stroke="#7C531E" stroke-width="5" stroke-linecap="round"/>

    <!-- velvet tree skirt -->
    <path d="M300 690c-92 0-160 28-160 54 0 18 66 28 160 28s160-10 160-28c0-26-68-54-160-54Z" fill="url(#skirtGrad)"/>
    <path d="M300 696c-55 0-98 12-112 25M300 696c55 0 98 12 112 25" fill="none" stroke="#C15A63" stroke-width="1.5" opacity=".35"/>
    <path d="M220 722c18 18 48 27 80 27s62-9 80-27" fill="none" stroke="#3E0207" stroke-width="8" opacity=".18"/>

    <!-- tree layers -->
    <g>${foliage}</g>
    <g>${innerFoliage}</g>
    <g>${needleTexture(random)}</g>
    <g>${sheen}</g>

    <!-- warm lights -->
    <g class="tree-lights">${lightsMarkup(random)}${goldStars(random)}</g>

    <!-- gifts around the base -->
    <g>
      <g transform="translate(78 676)">
        <rect x="0" y="28" width="100" height="64" rx="5" fill="#EDC484" stroke="#B8874A" stroke-width=".8"/>
        <rect x="42" y="28" width="16" height="64" fill="#740107"/>
        <rect x="0" y="54" width="100" height="10" fill="#870011"/>
        <path d="M50 28c-20-8-27-27-14-29 11-2 16 14 14 29Z" fill="#2F523C"/>
        <path d="M58 28c20-8 27-27 14-29-11-2-16 14-14 29Z" fill="#3E654C"/>
      </g>
      <g transform="translate(186 700)">
        <rect x="0" y="18" width="78" height="56" rx="4" fill="#870011" stroke="#580000" stroke-width=".8"/>
        <rect x="32" y="18" width="14" height="56" fill="#EDC484"/>
        <rect x="0" y="40" width="78" height="8" fill="#D9AE63"/>
        <circle cx="39" cy="18" r="9" fill="#EDC484"/>
        <path d="M39 18c-11-5-15-16-8-18 7-2 9 9 8 18Z" fill="#F3D9B4"/>
        <path d="M39 18c11-5 15-16 8-18-7-2-9 9-8 18Z" fill="#F3D9B4"/>
      </g>
      <g transform="translate(402 690)">
        <rect x="0" y="25" width="92" height="60" rx="5" fill="#2F523C" stroke="#1A3426" stroke-width=".8"/>
        <rect x="38" y="25" width="15" height="60" fill="#EDC484"/>
        <rect x="0" y="49" width="92" height="9" fill="#D9AE63"/>
        <path d="M45 25c-16-7-21-24-11-26 9-2 13 13 11 26Z" fill="#EDC484"/>
        <path d="M51 25c16-7 21-24 11-26-9-2-13 13-11 26Z" fill="#D9AE63"/>
      </g>
    </g>

    <!-- top glow for the star button -->
    <circle cx="300" cy="58" r="62" fill="url(#starGlow)"/>
    <g class="tree-star-hint" aria-hidden="true">
      <path d="M300 26c2.2 10.5 6.8 15.1 17.3 17.3-10.5 2.2-15.1 6.8-17.3 17.3-2.2-10.5-6.8-15.1-17.3-17.3 10.5-2.2 15.1-6.8 17.3-17.3Z" fill="#F3D9B4"/>
      <path d="M300 35c1.2 5.8 3.8 8.4 9.6 9.6-5.8 1.2-8.4 3.8-9.6 9.6-1.2-5.8-3.8-8.4-9.6-9.6 5.8-1.2 8.4-3.8 9.6-9.6Z" fill="#D9AE63"/>
    </g>
  </svg>`;
}

/* The same placement geometry is used by the SQL function place_ornament. */
export function placementForIndex(index, seedText = "fire-space") {
  const safeIndex = Math.max(0, Math.min(TREE_CAPACITY - 1, Number(index) || 0));
  let row = 1;
  let capacity = 3;
  let remaining = safeIndex;
  while (remaining >= capacity && row < 16) {
    remaining -= capacity;
    row += 1;
    capacity = row + 2;
  }
  const slot = remaining;
  const y = 24 + (row - 1) * (62 / 15);
  const half = 44 * ((y - 8) / 80);
  const cell = (half * 2) / capacity;

  let seed = 2166136261;
  const text = `${seedText}:${safeIndex}`;
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const rand = mulberry32(seed);
  const jitterX = rand();
  const jitterY = rand();
  const rot = rand();
  const scale = rand();
  const x = 50 - half + (slot + 0.5) * cell + (jitterX - 0.5) * cell * 0.32;
  return {
    x: Math.min(97, Math.max(3, x)),
    y: Math.min(92, Math.max(10, y + (jitterY - 0.5) * 1.1)),
    rotation: (rot - 0.5) * 18,
    scale: 0.9 + scale * 0.22
  };
}
