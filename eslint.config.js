import js from "@eslint/js";
import react from "@eslint-react/eslint-plugin";
import * as espree from "espree";
import globals from "globals";
import tailwind from "eslint-plugin-better-tailwindcss";
import boundaries from "eslint-plugin-boundaries";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import vibelang from "vibelang/eslint";
import { vibestackConfig } from "vibestack/eslint";

const plainJsParser = {
  meta: { name: "espree", version: espree.version },
  parseForESLint(text, options) {
    const ast = espree.parse(text, { ...options, loc: true, range: true, comment: true, tokens: true });
    return { ast };
  },
};

export default vibestackConfig({
  root: import.meta.dirname,
  design: "packages/design-system",
  plugins: { js, tseslint, vibelang, react, reactHooks, boundaries, tailwind },
  untyped: ["*.{js,ts}", "**/*.{js,mjs,cjs,jsx}", "**/.storybook/**", "packages/design-system/**"],
  extra: [
    {
      files: ["**/*.{js,mjs,cjs,jsx}"],
      languageOptions: {
        parser: plainJsParser,
        parserOptions: { projectService: false, project: false, program: null },
        globals: globals.node,
      },
      rules: { "@typescript-eslint/consistent-type-imports": "off" },
    },
  ],
  ignores: [
    "app/**",
    "components/**",
    "lib/**",
    "tests/**",
    "convex/**",
    ".source/**",
    "ops/**",
    "sdk/**",
    "packages/vibestack/**",
    "**/skills/impeccable/**",
  ],
  commented: {
    "apps/app/src/App.tsx": 5, "apps/app/src/greeter.vibe": 5, "apps/app/src/greeting.ts": 1, "apps/app/src/link.contract.ts": 2, "apps/app/src/link.ts": 3,
    "apps/app/src/machines.vibe": 3, "apps/app/src/serve.vibe": 3, "apps/app/src/web/App.tsx": 4, "apps/app/src/web/nav.vibe": 4,
    "apps/app/src/web/remote.ts": 4, "apps/app/src/web/areas/shell/index.tsx": 1, "apps/app/test/drivers/app__nav.ts": 4,
    "apps/app/test/app.browser.test.tsx": 5, "apps/app/test/app.test.vibe": 4, "apps/app/test/bombadil.ts": 4, "apps/app/test/drivers/app.ts": 5,
    "packages/ui/.storybook/preview.ts": 1, "packages/ui/src/components/Button.meta.tsx": 4, "packages/ui/src/components/Button.tsx": 1,
    "packages/ui/src/components/Card.meta.tsx": 1, "packages/ui/src/components/Dialog.meta.tsx": 2, "packages/ui/src/components/Progress.tsx": 1,
    "packages/ui/src/lib/cn.ts": 2, "packages/ui/vite.config.ts": 1, "packages/ui/vitest.config.ts": 1,
  },
  scheduled: { "apps/app/src/web/App.tsx": 3, "apps/app/src/web/remote.ts": 2 },
});
