/* Hand-drawn SVG ornaments. No emoji, no external images. */

export const ORNAMENT_COLORS = {
  ruby: {
    label: "Rubí",
    main: "#870011",
    dark: "#580000",
    light: "#B83A47",
    accent: "#F3D9B4",
    deep: "#3E0207"
  },
  cherry: {
    label: "Cereza profunda",
    main: "#740107",
    dark: "#4A0004",
    light: "#A83A44",
    accent: "#EDC484",
    deep: "#320003"
  },
  gold: {
    label: "Oro antiguo",
    main: "#D9AE63",
    dark: "#A8752D",
    light: "#F5E0AC",
    accent: "#FFF8E7",
    deep: "#7C531E"
  },
  sand: {
    label: "Arena",
    main: "#EDC484",
    dark: "#B8874A",
    light: "#F8E6C8",
    accent: "#740107",
    deep: "#8A5F2B"
  },
  ivory: {
    label: "Marfil",
    main: "#F3D9B4",
    dark: "#C7A77E",
    light: "#FFF8EC",
    accent: "#870011",
    deep: "#9B7A50"
  },
  forest: {
    label: "Verde invierno",
    main: "#2F523C",
    dark: "#1A3426",
    light: "#5C8264",
    accent: "#EDC484",
    deep: "#10251A"
  }
};

export const ORNAMENT_TYPES = [
  { id: "bauble", label: "Esfera", note: "Un clásico de cristal" },
  { id: "star", label: "Estrella", note: "Una pequeña luz propia" },
  { id: "bell", label: "Campanita", note: "Un suave tintineo de alegría" },
  { id: "snowflake", label: "Copo de nieve", note: "Un deseo atrapado en invierno" },
  { id: "bow", label: "Moño de terciopelo", note: "Atado con cariño" },
  { id: "candy", label: "Bastón de caramelo", note: "Una dulce nota de diciembre" },
  { id: "gift", label: "Regalito", note: "Algo envuelto con amor" },
  { id: "heart", label: "Corazón", note: "Para quienes importan" },
  { id: "poinsettia", label: "Nochebuena", note: "Una flor de invierno" },
  { id: "moon", label: "Lunita", note: "Un deseo tranquilo para la noche" }
];

export const ORNAMENT_TYPE_IDS = ORNAMENT_TYPES.map((item) => item.id);
export const ORNAMENT_COLOR_IDS = Object.keys(ORNAMENT_COLORS);

export function ornamentLabel(type) {
  const found = ORNAMENT_TYPES.find((item) => item.id === type);
  return found ? found.label : "Adorno";
}

let uidCounter = 0;
function nextId(prefix) {
  uidCounter += 1;
  return `${prefix}${uidCounter}`;
}

function gradientDefs(palette, uid) {
  return `
    <defs>
      <radialGradient id="${uid}-body" cx="32%" cy="24%" r="78%">
        <stop offset="0" stop-color="${palette.light}"/>
        <stop offset=".42" stop-color="${palette.main}"/>
        <stop offset=".88" stop-color="${palette.dark}"/>
        <stop offset="1" stop-color="${palette.deep}"/>
      </radialGradient>
      <linearGradient id="${uid}-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#F9EBC1"/>
        <stop offset=".45" stop-color="#D9AE63"/>
        <stop offset="1" stop-color="#A8752D"/>
      </linearGradient>
      <linearGradient id="${uid}-paper" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#FFF9EE"/>
        <stop offset="1" stop-color="${palette.light}"/>
      </linearGradient>
      <mask id="${uid}-cane" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <rect width="64" height="64" fill="#000"/>
        <path d="M40 13v23c0 11-9 20-20 20S0 47 0 36" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
      </mask>
    </defs>
  `;
}

function loopTop(uid) {
  return `
    <path d="M32 1v5" stroke="#C9A227" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="32" cy="4" r="2.4" fill="none" stroke="#C9A227" stroke-width="1.4"/>
    <rect x="27" y="6.5" width="10" height="6" rx="2" fill="url(#${uid}-gold)" stroke="#8B6030" stroke-width=".5"/>
  `;
}

