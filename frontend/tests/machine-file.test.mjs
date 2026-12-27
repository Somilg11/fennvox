import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { guessColumns, machinesToCsv, parseTable, parseWorkbook, readMachineFile, readMachines } from "../lib/machine-file.mjs";

/** The smallest zip an .xlsx reader needs: local headers, a directory and its end record. */
function zip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(offset, 16);
  const bytes = Buffer.concat([...parts, ...directory, end]);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
}

test("quoted cells, Excel semicolons and pasted tabs are read", () => {
  assert.deepEqual(parseTable('\uFEFFID,Name\r\nCV-1,"Belt, ""A"""\r\n\r\n'), [["ID", "Name"], ["CV-1", 'Belt, "A"']]);
  assert.deepEqual(parseTable("CV-1;Belt;Hall 1"), [["CV-1", "Belt", "Hall 1"]]);
  assert.deepEqual(parseTable("CV-1\tBelt, long\tHall 1"), [["CV-1", "Belt, long", "Hall 1"]]);
});

test("an Excel workbook keeps shared text, numbers, inline text and empty cells in place", async () => {
  const book = zip({
    "xl/workbook.xml": '<workbook><sheets><sheet name="M" sheetId="1" r:id="rId3"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId3" Target="worksheets/sheet7.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>Asset No</t></si><si><r><t>Press </t></r><r><t>&amp; die</t></r></si><si><t>मशीन</t></si></sst>",
    "xl/worksheets/sheet7.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Area</t></is></c></row>' +
      '<row r="2"/><row r="3"><c r="A3"><v>1042</v></c><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>2</v></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(await parseWorkbook(book), [["Asset No", "", "Area"], ["1042", "Press & die", "मशीन"]]);
  await assert.rejects(readMachineFile(new File(["not a workbook"], "a.xlsx")), /save it as \.csv/i);
  await assert.rejects(readMachineFile(new File(["x"], "a.xls")), /old Excel file/);
});

test("columns are found by heading in any order, or by position", () => {
  const { hasHeadings, columns } = guessColumns([["Department", "Machine Name", "Machine Code"]]);
  assert.ok(hasHeadings);
  assert.deepEqual(columns, { location: 0, name: 1, asset_id: 2, model: -1, about: -1 });
  assert.deepEqual(guessColumns([["CV-1", "Belt", "Hall"]]), { hasHeadings: false, columns: { asset_id: 0, name: 1, location: 2, model: 3, about: 4 } });
  assert.equal(guessColumns([["Tag", "Description", "Area"]]).columns.name, 1);
});

test("rows become machines, and every skipped row says why", () => {
  const rows = [["ID", "Name", "Place"], ["cv 04", "Belt", "Hall"], ["PR-1", "", ""], ["", "Lathe", "Hall"], ["PR 1", "Again", "Hall"], ["<b>", "Bad", "Hall"]];
  const { machines, problems } = readMachines(rows, guessColumns(rows), [{ asset_id: "CV-04", name: "", location: "" }]);
  assert.deepEqual(machines, [
    { asset_id: "CV 04", name: "Belt", location: "Hall", known: true },
    { asset_id: "PR-1", name: "PR-1", location: "Not set", known: false },
  ]);
  assert.deepEqual(problems.map((problem) => problem.line), [4, 5, 6]);
});

test("a model column fills in details without losing what the helper already knows", () => {
  const rows = [["ID", "Name", "Model", "Details"], ["CV-1", "Belt", "B200", ""], ["CV-2", "Belt 2", "", ""]];
  const { machines } = readMachines(rows, guessColumns(rows), [{ asset_id: "cv1", name: "", location: "", details: { model: "Old", about: "Kept" } }]);
  assert.deepEqual(machines[0].details, { model: "B200", about: "Kept" });
  assert.equal(machines[1].details, undefined);
});

test("an exported list loads again and cannot run as a formula", () => {
  const csv = machinesToCsv([{ asset_id: "CV-1", name: '=HYPERLINK("x")', location: "Hall, 1" }]);
  assert.deepEqual(parseTable(csv)[1], ["CV-1", `'=HYPERLINK("x")`, "Hall, 1", "", ""]);
});
