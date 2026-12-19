import js from '@eslint/js'
import globals from 'globals'
export default [
  { ignores: ['review/**', 'dist/**'] },
  js.configs.recommended,
  { languageOptions: { globals: globals.node } },
  { files: ['assets/site.js', 'test/browser.js'], languageOptions: { globals: globals.browser } },
]
