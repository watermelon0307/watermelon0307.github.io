// Public modules that an upgrade must validate before changing the shell.
// Keep the expected file names independent of the generated service worker.
// These documents use inert source templates and require the matching
// runtime, including for installed shells which have not been warmed.
export const templateApps = Object.freeze(
  'Clock Closet Diary FirstChat Forum Home Keyboard Letters Main Messages Moments Mood Notes Photos Settings Studio StudioPro'.split(' ')
);

export const accountScripts = Object.freeze([
  'yowen-id.js','yowen-supabase.js','yw-profile-sync.js',
  'yw-diag.js','yw-notice.js','yw-gift.js'
]);
export const entryFiles = Object.freeze([
  'os/classic/characters.mjs',
  'os/classic/daily.mjs',
  'os/classic/personal.mjs',
  'os/classic/city.mjs',
  'os/classic/social.mjs',
  'os/classic/chat.mjs',
  'os/classic/profile.mjs',
  'os/classic/residence.mjs',
  'os/classic/pet.mjs',
  'os/classic/market.mjs',
  'os/classic/services.mjs',
  'yw-angel.js',
  'yw-angel-room.js',
  'yw-angel-social.mjs',
  'yw-angel-activity.mjs',
  'os/douyin-player.mjs',
  'os/models/anthropic.mjs',
  'os/link-dialogue.mjs',
  'yw-phone-routes.mjs',
  'yw-classic-routes.mjs',
  'yw-role-routes.mjs',
  'yw-editor-routes.mjs',
  'yw-memory-routes.mjs',
  'yw-life-routes.mjs',
  'yw-history-routes.mjs',
  'yw-action-routes.mjs',
  'yw-sticker-routes.mjs',
  'yw-social-routes.mjs',
  'yw-room-routes.mjs',
  'os/classic/renderer.mjs',
  'os/classic/shell.mjs'
]);
