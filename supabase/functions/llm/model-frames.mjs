// OpenAI-compatible SSE. Also inlined in the classic client (checked by stream-reader.test).
// A complete JSON line is delivered immediately for proxies without event separators.
// Incomplete objects wait for the blank line, never crossing an event boundary.
// receive(object, raw, controller) gets null plus "[DONE]" or "" at the end or on error.
function ywModelFrames(receive, strict = false) {
  const limit = strict ? 1024 * 1024 : 8 * 1024 * 1024;
  const eol = /\r\n?|\n/g;
  let line = "", pending = "", afterCR = false, ended = false;
  const stop = (controller, marker = "") => {
    ended = true;
    line = pending = "";
    receive(null, marker, controller);
    return true;
  };
  const deliver = (raw, first, controller) => {
    let obj;
    try { obj = JSON.parse(raw); }
    catch {
      if (first && raw.startsWith("{")) pending = raw;
      else stop(controller);
      return;
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return stop(controller);
    if (receive(obj, raw, controller) === false) ended = true;
  };
  const flush = controller => {
    if (!pending) return;
    const raw = pending;
    pending = "";
    deliver(raw, false, controller);
  };
  const take = (value, controller) => {
    const field = value.trim();
    if (!field) return flush(controller);
    if (field.startsWith(":") || /^(?:id|event|retry)(?::|$)/.test(field)) return;
    if (field === "data") return;
    if (!field.startsWith("data:")) {
      if (strict) stop(controller);
      return;
    }
    read.sse = true;
    const raw = field.slice(5).trim();
    if (raw === "[DONE]") {
      flush(controller);
      if (!ended) stop(controller, raw);
    } else if (pending) {
      if (pending.length + 1 + raw.length > limit) return stop(controller);
      pending += "\n" + raw;
    } else if (raw && (strict || !/^(?:ping|keep-alive)$/i.test(raw))) deliver(raw, true, controller);
  };
  function read(chunk, controller, eof = false) {
    if (ended || (!chunk && !eof)) return ended;
    // Scan each decoded chunk once. A CR and its LF may arrive in separate reads,
    // even with empty UTF-8 decoder output between them.
    let from = afterCR && chunk[0] === "\n" ? 1 : 0;
    afterCR = chunk.endsWith("\r");
    eol.lastIndex = from;
    let match;
    while ((match = eol.exec(chunk))) {
      if (line.length + match.index - from > limit) return stop(controller);
      const value = line + chunk.slice(from, match.index);
      line = "";
      from = eol.lastIndex;
      take(value, controller);
      if (ended) return true;
    }
    if (line.length + chunk.length - from > limit) return stop(controller);
    line += chunk.slice(from);
    if (eof) {
      if (line) take(line, controller);
      if (!ended) flush(controller);
      line = "";
    }
    return ended;
  }
  read.sse = false;
  return read;
}
export { ywModelFrames };
