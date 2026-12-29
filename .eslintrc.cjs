module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'react-hooks', 'react-refresh'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended', 'plugin:react-hooks/recommended'],
  rules: {
    'react-refresh/only-export-components': 'off',
    // TypeScript checks this itself, and knows about browser types.
    'no-undef': 'off',
    '@typescript-eslint/no-explicit-any': 'warn',
  },
}
