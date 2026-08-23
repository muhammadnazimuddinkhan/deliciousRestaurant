module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  plugins: ["@typescript-eslint"],
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  env: { node: true, es2022: true },
  ignorePatterns: ["node_modules/", "dist/", "dist-electron/", "coverage/", "test-results/"],
  overrides: [
    {
      files: ["server/rpc/index.ts"],
      rules: { "@typescript-eslint/no-explicit-any": "off" },
    },
  ],
  rules: {
    "no-console": ["error", { allow: ["warn", "error"] }],
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
  },
};
