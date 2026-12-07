import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const front = dirname(fileURLToPath(import.meta.url));
const entry = resolve(front, "react/main.jsx");
const previewDay = process.env.MI_ENTRENO_PREVIEW_DAY;
const output = process.env.MI_ENTRENO_BUILD_PATH || resolve(front, "app.js");

const result = await build({
  entryPoints: ["mi-entreno-entry"],
  bundle: true,
  minify: true,
  target: "es2022",
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [{
    name: "project-files",
    setup(builder) {
      // Resolve through Node to avoid enumerating folders outside this project.
      builder.onResolve({ filter: /.*/ }, ({ path, importer, kind }) => {
        if (kind === "entry-point") return { path: entry, namespace: "project" };
        return { path: createRequire(importer).resolve(path), namespace: "project" };
      });
      builder.onLoad({ filter: /.*/, namespace: "project" }, async ({ path }) => {
        if (extname(path) === ".woff2") return { contents: await readFile(path), loader: "binary" };
        let contents = await readFile(path, "utf8");
        if (path === entry && previewDay) {
          contents = contents.replace("const today = () => dateKey(new Date());", "const today = () => " + JSON.stringify(previewDay) + ";");
        }
        return { contents, loader: extname(path) === ".jsx" ? "jsx" : "js" };
      });
    }
  }]
});
await writeFile(output, result.outputFiles[0].contents);

const [base, design, routine, stats, body] = await Promise.all(
  ["style-base.css", "design-system.css", "routine-editorial.css", "stats-editorial.css", "body-progress.css"]
    .map(file => readFile(resolve(front, file), "utf8"))
);
// Fonts are bundled into app.js for the local server's same-origin policy.
const tokens = design.replace(/@font-face\s*\{[^}]+\}/g, "");
await writeFile(resolve(front, "style.css"), [base, tokens, routine, stats, body].join("\n"));
