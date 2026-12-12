/* eslint-env node */
require('@rushstack/eslint-patch/modern-module-resolution')

const vueRules = require('eslint-plugin-vue').rules
vueRules['no-restricted-syntax-review'] = vueRules['no-restricted-syntax']

const syntaxReview = [
  {
    selector: "VElement[rawName='button']",
    message: 'Review this native control against DESIGN.md#controls-and-values.',
  },
  {
    selector: "VElement[rawName='input']:not(:has(VStartTag:has(VAttribute[key.name='type'][value.value='hidden'])))",
    message: 'Review this native control against DESIGN.md#controls-and-values.',
  },
  {
    selector: "VElement[rawName='select'], VElement[rawName='textarea']",
    message: 'Review this native control against DESIGN.md#controls-and-values.',
  },
  {
    selector: "VElement[rawName='table']",
    message: 'Review this native control against DESIGN.md#controls-and-values. Use Loom ListView, Table, TreeTable, or TableInput.',
  },
  {
    selector: "VElement[rawName='form']",
    message: 'Review this native control against DESIGN.md#controls-and-values. Use Loom FormView or Form with defineForm.',
  },
  {
    selector: "VAttribute[directive=true][key.name.name='slot'][key.argument.name=/^(create-action|row-actions|row-actions-view|row-actions-edit|row-actions-delete|actions)$/]",
    message: 'Review this standard-control replacement against DESIGN.md#controls-and-values.',
  },
]

module.exports = {
  root: true,
  ignorePatterns: ['dist/**', 'build/**', 'coverage/**', 'public/generated/**'],
  extends: ['plugin:vue/vue3-essential', 'eslint:recommended', '@vue/eslint-config-typescript', 'plugin:oxlint/all'],
  parserOptions: {
    ecmaVersion: 'latest',
  },
  rules: {
    'no-extra-semi': 'off',
    'vue/no-undef-components': 'error',
    'vue/component-name-in-template-casing': ['error', 'PascalCase', { registeredComponentsOnly: false }],
    'vue/no-restricted-syntax': ['warn', ...syntaxReview],
  },
  overrides: [
    {
      files: ['*.config.js', '*.config.cjs', '**/*.config.js', '**/*.config.cjs', 'postcss.config.js', 'tailwind.config.js'],
      env: { node: true },
    },
    {
      files: ['src/routes/**/*.vue', 'src/assets/corporate/common/*.vue', 'src/components/navigations/sidebar/**/*.vue'],
      rules: { 'vue/multi-word-component-names': 'off' },
    },
    {
      files: ['src/routes/**/*.vue'],
      rules: {
        'vue/no-restricted-syntax-review': ['warn', ...syntaxReview],
        'vue/no-restricted-syntax': [
          'error',
          {
            selector: String.raw`VAttribute[directive=false][key.name='class'][value.value=/(^|\s)((bg|text)-(white|black)|(bg|text|border)-(gray|slate|zinc|neutral|stone)-\d+)(\s|$)/]:not([value.value=/(^|\s)([^:\s\[\]]+:|\[\S+\]:)*dark:\S/])`,
            message: 'Use theme color classes or add a dark variant.',
          },
        ],
      },
    },
    {
      files: ['src/**/*.spec.ts'],
      rules: {
        'vue/multi-word-component-names': 'off',
        'vue/no-reserved-component-names': 'off',
      },
    },
    {
      files: ['src/routes/(public)/auth/login/index.route.vue'],
      rules: { 'no-empty': 'off' },
    },
    {
      files: ['**/*.{js,jsx,cjs,mjs,ts,tsx,cts,mts}'],
      rules: { '@typescript-eslint/no-unused-vars': 'off' },
    },
  ],
}
