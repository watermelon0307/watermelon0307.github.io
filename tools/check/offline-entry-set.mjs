// Public modules that an upgrade must validate before changing the shell.
// Keep the expected file names independent of the generated service worker.
export const entryFiles = Object.freeze([
  'os/classic/characters.mjs',
  'os/classic/daily.mjs',
  'os/classic/personal.mjs',
  'os/classic/city.mjs',
  'os/classic/social.mjs',
  'yw-angel.js',
  'yw-angel-room.js',
  'os/models/anthropic.mjs'
]);
