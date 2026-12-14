// The UI is composed from the kit's primitives (components/ui). Outside that folder, anywhere in apps/web:
//  1. no raw <button>, <dialog> or <input> (a hidden input carries a value and draws nothing: allowed);
//  2. no import of an external UI library (ui-sdk, CodeMirror, icon sets, Radix, class-variance-authority, ...).
// A missing piece is added to components/ui first (DESIGN.md: "add a variant here first when one is missing").
// The few exceptions are listed below, each with its reason. To allow a file, add it to IMPORT_EXCEPTIONS with the
// reason; a raw element is never excepted: use or add a primitive.
// Prints each offender as file:line and exits 1; `--self-test` proves the check refuses each kind.
//
// Usage: node scripts/check-ui-kit.mjs [--self-test]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "apps/web");
const KIT = `components${sep}ui${sep}`;
const SKIP_DIRS = new Set(["node_modules", ".next", "public", "coverage", "test-results", "playwright-report"]);
const SOURCE = /\.(tsx?|jsx?|mjs|cjs)$/;

/** Files outside components/ui that may import an external UI library, and why. */
const IMPORT_EXCEPTIONS = new Map([
  ["lib/render.tsx", "the kit's `render` prop helper (ui-sdk's RenderProp type), used only by components/ui"],
]);

/** Packages that draw UI, or style it: only components/ui may import them. */
const UI_LIBRARIES = [
  "@ui-sdk",
  "@codemirror",
  "@lezer",
  "codemirror",
  "@uiw",
  "lucide-react",
  "@hugeicons",
  "@phosphor-icons",
  "react-icons",
  "@tabler",
  "@heroicons",
  "@radix-ui",
  "@base-ui",
  "@headlessui",
  "class-variance-authority",
];
const escapeRegex = (name) => name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const LIBRARY = UI_LIBRARIES.map(escapeRegex).join("|");
// `from "x"`, `import "x"`, `import("x")` and `require("x")`: the package itself or any path inside it.
const IMPORT = new RegExp(
  `(?:\\bfrom\\s*|\\bimport\\s*\\(?\\s*|\\brequire\\s*\\(\\s*)["']((?:${LIBRARY})(?:/[^"']*)?)["']`,
  "g",
);

/** The source with comments blanked out (line numbers kept), so prose about a <button> or an import is not flagged. */
export function stripComments(source) {
  return source.replace(
    /\/\*[\s\S]*?\*\/|(^|[^:"'`\\])\/\/[^\n]*/g,
    (match, lead) => (lead ?? "") + match.slice((lead ?? "").length).replace(/[^\n]/g, " "),
  );
}

/** The raw elements in one file's source, as `{ line, tag }`; attributes are scanned with braces balanced. */
export function rawElements(source) {
  const text = stripComments(source);
  const found = [];
  for (const match of text.matchAll(/<(button|dialog|input)(?=[\s/>])/g)) {
    let depth = 0;
    let quote = null;
    let end = match.index + match[0].length;
    for (; end < text.length; end++) {
      const ch = text[end];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0) break;
    }
    const attributes = text.slice(match.index, end);
    if (match[1] === "input" && /\btype\s*=\s*["']hidden["']/.test(attributes)) continue;
    found.push({ line: text.slice(0, match.index).split("\n").length, tag: match[1] });
  }
  return found;
}

/** The external UI library imports in one file's source, as `{ line, from }`. */
export function libraryImports(source) {
  const text = stripComments(source);
  return [...text.matchAll(IMPORT)].map((match) => ({
    line: text.slice(0, match.index).split("\n").length,
    from: match[1],
  }));
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (SOURCE.test(path)) yield path;
  }
}

if (process.argv.includes("--self-test")) {
  const assert = (ok, what) => {
    if (!ok) {
      console.error(`self-test failed: ${what}`);
      process.exit(1);
    }
  };
  assert(rawElements("<button type='button'>x</button>").length === 1, "a raw button is refused");
  assert(rawElements("<dialog open>x</dialog>").length === 1, "a raw dialog is refused");
  assert(rawElements('<input name="a" />').length === 1, "a raw input is refused");
  assert(rawElements('<input\n  name="a"\n  onChange={() => x}\n/>').length === 1, "a multi-line input is refused");
  assert(rawElements('<input type="hidden" name="a" />').length === 0, "a hidden input is allowed");
  assert(
    rawElements('<input onChange={() => x} type="hidden" />').length === 0,
    "a hidden input with an arrow is allowed",
  );
  assert(rawElements("<Button>x</Button> <InputGroup />").length === 0, "kit components are allowed");
  assert(rawElements("// a <button> in prose\n/* <dialog> */").length === 0, "comments are not flagged");
  const refused = [
    'import { x } from "@ui-sdk/react/progress";',
    'import {\n  a,\n} from "lucide-react";',
    'import "@codemirror/view";',
    'const m = await import("@codemirror/view");',
    'const m = require("class-variance-authority");',
    'export * from "@radix-ui/react-dialog";',
    'import x from "codemirror";',
    'import { y } from "@ui-sdk";',
  ];
  for (const source of refused) assert(libraryImports(source).length === 1, `refused: ${source}`);
  assert(libraryImports('import { Button } from "@/components/ui/button";').length === 0, "a kit import is allowed");
  assert(libraryImports('import { x } from "uiw-other";').length === 0, "a similar name is allowed");
  assert(libraryImports('// import x from "lucide-react";').length === 0, "a commented import is not flagged");
  console.log("check-ui-kit: self-test ok");
  process.exit(0);
}

const offenders = [];
for (const file of files(web)) {
  const path = relative(web, file);
  if (path.startsWith(KIT)) continue;
  const source = readFileSync(file, "utf8");
  if (/\.(tsx|jsx)$/.test(path)) {
    for (const { line, tag } of rawElements(source)) {
      offenders.push(`apps/web/${path}:${line}: raw <${tag}> outside components/ui (compose a kit primitive)`);
    }
  }
  if (IMPORT_EXCEPTIONS.has(path)) continue;
  for (const { line, from } of libraryImports(source)) {
    offenders.push(`apps/web/${path}:${line}: import of ${from} outside components/ui (wrap it in a kit primitive)`);
  }
}
if (offenders.length > 0) {
  console.error(offenders.join("\n"));
  process.exit(1);
}
console.log("check-ui-kit: ok");
