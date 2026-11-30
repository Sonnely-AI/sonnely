export default {
  extends: ["stylelint-config-standard"],
  ignoreFiles: [
    "**/node_modules/**",
    "**/gen/**",
    "**/dist/**",
    "**/.cache/**",
    "**/.spec-cache/**",
    "**/generated/**",
    "**/storybook-static/**",
  ],
  languageOptions: {
    syntax: { atRules: { source: { prelude: "<string>" } } },
  },
  rules: {
    "import-notation": "string",
    "at-rule-empty-line-before": [
      "always",
      {
        except: ["blockless-after-same-name-blockless", "first-nested"],
        ignore: ["after-comment"],
      },
    ],
  },
};