function shine(x = 24, y = 27, rx = 5.5, ry = 10, rotate = -28) {
  return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#FFF8EC" opacity=".28" transform="rotate(${rotate} ${x} ${y})"/>`;
}

function sparkle(cx, cy, r, color = "#FFF6DA", opacity = 0.8) {
  return `<path d="M${cx} ${cy - r} C${cx + r * 0.16} ${cy - r * 0.16} ${cx + r * 0.16} ${
    cy - r * 0.16
  } ${cx + r} ${cy} C${cx + r * 0.16} ${cy + r * 0.16} ${cx + r * 0.16} ${cy + r * 0.16} ${cx} ${
    cy + r
  } C${cx - r * 0.16} ${cy + r * 0.16} ${cx - r * 0.16} ${cy + r * 0.16} ${cx - r} ${cy} C${
    cx - r * 0.16
  } ${cy - r * 0.16} ${cx - r * 0.16} ${cy - r * 0.16} ${cx} ${cy - r}Z" fill="${color}" opacity="${opacity}"/>`;
}

function bauble(p, uid) {
  return `
    ${loopTop(uid)}
    <circle cx="32" cy="37" r="23" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".7" stroke-opacity=".42"/>
    <path d="M12 44c6 10 34 10 40 0" fill="none" stroke="${p.deep}" stroke-width="3" opacity=".28"/>
    <path d="M14 39c4 7 32 7 36 0" fill="none" stroke="${p.accent}" stroke-width=".8" opacity=".5"/>
    ${shine(24, 28, 6, 11, -28)}
    <circle cx="38" cy="45" r="1.5" fill="${p.accent}" opacity=".8"/>
    <circle cx="31" cy="49" r="1.1" fill="${p.accent}" opacity=".6"/>
    <circle cx="43" cy="36" r="1.3" fill="${p.accent}" opacity=".7"/>
    ${sparkle(40, 27, 3.6, "#FFF9E9", 0.9)}
    <ellipse cx="32" cy="61" rx="12" ry="2" fill="${p.deep}" opacity=".22"/>
  `;
}

