export class ToolError extends Error {}

export function message(err: unknown): string {
  if (err instanceof ToolError) return err.message;
  if (err instanceof Error && /Abort|Timeout/.test(err.name)) return "讀取逾時，請稍後再試";
  return "無法讀取公開資料，請稍後再試";
}

export const clean = (s: unknown, max = 160) =>
  String(s ?? "").replace(/<[^>]{1,256}>/g, "")
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export async function readBody(stream: ReadableStream<Uint8Array> | null, max: number) {
  if (!stream) throw new ToolError("沒有內容");
  const reader = stream.getReader(), dec = new TextDecoder();
  let text = "", size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return text + dec.decode();
      size += chunk.value.byteLength;
      if (size > max) throw new ToolError("內容太大，請改用較短的頁面");
      text += dec.decode(chunk.value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function get(
  fx: typeof fetch,
  url: string,
  signal: AbortSignal,
  headers: Record<string, string> = {},
) {
  const r = await fx(url, { redirect: "error", credentials: "omit", headers, signal });
  if (!r.ok) {
    await r.body?.cancel();
    throw new ToolError("資料來源暫時無法使用（HTTP " + r.status + "）");
  }
  return readBody(r.body, 1_572_864);
}

type Field = {
  type: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  items?: Field;
  maxItems?: number;
  minItems?: number;
  minLength?: number;
  description?: string;
};
export type Args = Record<string, any>;
export function tool(
  name: string,
  title: string,
  description: string,
  properties: Record<string, Field>,
  required: string[] = [],
) {
  return {
    name,
    title,
    description,
    annotations: { title, readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    inputSchema: { type: "object", properties, required, additionalProperties: false },
  };
}
export type Tool = ReturnType<typeof tool>;
export const str = (maxLength: number, description?: string): Field => ({
  type: "string",
  maxLength,
  minLength: 1,
  description,
});
export const choices = (...values: string[]): Field => ({ type: "string", enum: values });
export const int = (minimum: number, maximum: number): Field => ({ type: "integer", minimum, maximum });

function valid(f: Field, x: any): boolean {
  if (f.type === "string") {
    return typeof x === "string" && !!x.trim() && x.length <= (f.maxLength ?? 255) &&
      (!f.enum || f.enum.includes(x));
  }
  if (f.type === "integer") return Number.isSafeInteger(x) && x >= f.minimum! && x <= f.maximum!;
  if (f.type === "boolean") return typeof x === "boolean";
  return f.type === "array" && Array.isArray(x) && x.length >= f.minItems! && x.length <= f.maxItems! &&
    x.every((v) => valid(f.items!, v));
}
export function accepts(t: Tool, args: any) {
  const { properties, required } = t.inputSchema;
  return args && typeof args === "object" && !Array.isArray(args) &&
    required.every((k) => Object.hasOwn(args, k)) &&
    Object.keys(args).every((k) => Object.hasOwn(properties, k) && valid(properties[k], args[k]));
}
