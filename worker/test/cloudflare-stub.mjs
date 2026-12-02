// Node kent de module "cloudflare:workers" niet. Voor de tests vervangen we hem
// door een kale DurableObject-klasse (ctx en env), net als in Cloudflare zelf.
import { register } from "node:module";

const STUB = "export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }";
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === "cloudflare:workers") return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(${JSON.stringify(STUB)}) };
  return next(specifier, context);
}`));
