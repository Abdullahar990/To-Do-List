import { base } from './tests/playwright.base.mjs';

export default base({ port: 3490, command: 'node tests/serve.mjs 3490', workers: 2 });
