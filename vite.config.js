import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const verbBuilderJson = path.resolve(
  rootDir,
  process.env.MIRIWOONG_VERBS_JSON || "../../Miriwoong_Verb_Builder/public/data/verbs.json"
);
const localVerbJson = path.resolve(rootDir, "public/data/verbs.json");

function resolveVerbJsonPath() {
  if (fs.existsSync(localVerbJson)) {
    return localVerbJson;
  }
  if (fs.existsSync(verbBuilderJson)) {
    return verbBuilderJson;
  }
  return null;
}

function serveVerbDatabase() {
  const sendVerbs = (req, res, next) => {
    const url = req.url?.split("?")[0] || "";
    if (url !== "/data/verbs.json" && url !== "/verbs.json") {
      next();
      return;
    }
    const filePath = resolveVerbJsonPath();
    if (!filePath) {
      res.statusCode = 404;
      res.end("verbs.json was not found.");
      return;
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    fs.createReadStream(filePath).pipe(res);
  };

  return {
    name: "serve-verb-database",
    configureServer(server) {
      server.middlewares.use(sendVerbs);
    },
    configurePreviewServer(server) {
      server.middlewares.use(sendVerbs);
    },
    closeBundle() {
      const filePath = resolveVerbJsonPath();
      if (!filePath) {
        return;
      }
      const outDir = path.resolve(rootDir, "dist/data");
      fs.mkdirSync(outDir, { recursive: true });
      fs.copyFileSync(filePath, path.join(outDir, "verbs.json"));
    },
  };
}

export default defineConfig({
  base: "./",
  publicDir: "public",
  plugins: [serveVerbDatabase()],
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
