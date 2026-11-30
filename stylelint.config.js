import stylelint from "stylelint";
import designTokens from "./packages/design-system/tokens.json" with { type: "json" };

const literalRuleName = "sonnely/no-literal-colors";
const semanticRuleName = "sonnely/no-semantic-token-override";
const aliasRuleName = "sonnely/no-legacy-design-alias";
const radiusRuleName = "sonnely/no-literal-corner-radius";

const hexColor = /#[0-9a-f]{3,8}\b/gi;
const colorFunction = /\b(?:color|rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\s*\(/gi;
const namedColors = `
aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan
darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid
darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet
deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro
ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki
lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow
lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue
mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise
mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange
orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell
sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato
turquoise violet wheat white whitesmoke yellow yellowgreen
`.trim().split(/\s+/);
const namedColor = new RegExp(`(?<![\\w-])(?:${namedColors.join("|")})(?![\\w-])`, "gi");

const cssUrl = /url\((?:[^()\\]|\\.)*\)/gi;
const cssString = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;

function literalColorMatches(value) {
  const colors = value.replace(cssUrl, " ").replace(cssString, " ");
  return [hexColor, colorFunction, namedColor].flatMap((pattern) => [...colors.matchAll(pattern)].map((match) => match[0]));
}

const literalRule = stylelint.createPlugin(literalRuleName, (enabled) => (root, result) => {
  if (enabled !== true) return;
  root.walkDecls((decl) => {
    for (const word of literalColorMatches(decl.value)) {
      stylelint.utils.report({
        message: "Literal color; use a semantic design token",
        node: decl,
        result,
        ruleName: literalRuleName,
        word,
      });
    }
  });
});

const semanticNames = [...Object.keys(designTokens.color.light), "ok-foreground", "warn-foreground", "info-foreground"];
const semanticProperties = new Set([
  ...semanticNames.map((name) => `--${name}`),
  ...Object.keys(designTokens.rounded).map((name) => `--radius-${name}`),
  "--radius", "--radius-sm", "--radius-md", "--radius-lg", "--radius-xl",
]);
const semanticRule = stylelint.createPlugin(semanticRuleName, (enabled) => (root, result) => {
  if (enabled !== true) return;
  root.walkDecls((decl) => {
    if (!semanticProperties.has(decl.prop)) return;
    stylelint.utils.report({
      message: `Do not redefine semantic token ${decl.prop}; change packages/design-system/tokens.json instead`,
      node: decl,
      result,
      ruleName: semanticRuleName,
    });
  });
});

const legacyAliases = ["surface", "ink", "line", "action", "action-hover", "action-ink", "accent-ink", "active-fill", "glass", "glass-solid", "raised", "rim", "shadow", "haze", "ease-out", "font", "mono", "serif", "control-edge", "focus-ring"];
const legacyAlias = new RegExp(`(?<![\\w-])--(?:${legacyAliases.join("|")})(?![\\w-])`);
const aliasRule = stylelint.createPlugin(aliasRuleName, (enabled) => (root, result) => {
  if (enabled !== true) return;
  root.walkDecls((decl) => {
    if (!legacyAlias.test(decl.prop) && !legacyAlias.test(decl.value)) return;
    stylelint.utils.report({
      message: "Do not use the retired pre-vibestack design aliases; use the semantic token or documented effect token directly",
      node: decl,
      result,
      ruleName: aliasRuleName,
    });
  });
});

const cornerProperty = /^border(?:-[a-z]+)*-radius$/;
const cornerLength = /(?:^|[\s/])(?:\d*\.\d+|\d+)(?:rem|px)(?=$|[\s/])/;
const radiusRule = stylelint.createPlugin(radiusRuleName, (enabled) => (root, result) => {
  if (enabled !== true) return;
  root.walkDecls((decl) => {
    const value = decl.value.replace(/(?:var|calc)\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "");
    if (!cornerProperty.test(decl.prop) || !cornerLength.test(value)) return;
    stylelint.utils.report({
      message: "Literal corner radius; use a design-system radius token",
      node: decl,
      result,
      ruleName: radiusRuleName,
    });
  });
});

export default {
  extends: ["stylelint-config-standard"],
  plugins: [literalRule, semanticRule, aliasRule, radiusRule],
  ignoreFiles: [
    "**/node_modules/**",
    "**/gen/**",
    "**/dist/**",
    "**/.cache/**",
    "**/.spec-cache/**",
    "**/generated/**",
    "**/storybook-static/**",
  ],
  overrides: [
    {
      files: ["apps/app/src/web/**/*.css", "packages/ui/styles.css"],
      rules: {
        "at-rule-allowed-list": ["import", "source"],
        "selector-disallowed-list": ["/.+/"],
      },
    },
  ],
  languageOptions: {
    syntax: { atRules: { source: { prelude: "<string>" } } },
  },
  rules: {
    "import-notation": "string",
    [literalRuleName]: true,
    [semanticRuleName]: true,
    [aliasRuleName]: true,
    [radiusRuleName]: true,
    "at-rule-empty-line-before": [
      "always",
      {
        except: ["blockless-after-same-name-blockless", "first-nested"],
        ignore: ["after-comment"],
      },
    ],
  },
};
