import { glob } from 'tinyglobby';
const files = await glob([
  'packages/*/test/**/*.test.ts',
  'apps/server/test/**/*.test.ts',
  'apps/mobile/src/**/*.test.ts',
  'apps/mobile/src/**/*.test.tsx',
], {
  cwd: process.cwd(),
  dot: true,
  ignore: ['.checkpoints/**', '**/node_modules/**', '**/dist/**'],
});
console.log('with ignore, checkpoints matched:', files.filter(f=>f.includes('.checkpoints')).length);
const files2 = await glob([
  'packages/*/test/**/*.test.ts',
  'apps/server/test/**/*.test.ts',
  'apps/mobile/src/**/*.test.ts',
  'apps/mobile/src/**/*.test.tsx',
], {
  cwd: process.cwd(),
  dot: true,
  ignore: ['**/node_modules/**', '**/dist/**'],
});
console.log('without .checkpoints ignore, checkpoints matched:', files2.filter(f=>f.includes('.checkpoints')).length);
console.log('total without cp ignore:', files2.length);
