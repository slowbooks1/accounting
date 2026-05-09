/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'co.slowbooks.desktop',
  productName: 'SlowBooks',
  directories: {
    output: 'out',
  },
  files: [
    'dist/**/*',
    '../../packages/api/dist/**/*',
    '../../packages/db/dist/**/*',
    '../../packages/shared/dist/**/*',
    '../../apps/web/dist/**/*',
    'node_modules/**/*',
  ],
  mac: {
    category: 'public.app-category.finance',
    target: ['dmg', 'zip'],
  },
  win: {
    target: ['nsis'],
  },
  linux: {
    target: ['AppImage'],
  },
}
