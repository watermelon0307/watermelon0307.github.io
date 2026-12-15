// A completed click is not evidence that an async handler has shown its
// prompt yet. Pair one action with one response, even on a slow runner.
export async function respondDialog(page, trigger, reply = true) {
  const [text] = await Promise.all([
    page.waitForEvent('dialog').then(async dialog => {
      const message = dialog.message();
      if (reply === false) await dialog.dismiss();
      else await dialog.accept(typeof reply === 'string' ? reply : undefined);
      return message;
    }),
    trigger()
  ]);
  return text;
}
