import eslintConfigPrettier from 'eslint-config-prettier';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import tseslint from 'typescript-eslint';

const eslintConfig = tseslint.config(
  nextCoreWebVitals,
  nextTypescript,
  {
    languageOptions: {
      ecmaVersion: 2017,
      sourceType: 'script',
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  eslintConfigPrettier,
);

export default eslintConfig;
