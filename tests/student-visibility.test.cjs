/* eslint-disable @typescript-eslint/no-require-imports -- Use the existing Node test runner without a bundler. */
const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

function renderPage(page, data, time) {
  const context = vm.createContext({
    Date: class extends Date {
      static now() { return Date.parse(time); }
    },
    process: { env: {} },
  });
  const modules = new Map();

  function load(name) {
    if (name === "react") {
      return { ...React, useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot() };
    }
    if (name === "swr") return { default: () => ({ data, isLoading: false }) };
    if (!name.startsWith("@/")) return require(name);
    if (modules.has(name)) return modules.get(name).exports;

    const base = path.join(__dirname, "../src", name.slice(2));
    const filename = existsSync(`${base}.ts`) ? `${base}.ts` : `${base}.tsx`;
    const loaded = { exports: {} };
    modules.set(name, loaded);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
    });
    vm.runInContext(`(function(require, module, exports) {${outputText}\n})`, context, { filename })(load, loaded, loaded.exports);
    return loaded.exports;
  }

  return renderToStaticMarkup(React.createElement(load(`@/app/(student)/${page}/page`).default));
}

function lot(id, package_name, activated_at) {
  return { id, package_name, activated_at, expires_at: "2027-03-01T00:00:00+07:00", sessions_total: 5, sessions_remaining: 3, status: "active" };
}

test("credits hide older package cards at midnight in Vietnam and retain their balance", () => {
  const oldLot = lot("old", "Gói mua trước mốc", "2026-12-13T16:59:59.999Z");
  const newLot = lot("new", "Gói mua đúng mốc", "2026-12-14T00:00:00+07:00");
  const credits = { lots: [oldLot, newLot], total_remaining: 6 };

  const before = renderPage("credits", credits, "2026-12-13T16:59:59.999Z");
  assert.match(before, /Gói mua trước mốc/);

  const atCutoff = renderPage("credits", credits, "2026-12-13T17:00:00Z");
  assert.doesNotMatch(atCutoff, /Gói mua trước mốc/);
  assert.match(atCutoff, /Gói mua đúng mốc/);
  assert.match(atCutoff, /Tổng số buổi còn lại<\/div><div[^>]*>6<\/div>/);
});

test("January still shows packages from December 14 and labels an empty filtered list", () => {
  const now = "2027-01-01T00:00:00+07:00";
  const oldLot = lot("old", "Gói cũ", "2026-12-13T04:00:00Z");
  const newLot = lot("new", "Gói mua trong tháng 12", "2026-12-18T03:00:00Z");
  const january = renderPage("credits", { lots: [oldLot, newLot], total_remaining: 6 }, now);
  assert.match(january, /Gói mua trong tháng 12/);
  assert.doesNotMatch(january, /Gói cũ/);

  const onlyOld = renderPage("credits", { lots: [oldLot], total_remaining: 3 }, now);
  assert.match(onlyOld, /Chưa có gói từ 14\/12\/2026/);
  assert.match(onlyOld, /Tổng số buổi còn lại<\/div><div[^>]*>3<\/div>/);
});

test("bookings use the class start date and keep future classes booked before the cutoff", () => {
  const bookings = [
    { id: "old", status: "attended", class_type_name: "Buổi học ngày 13", session_start_at: "2026-12-13T09:00:00+07:00" },
    { id: "old-unmarked", status: "booked", class_type_name: "Buổi cũ chưa điểm danh", session_start_at: "2026-12-13T16:59:59.999Z" },
    { id: "new", status: "booked", class_type_name: "Buổi mới đặt từ ngày 13", session_start_at: "2026-12-14T00:00:00+07:00", booked_at: "2026-12-13T07:00:00Z", cancellable: false },
  ];

  const before = renderPage("bookings", bookings, "2026-12-13T16:59:59.999Z");
  assert.match(before, /Buổi học ngày 13/);

  const atCutoff = renderPage("bookings", bookings, "2026-12-13T17:00:00Z");
  assert.doesNotMatch(atCutoff, /Buổi học ngày 13|Buổi cũ chưa điểm danh/);
  assert.match(atCutoff, /Buổi mới đặt từ ngày 13/);
  assert.match(atCutoff, /Trong 6h, không thể huỷ/);

  const onlyOld = renderPage("bookings", [bookings[0]], "2026-12-14T08:00:00+07:00");
  assert.match(onlyOld, /Chưa có buổi nào từ 14\/12\/2026/);
});
