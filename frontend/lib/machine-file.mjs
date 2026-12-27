/** Reads a machine list from Excel, CSV or pasted cells, entirely in the browser. */

/** Splits CSV, semicolon or tab separated text, with quoted cells. */
export function parseTable(text) {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0];
  const separator = ["\t", ";", ","].find((mark) => firstLine.includes(mark)) ?? ",";
  const rows = [[""]];
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (char !== '"') row[row.length - 1] += char;
      else if (source[index + 1] === '"') row[row.length - 1] += source[++index];
      else quoted = false;
    } else if (char === '"' && !row[row.length - 1].trim()) {
      row[row.length - 1] = "";
      quoted = true;
    } else if (char === separator) row.push("");
    else if (char === "\n") rows.push([""]);
    else if (char !== "\r") row[row.length - 1] += char;
  }
  return tidy(rows);
}
const tidy = (rows) =>
  rows
    .map((row) => row.map((cell) => String(cell ?? "").replace(/\s+/g, " ").trim()))
    .filter((row) => row.some(Boolean));

const LIMIT = 20 * 1024 * 1024;
/** An .xlsx file is a zip of XML files. Browsers can unpack both, so no library is needed. */
async function unzip(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");
  const files = new Map();
  let offset = view.getUint32(end + 16, true);
  for (let count = view.getUint16(end + 10, true); count > 0; count--) {
    const nameLength = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    files.set(name, {
      method: view.getUint16(offset + 10, true),
      size: view.getUint32(offset + 20, true),
      start: view.getUint32(offset + 42, true),
    });
    offset += 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  return async (name) => {
    const file = files.get(name);
    if (!file) return null;
    const start = file.start + 30 + view.getUint16(file.start + 26, true) + view.getUint16(file.start + 28, true);
    const data = bytes.subarray(start, start + file.size);
    if (file.method === 0) return new TextDecoder().decode(data);
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const decoder = new TextDecoder();
    let text = "";
    let total = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      // A small file can unpack into gigabytes; stop long before that.
      total += part.value.length;
      if (total > LIMIT) throw new Error("too large");
      text += decoder.decode(part.value, { stream: true });
    }
    return text + decoder.decode();
  };
}
const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (xml) =>
  xml.replace(/&(#x?[\da-f]+|\w+);/gi, (match, name) =>
    name[0] === "#"
      ? String.fromCodePoint(Number(name[1].toLowerCase() === "x" ? `0${name.slice(1)}` : name.slice(1)))
      : (entities[name] ?? match),
  );
/** Text runs of one cell, without the phonetic hints some editors add. */
const runs = (xml) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => plain(match[1]))
    .join("");
