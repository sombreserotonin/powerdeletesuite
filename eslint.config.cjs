const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["node_modules/"] },
  js.configs.recommended,
  { rules: { "prefer-const": "error" } },
  {
    files: ["powerdeletesuite.js", "powerdeletesuite.user.js"],
    languageOptions: { sourceType: "script", globals: globals.browser },
  },
  {
    // A bookmarklet starts with the "javascript:" URL scheme, which parses as a label.
    files: ["bookmarklet.js"],
    languageOptions: { sourceType: "script", globals: globals.browser },
    rules: { "no-unused-labels": "off" },
  },
  {
    // Tests run in Node, and the callbacks they pass to page.evaluate run in the browser.
    files: ["test/**/*.js", "eslint.config.cjs"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { ...globals.node, ...globals.browser },
    },
  },
];
