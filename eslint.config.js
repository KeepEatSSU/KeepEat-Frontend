// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // 글꼴·행간·자간은 components/Text.tsx 한 곳에서 정한다.
    files: ['app/**/*.tsx', 'components/**/*.tsx', 'context/**/*.tsx'],
    ignores: ['components/Text.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text', 'TextInput'],
              message: "'@/components/Text' 의 Text·TextInput 을 쓴다.",
            },
          ],
        },
      ],
    },
  },
]);
