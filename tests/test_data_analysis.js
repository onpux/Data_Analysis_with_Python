"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("skyblue_data.js", "utf8");
const sandbox = {
  console,
  TextEncoder,
  Blob: function () {},
  URL: { createObjectURL() {}, revokeObjectURL() {} },
  window: { addEventListener() {} },
  document: { getElementById: () => ({ addEventListener() {}, firstChild: null, removeChild() {}, appendChild() {} }) },
  FileReader: function () {}
};
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
const tools = sandbox.window.DataAnalysisTools;

test("RFC 4180 quoted fields, escaped quotes, BOM and CRLF", () => {
  const rows = tools.parseRFC4180('\uFEFFname,note\r\n"Smith, Ana","said ""hello"""\r\n');
  assert.deepEqual(Array.from(rows[0]), ["name", "note"]);
  assert.equal(rows[1][0], "Smith, Ana");
  assert.equal(rows[1][1], 'said "hello"');
});

test("multiline quoted fields and ragged rows fail safely", () => {
  assert.equal(tools.parseRFC4180('a,b\n"line 1\nline 2",3\n')[1][0], "line 1\nline 2");
  assert.throws(() => tools.parseRFC4180("a,b\n1\n"), /Row 2/);
});

test("empty and NaN values are excluded from numeric statistics", () => {
  assert.deepEqual(Array.from(tools.numericValues([["x"], ["2"], [""], ["NaN"], ["-1"], ["3"]], 0)), [2, -1, 3]);
  assert.equal(tools.summarize([2, -1, 3]).median, 2);
  assert.equal(tools.summarize([]).count, 0);
});

test("formula injection export is neutralized and CSV quoting is preserved", () => {
  assert.equal(tools.neutralizeFormula("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(tools.neutralizeFormula("+123"), "'+123");
  assert.equal(tools.neutralizeFormula("ordinary"), "ordinary");
  for (const input of ["-1+1", "\t=1", "\r=1", " =SUM(1,1)", " +1", "  -1", " @A1", " \t=1", "\n@A1"]) {
    assert.equal(tools.neutralizeFormula(input), "'" + input, `formula prefix was not neutralized: ${JSON.stringify(input)}`);
  }
  const csv = tools.serializeNeutralizedCSV([["name", "formula"], ["Ana", "=1+1"], ['Q, "A"', "@cmd"]]);
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes("'@cmd"));
  assert.match(csv, /"Q, ""A"""/);
});

test("input limits reject excess UTF-8 bytes, rows and columns", () => {
  assert.equal(tools.LIMITS.maxBytes, 2 * 1024 * 1024);
  assert.equal(tools.LIMITS.maxDataRows, 5000);
  assert.equal(tools.LIMITS.maxColumns, 64);
  assert.equal(tools.validateFileSize(tools.LIMITS.maxBytes), undefined);
  assert.throws(() => tools.validateFileSize(tools.LIMITS.maxBytes + 1), /2 MiB/);
  assert.throws(() => tools.parseRFC4180("x".repeat(tools.LIMITS.maxBytes + 1)), /2 MiB/);
  assert.throws(() => tools.parseRFC4180("é".repeat(tools.LIMITS.maxBytes / 2 + 1)), /2 MiB/);
  assert.throws(() => tools.parseRFC4180("x\n".repeat(tools.LIMITS.maxDataRows + 2)), /5,000-data-row/);
  assert.throws(() => tools.parseRFC4180(new Array(tools.LIMITS.maxColumns + 1).fill("x").join(",")), /64-column/);
});