export async function parseWorkbook(buffer) {
  const read = await unzip(buffer);
  const book = (await read("xl/workbook.xml")) ?? "";
  const links = (await read("xl/_rels/workbook.xml.rels")) ?? "";
  const sheetId = book.match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1];
  const link = [...links.matchAll(/<Relationship\b[^>]*>/g)].map((match) => match[0]).find((tag) => tag.includes(`Id="${sheetId}"`));
  const target = link?.match(/\bTarget="([^"]+)"/)?.[1] ?? "worksheets/sheet1.xml";
  const sheet = await read(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (!sheet) throw new Error("no sheet");
  const shared = [...((await read("xl/sharedStrings.xml")) ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => runs(match[1]));
  const rows = [];
  for (const [, row] of sheet.matchAll(/<row\b[^>]*?(?<!\/)>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const [, attributes, body = ""] of row.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const letters = attributes.match(/\br="([A-Z]+)/)?.[1];
      // Empty cells are left out of the file, so the letter decides the column.
      const column = letters ? [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1 : cells.length;
      if (column > 200) continue;
      const type = attributes.match(/\bt="(\w+)"/)?.[1];
      const value = plain(body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? "");
      cells[column] = type === "s" ? (shared[Number(value)] ?? "") : type === "inlineStr" ? runs(body) : value;
    }
    rows.push(Array.from(cells, (cell) => cell ?? ""));
  }
  return tidy(rows);
}
export async function readMachineFile(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error("This file is larger than 5 MB. Keep only the machine list.");
  if (/\.xls$/i.test(file.name)) throw new Error("This is an old Excel file. Save it as .xlsx or .csv, then try again.");
  if (/\.xlsx$/i.test(file.name)) {
    try {
      return await parseWorkbook(await file.arrayBuffer());
    } catch {
      throw new Error("This Excel file could not be read. Save it as .csv, then try again.");
    }
  }
  return parseTable(await file.text());
}

const HEADINGS = {
  asset_id: /^(?:(?:machine|asset|equipment|m\/c|mc)\s*)?(?:id|code|no\.?|number|tag)$|^(?:asset|tag|code|मशीन (?:नंबर|कोड))$/i,
  name: /^(?:(?:machine|asset|equipment|m\/c|mc)\s*)?name$|^(?:machine|equipment|मशीन(?: का नाम)?|नाम)$/i,
  model: /^(?:make|model|type|brand)\b|\bmodel\b|मॉडल/i,
  about: /description|details|notes|remarks|विवरण/i,
  location: /(?:location|place|area|department|dept|section|line|shop|plant|bay|जगह|स्थान)/i,
};
/** Which column holds what. Without headings the order is ID, name, place. */
export function guessColumns(rows) {
  const columns = {};
  const headings = rows[0] ?? [];
  for (const [field, pattern] of Object.entries(HEADINGS)) {
    const index = headings.findIndex((cell, position) => pattern.test(cell) && !Object.values(columns).includes(position));
    if (index >= 0) columns[field] = index;
  }
  // Many registers keep the machine's name under "Description".
  if (columns.name === undefined && columns.about !== undefined) {
    columns.name = columns.about;
    delete columns.about;
  }
  const hasHeadings = Object.keys(columns).length >= 2;
  return hasHeadings
    ? { hasHeadings, columns: { asset_id: -1, name: -1, location: -1, model: -1, about: -1, ...columns } }
    : { hasHeadings, columns: { asset_id: 0, name: 1, location: 2, model: 3, about: 4 } };
}
const machineKey = (id) => id.toLowerCase().replace(/[\s\-_/.]+/g, "");
/** Splits rows into machines that can be saved and rows that need attention, with the reason. */
export function readMachines(rows, { hasHeadings, columns }, existing = []) {
  const known = new Map(existing.map((machine) => [machineKey(machine.asset_id), machine.details]));
  const seen = new Set();
  const machines = [];
  const problems = [];
  rows.slice(hasHeadings ? 1 : 0).forEach((row, index) => {
    const line = index + (hasHeadings ? 2 : 1);
    const id = (row[columns.asset_id] ?? "").toUpperCase();
    // Lists without a separate name or place are common; the ID alone is enough to raise a ticket.
    const name = (row[columns.name] || id).slice(0, 60);
    const location = (row[columns.location] || "Not set").slice(0, 60);
    const key = machineKey(id);
    const reason = !id
      ? "No machine ID"
      : !/^[A-Z0-9][A-Z0-9 ./_-]{1,19}$/.test(id)
        ? "The ID needs 2 to 20 letters, numbers or - / . _"
        : name.length < 2
          ? "The name is too short"
          : seen.has(key)
            ? "The same ID is in the list twice"
            : null;
    if (reason) problems.push({ line, id: id || name, reason });
    else {
      seen.add(key);
      const model = (row[columns.model] ?? "").slice(0, 80);
      const about = (row[columns.about] ?? "").slice(0, 600);
      // Only the columns in the file change; everything else the helper knows stays.
      const details = { ...known.get(key), ...(model && { model }), ...(about && { about }) };
      machines.push({ asset_id: id, name, location, known: known.has(key), ...((model || about) && { details }) });
    }
  });
  return { machines, problems };
}
/** Quotes every cell, and disarms text that a spreadsheet would run as a formula. */
export function machinesToCsv(machines) {
  const cell = (value) => `"${(/^[=+\-@]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
  return ["Machine ID,Name,Place,Make and model,Description", ...machines.map((row) => [row.asset_id, row.name, row.location, row.details?.model ?? "", row.details?.about ?? ""].map(cell).join(","))].join("\r\n");
}
