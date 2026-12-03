import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { build } from "esbuild";

/**
 * `import code from "./x.worker.ts?thread"` gives the worker's code, bundled, as a plain string, to start
 * from a Blob. Vite's own inline workers fall back to a data: URL, which a shared page may not carry.
 */
function thread(): Plugin {
  return {
    name: "thread",
    async load(id) {
      if (!id.endsWith("?thread")) return null;
      const entry = id.slice(0, -"?thread".length);
      const out = await build({ entryPoints: [entry], bundle: true, write: false, format: "iife", target: "es2020", minify: true, legalComments: "none" });
      for (const file of out.metafile ? Object.keys(out.metafile.inputs) : []) this.addWatchFile(file);
      return `export default ${JSON.stringify(out.outputFiles[0].text)};`;
    },
  };
}

// Single-file output, as Pecking Order does it, so the game can be hosted as one self-contained HTML page.
export default defineConfig({
  plugins: [thread(), react(), viteSingleFile()],
  build: { outDir: "dist", target: "es2020" },
});