function star(p, uid) {
  const outer = 24;
  const inner = 10.5;
  const cx = 32;
  const cy = 37;
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (Math.PI / 5) * i;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`);
  }
  return `
    ${loopTop(uid)}
    <path d="M${points.join(" L")}Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width="1" stroke-linejoin="round"/>
    <path d="M32 16 L36 32 L48 34 L38.5 41 L41 55 L32 47 L23 55 L25.5 41 L16 34 L28 32Z" fill="#FFF7E4" opacity=".2"/>
    <path d="M32 20 L34 33 L44 36 L35 40 L32 50 L29 40 L20 36 L30 33Z" fill="none" stroke="${p.accent}" stroke-width=".7" opacity=".65"/>
    ${sparkle(43, 24, 4, "#FFFDF2", 0.95)}
    <ellipse cx="32" cy="62" rx="10" ry="2" fill="${p.deep}" opacity=".18"/>
  `;
}

function bell(p, uid) {
  return `
    ${loopTop(uid)}
    <path d="M32 14c-4 0-7 3-7 7v7c0 7-4 10-7 14-1.5 2 0 4 2.4 4h19.2c2.4 0 3.9-2 2.4-4-3-4-7-7-7-14v-7c0-4-3-7-7-7Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".8" stroke-opacity=".45"/>
    <path d="M22 43c4 2 16 2 20 0" fill="none" stroke="${p.accent}" stroke-width="2" opacity=".8"/>
    <path d="M28 20c0-2.5 1.8-4.3 4-4.3" fill="none" stroke="#FFF8EC" stroke-width="2.4" opacity=".35" stroke-linecap="round"/>
    <circle cx="32" cy="50" r="3.2" fill="url(#${uid}-gold)" stroke="#8B6030" stroke-width=".5"/>
    <path d="M32 12c-2-5-8-6-9-2 2 2 5 3 9 4Z" fill="${p.accent}" opacity=".85"/>
    <path d="M32 12c2-5 8-6 9-2-2 2-5 3-9 4Z" fill="${p.accent}" opacity=".7"/>
    ${sparkle(22, 31, 3, "#FFF9EA", 0.7)}
  `;
}

function snowflake(p, uid) {
  const arms = [0, 60, 120, 180, 240, 300]
    .map(
      (angle) => `
      <g transform="rotate(${angle} 32 37)">
        <path d="M32 37V14" stroke="${p.main}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M32 21l-6-6M32 21l6-6M32 29l-4.5-4.5M32 29l4.5-4.5" stroke="${p.light}" stroke-width="2" stroke-linecap="round"/>
        <path d="M32 15l-3-4M32 15l3-4" stroke="${p.accent}" stroke-width="1.4" stroke-linecap="round"/>
      </g>`
    )
    .join("");
  return `
    ${loopTop(uid)}
    <circle cx="32" cy="37" r="21" fill="none" stroke="${p.accent}" stroke-width=".6" opacity=".22"/>
    ${arms}
    <circle cx="32" cy="37" r="4.5" fill="url(#${uid}-gold)" stroke="#8B6030" stroke-width=".5"/>
    ${sparkle(32, 37, 2, "#FFF9E9", 0.8)}
  `;
}

function bow(p, uid) {
  return `
    ${loopTop(uid)}
    <path d="M32 22C21 13 10 15 10 25c0 9 13 13 22 10Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".8"/>
    <path d="M32 22c11-9 22-7 22 3 0 9-13 13-22 10Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".8"/>
    <path d="M32 30c-3 8-10 12-18 13 6 5 14 4 18-3 4 7 12 8 18 3-8-1-15-5-18-13Z" fill="${p.dark}" opacity=".9"/>
    <path d="M27 28c-5 9-10 15-16 19" fill="none" stroke="${p.main}" stroke-width="4" stroke-linecap="round"/>
    <path d="M37 28c5 9 10 15 16 19" fill="none" stroke="${p.main}" stroke-width="4" stroke-linecap="round"/>
    <rect x="26" y="25" width="12" height="12" rx="4" fill="url(#${uid}-gold)" stroke="#8B6030" stroke-width=".6"/>
    <path d="M17 21c3-2 6-1 8 2" fill="none" stroke="#FFF8EC" stroke-width="1.6" opacity=".3" stroke-linecap="round"/>
    ${sparkle(49, 22, 3.2, "#FFF8E7", 0.8)}
  `;
}

function candy(p, uid) {
  return `
    ${loopTop(uid)}
    <g transform="translate(12 5) rotate(-18 20 27)">
      <path d="M40 13v23c0 11-9 20-20 20S0 47 0 36" fill="none" stroke="url(#${uid}-paper)" stroke-width="11" stroke-linecap="round"/>
      <g mask="url(#${uid}-cane)">
        <g stroke="${p.main}" stroke-width="4.4" opacity=".92">
          <path d="M-10 62L54 -2"/><path d="M-10 52L54 -12"/><path d="M-10 72L54 8"/>
        </g>
      </g>
      <path d="M40 13v23c0 11-9 20-20 20S0 47 0 36" fill="none" stroke="${p.accent}" stroke-width="1.2" opacity=".45"/>
      <path d="M40 13v23c0 4-1.5 8-4 11" fill="none" stroke="#FFFFFF" stroke-width="2.4" opacity=".45" stroke-linecap="round"/>
    </g>
    ${sparkle(45, 25, 3.2, "#FFF8E7", 0.8)}
  `;
}

function gift(p, uid) {
  return `
    ${loopTop(uid)}
    <rect x="13" y="27" width="38" height="29" rx="3" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".8" stroke-opacity=".4"/>
    <rect x="10" y="20" width="44" height="10" rx="2" fill="${p.light}" stroke="${p.accent}" stroke-width=".7" stroke-opacity=".4"/>
    <rect x="28" y="20" width="8" height="36" fill="url(#${uid}-gold)" opacity=".95"/>
    <rect x="10" y="31" width="44" height="5" fill="url(#${uid}-gold)" opacity=".9"/>
    <path d="M32 20c-8-9-17-10-17-3 0 5 8 7 17 5Z" fill="${p.accent}" opacity=".92"/>
    <path d="M32 20c8-9 17-10 17-3 0 5-8 7-17 5Z" fill="${p.accent}" opacity=".8"/>
    <circle cx="32" cy="21" r="4" fill="url(#${uid}-gold)" stroke="#8B6030" stroke-width=".5"/>
    <path d="M17 36h6M17 42h6" stroke="#FFF8EC" stroke-width="1.2" opacity=".25"/>
    ${sparkle(45, 39, 3, "#FFF8E7", 0.7)}
  `;
}

function heart(p, uid) {
  return `
    ${loopTop(uid)}
    <path d="M32 57C18 47 10 40 10 30c0-7 5-12 12-12 5 0 8 3 10 7 2-4 5-7 10-7 7 0 12 5 12 12 0 10-8 17-22 27Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".9" stroke-opacity=".55"/>
    <path d="M19 25c2-4 7-4 10 0" fill="none" stroke="#FFF8EC" stroke-width="2.2" opacity=".3" stroke-linecap="round"/>
    ${sparkle(32, 36, 5, "#FFF8E7", 0.8)}
    <path d="M16 47c4 4 9 8 16 13" fill="none" stroke="${p.accent}" stroke-width=".7" opacity=".35"/>
  `;
}

function poinsettia(p, uid) {
  const petals = [0, 60, 120, 180, 240, 300]
    .map(
      (angle) => `
      <g transform="rotate(${angle} 32 37)">
        <path d="M32 37C23 26 20 12 32 12c12 0 9 14 0 25Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".6" stroke-opacity=".4"/>
        <path d="M32 37c-5-8-6-16-1-21" fill="none" stroke="${p.light}" stroke-width="1.4" opacity=".55"/>
      </g>`
    )
    .join("");
  const inner = [30, 90, 150, 210, 270, 330]
    .map(
      (angle) => `
      <g transform="rotate(${angle} 32 37) scale(.62) translate(20 22)">
        <path d="M32 37C23 26 20 12 32 12c12 0 9 14 0 25Z" fill="${p.light}" opacity=".9"/>
      </g>`
    )
    .join("");
  return `
    ${loopTop(uid)}
    ${petals}
    ${inner}
    <circle cx="32" cy="37" r="5.5" fill="url(#${uid}-gold)" stroke="#8B6030" stroke-width=".6"/>
    <g fill="#FFF8E7" opacity=".85">
      <circle cx="30" cy="35" r=".9"/><circle cx="35" cy="36" r=".9"/><circle cx="32" cy="40" r=".9"/>
    </g>
    ${sparkle(49, 22, 3, "#FFF8E7", 0.75)}
  `;
}

function moon(p, uid) {
  return `
    ${loopTop(uid)}
    <path d="M40 12c-13 2-22 12-22 24 0 12 9 20 20 20 5 0 9-1.5 12-4-16 0-24-7-24-17 0-9 6-17 14-23Z" fill="url(#${uid}-body)" stroke="${p.accent}" stroke-width=".8" stroke-opacity=".5"/>
    <path d="M32 20c-6 5-9 11-9 17 0 7 4 12 10 15" fill="none" stroke="#FFF8EC" stroke-width="2.2" opacity=".25" stroke-linecap="round"/>
    ${sparkle(46, 25, 4.2, "#FFF8E7", 0.95)}
    ${sparkle(43, 48, 2.6, "#FFF8E7", 0.7)}
    ${sparkle(22, 22, 2.2, "#FFF8E7", 0.55)}
  `;
}

const RENDERERS = { bauble, star, bell, snowflake, bow, candy, gift, heart, poinsettia, moon };

export function ornamentSvg(type, colorId) {
  const palette = ORNAMENT_COLORS[colorId] || ORNAMENT_COLORS.ruby;
  const renderer = RENDERERS[type] || bauble;
  const uid = nextId("orn");
  return `<svg class="ornament-svg" viewBox="0 0 64 64" role="presentation" focusable="false" aria-hidden="true">${gradientDefs(
    palette,
    uid
  )}${renderer(palette, uid)}</svg>`;
}

export function ornamentMarkup(type, colorId, extraClass = "") {
  return `<span class="ornament-art ${extraClass}" data-type="${type}" data-color="${colorId}">${ornamentSvg(
    type,
    colorId
  )}</span>`;
}
