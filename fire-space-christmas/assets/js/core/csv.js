/* Small, dependency-free CSV reader/writer. Handles quoted fields,
   commas, semicolons, tabs and CRLF. */

export function detectDelimiter(text) {
  const firstLine = String(text || "").split(/\r?\n/)[0] || "";
  const counts = {
    ",": (firstLine.match(/,/g) || []).length,
    ";": (firstLine.match(/;/g) || []).length,
    "\t": (firstLine.match(/\t/g) || []).length
  };
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
}

export function parseCsv(text) {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(source);
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let i = 0;

  while (i < source.length) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }
    if (char === '"') {
      quoted = true;
      i += 1;
      continue;
    }
    if (char === delimiter) {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }
    if (char === "\r") {
      i += 1;
      continue;
    }
    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
      continue;
    }
    field += char;
    i += 1;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((cell) => !String(cell).trim())) rows.pop();
  if (!rows.length) return { headers: [], rows: [], delimiter };
  const headers = rows[0].map((header) => String(header || "").trim());
  const data = rows.slice(1).map((cells) => {
    const object = {};
    headers.forEach((header, index) => {
      object[normalizeHeader(header)] = String(cells[index] === undefined ? "" : cells[index]).trim();
    });
    return object;
  });
  return { headers, rows: data, delimiter };
}

export function normalizeHeader(header) {
  const key = String(header || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
  const aliases = {
    name: "full_name",
    member: "full_name",
    member_name: "full_name",
    fullname: "full_name",
    username: "username",
    user: "username",
    handle: "username",
    moment: "moment",
    special_moment: "moment",
    memory: "moment",
    description: "description",
    message: "description",
    bio: "description",
    photo: "photo_url",
    image: "photo_url",
    photo_url: "photo_url",
    image_url: "photo_url",
    active: "active",
    status: "active"
  };
  return aliases[key] || key;
}

export function toCsv(headers, rows) {
  const escapeCell = (value) => {
    const text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r;]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  const lines = [headers.map(escapeCell).join(",")];
  rows.forEach((row) => {
    lines.push(headers.map((header) => escapeCell(row[header])).join(","));
  });
  return lines.join("\r\n");
}

export const MEMBER_CSV_HEADERS = [
  "full_name",
  "username",
  "moment",
  "description",
  "photo_url",
  "active"
];

export function memberTemplateCsv() {
  return `${MEMBER_CSV_HEADERS.join(",")}\r\n`;
}
