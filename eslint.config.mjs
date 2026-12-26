import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const KIT = { group: ["@/components/kit/*"], message: "The kit has one door: @/components/kit" };
/** Everything in another folder of components/, whichever way it is written. */
const from = (folder, message) => ({ group: [`@/components/${folder}`, `../**/${folder}`], message });
const CASE = from("case", "What both modes need belongs in components/shared");
const ROOM = from("room", "What both modes need belongs in components/shared");
const SHARED = from("shared", "The kit knows nothing of the game");
/** `lib`: how the way there is written. The three exceptions know how a game runs and how a text is cut, and nothing of a case. */
const server = lib => ({
  regex: `^(node:|${lib}/(agents|case-engine|cases|game-engine|realtime|room|scenarios|store)/(?!(flow|phase-manager|testimony)(\\.ts)?$))`,
  allowTypeImports: true,
  message: "This belongs to the server. Screens go through lib/client",
});
const SERVER = server("@/lib");
const DATA = { regex: "/data/(?!assets/(audio|brand)\\.json$)", message: "It may hold the solution of a case, and must not reach a browser" };

const BROWSER = ["fetch", "EventSource", "WebSocket", "localStorage", "sessionStorage", "history", "AudioContext"];
const throughClient = { message: "Screens go through lib/client" };
const noBrowser = {
  "no-restricted-globals": ["error", ...BROWSER.map(name => ({ name, ...throughClient }))],
  "no-restricted-properties": [
    "error",
    ...["window", "globalThis"].flatMap(object => BROWSER.map(property => ({ object, property, ...throughClient }))),
    { object: "navigator", property: "vibrate", ...throughClient },
    { property: "scrollIntoView", message: "It pushes the whole stage around. Use bringIntoView from the kit" },
  ],
};

/** One block for a folder: where two of them set the same rule for a file, only the later one counts. */
const imports = (files, patterns) => ({ files: [files], rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns }] } });

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  imports("app/**", [KIT]),
  imports("components/case/**", [KIT, SERVER, DATA, ROOM]),
  imports("components/room/**", [KIT, SERVER, DATA, CASE]),
  imports("components/shared/**", [KIT, SERVER, DATA, CASE, ROOM]),
  imports("components/kit/**", [SERVER, DATA, CASE, ROOM, SHARED]),
  imports("lib/client/**", [server("\\.\\.(/\\.\\.)*"), DATA]),
  { files: ["components/**"], rules: noBrowser },
  {
    files: ["lib/case-engine/**"],
    rules: {
      "no-restricted-globals": ["error", "process", ...BROWSER],
      "no-restricted-syntax": [
        "error",
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: "The engine is told what time it is" },
        { selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']", message: "The engine leaves nothing to chance" },
      ],
      "@typescript-eslint/no-restricted-imports": ["error", { patterns: [{ group: ["node:*", "**/agents/*", "**/cases/*", "**/client/*", "**/realtime/*", "**/room/*", "**/store/*"], allowTypeImports: true, message: "The engine is pure" }] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-*/**",
    ".agy-runs/**",
    ".asset-runs/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
