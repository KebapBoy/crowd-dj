import { paraglideVitePlugin } from "@inlang/paraglide-js"
import { defineConfig } from "vitest/config"
import adapter from "@sveltejs/adapter-node"
import { sveltekit } from "@sveltejs/kit/vite"
import tailwindcss from "@tailwindcss/vite"
import type { Plugin } from "vite"
import pkg from "./package.json" with { type: "json" }

/**
 * The dev server loads all server code anew when a file is created in `src/`. Vite does not
 * remember server imports that failed to resolve, and SvelteKit keeps hooks that failed to load: an
 * import written before the file it names (as agents edit) left every page at 500 until another
 * change.
 */
function reloadServerOnNewFile(): Plugin {
    let timer: ReturnType<typeof setTimeout> | undefined
    return {
        name: "crowd-dj:reload-server-on-new-file",
        apply: "serve",
        hotUpdate({ type, file }) {
            if (type !== "create" || this.environment.name !== "ssr") return
            const { config, hot, moduleGraph } = this.environment
            // Not for files the app does not import, such as a journal of the dev database
            if (!file.startsWith(`${config.root}/src/`)) return
            // Once for many files created at once (Paraglide's output, a moved folder)
            clearTimeout(timer)
            timer = setTimeout(() => {
                // The code of the importer is cached with the import it could not resolve
                moduleGraph.invalidateAll()
                hot.send({ type: "full-reload" })
            }, 100)
        },
    }
}

export default defineConfig({
    // Shown in the header
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [
        tailwindcss(),
        sveltekit({
            compilerOptions: {
                // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
                runes: ({ filename }) =>
                    filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
            },
            adapter: adapter(),
        }),

        paraglideVitePlugin({
            project: "./project.inlang",
            outdir: "./src/lib/paraglide",
            // The same output for the dev server, builds and tests: by default the dev server
            // writes one module per locale and a build one per message, so a build next to the
            // running dev server rewrote all of them and the dev server reloaded once per file
            outputStructure: "message-modules",
            emitTsDeclarations: true,
            // No locale in the URL: a chosen language (cookie), else the browser's, else English
            strategy: ["cookie", "preferredLanguage", "baseLocale"],
        }),
        reloadServerOnNewFile(),
    ],
    test: {
        expect: { requireAssertions: true },
        projects: [
            {
                extends: "./vite.config.ts",
                test: {
                    name: "server",
                    environment: "node",
                    include: ["src/**/*.{test,spec}.{js,ts}"],
                    exclude: ["src/**/*.svelte.{test,spec}.{js,ts}"],
                },
            },
        ],
    },
})
