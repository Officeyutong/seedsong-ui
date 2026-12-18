import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { defineConfig } from "vite";
import { lightClientLogs } from "./scripts/light-client-logs.ts";

const require = createRequire(import.meta.url);
const headers = {
    "Cross-Origin-Embedder-Policy": "credentialless",
};
export default defineConfig({
    server: { host: "0.0.0.0", headers },
    preview: { headers },
    optimizeDeps: { exclude: ["@nervosnetwork/ckb-light-client-js"] },
    resolve: {
        alias: [
            { find: /^(?:node:)?stream$/, replacement: require.resolve("stream-browserify") },
            { find: /^buffer(?:\/index\.js)?\/?$/, replacement: require.resolve("buffer/") },
            {
                find: /^process(?:\/browser(?:\.js)?)?$/,
                replacement: require.resolve("process/browser"),
            },
            { find: /^events\/?$/, replacement: require.resolve("events/") },
        ],
    },
    oxc: {
        jsx: { runtime: "automatic", importSource: "react" },
    },
    worker: { format: "es" },
    plugins: [
        {
            name: "connection-isolation",
            configureServer(server) {
                server.middlewares.use((req, res, next) => {
                    res.setHeader(
                        "Cross-Origin-Opener-Policy",
                        /^\/p2p(?:\/|$)/.test(req.url ?? "")
                            ? "same-origin"
                            : "same-origin-allow-popups",
                    );
                    next();
                });
            },
            configurePreviewServer(server) {
                server.middlewares.use((req, res, next) => {
                    res.setHeader(
                        "Cross-Origin-Opener-Policy",
                        /^\/p2p(?:\/|$)/.test(req.url ?? "")
                            ? "same-origin"
                            : "same-origin-allow-popups",
                    );
                    next();
                });
            },
            async closeBundle() {
                await mkdir(resolve("dist/p2p"), { recursive: true });
                await copyFile(resolve("dist/index.html"), resolve("dist/p2p/index.html"));
            },
        },
        lightClientLogs(),
        react({ jsxRuntime: "automatic", jsxImportSource: "react" }),
        babel({ presets: [reactCompilerPreset()] }),
    ],
});
