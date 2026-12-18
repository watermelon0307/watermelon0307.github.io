import { handler } from "./handler.ts";

Deno.serve(handler((key) => Deno.env.get(key) || ""));
