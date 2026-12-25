// The web server: the app's files, and the API below api/.
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { Refused, createApi } from "./api.js";

const TYPES = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", wasm: "application/wasm", png: "image/png", svg: "image/svg+xml", json: "application/json", webmanifest: "application/manifest+json", txt: "text/plain; charset=utf-8", wav: "audio/wav", ttf: "font/ttf" };
const LARGEST = 48 * 2 ** 20;
// Programs become scripts of the page (blob:, eval for the debugger), but nothing comes from or goes to other servers.
const POLICY = "default-src 'none'; script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'";
const COMMON = { "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "content-security-policy": POLICY, "cross-origin-opener-policy": "same-origin" };

/** All files of the app, read once; index.html tells it that there is a server. */
function readApp(folder) {
  const files = new Map();
  for (const f of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const full = path.join(f.parentPath, f.name), name = path.relative(folder, full).replaceAll("\\", "/"), type = TYPES[path.extname(name).slice(1)] ?? "application/octet-stream";
    let bytes = fs.readFileSync(full);
    if (name === "index.html") bytes = Buffer.from(bytes.toString().replace("<head>", '<head>\n  <meta name="jaja-server" content="api/">'));
    files.set("/" + name, { bytes, type, tag: `"${createHash("sha256").update(bytes).digest("base64url").slice(0, 22)}"`, packed: null, canPack: /text|json|wasm|svg/.test(type) });
  }
  if (!files.has("/index.html")) throw new Error(`There is no app in ${folder}`);
  files.set("/", files.get("/index.html"));
  return files;
}

async function readBody(request) {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const parts = [];
  let size = 0;
  if (Number(request.headers["content-length"]) > LARGEST) throw new Refused(413, "large");
  for await (const part of request) {
    if ((size += part.length) > LARGEST) throw new Refused(413, "large");
    parts.push(part);
  }
  if (!size) return {};
  try {
    const body = JSON.parse(Buffer.concat(parts).toString());
    if (body && typeof body === "object") return body;
  } catch { }
  throw new Refused(400, "invalid");
}

/** `isBehindProxy`: a web server in front does HTTPS and says who asks. */
export function createServer({ data, app, isBehindProxy = false, setupCode = null, log = console }) {
  const files = readApp(app), api = createApi(data, { setupCode });

  async function answerApi(request, response, url) {
    const send = (status, value, headers = {}) => response.writeHead(status, { ...COMMON, "content-type": TYPES.json, "cache-control": "no-store", ...headers }).end(JSON.stringify(value ?? {}));
    const isSecure = isBehindProxy && request.headers["x-forwarded-proto"] === "https", cookieName = isSecure ? "__Host-jaja" : "jaja";
    try {
      // other websites cannot do anything in the name of whoever is logged in here
      if (request.method !== "GET") {
        const site = request.headers["sec-fetch-site"], origin = request.headers.origin;
        if (site && site !== "same-origin" || !site && origin && new URL(origin).host !== request.headers.host || !/^application\/json\b/.test(request.headers["content-type"] ?? "")) throw new Refused(403, "origin");
      }
      const token = new RegExp(`(?:^|;\\s*)${cookieName}=([\\w-]+)`).exec(request.headers.cookie ?? "")?.[1];
      const from = isBehindProxy && request.headers["x-forwarded-for"]?.split(",").at(-1).trim() || request.socket.remoteAddress;
      const found = await api({ method: request.method, address: url.pathname.slice(5), query: url.searchParams, body: await readBody(request), token, from });
      if (found.file) {
        response.writeHead(200, { ...COMMON, "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${found.name}"`, "cache-control": "no-store" });
        const stream = fs.createReadStream(found.file);
        stream.pipe(response);
        response.on("close", () => {
          stream.destroy();
          fs.rm(found.file, { force: true }, () => { });
        });
        return;
      }
      const { cookie } = found;
      send(200, found.answer, cookie ? { "set-cookie": `${cookieName}=${cookie.token}; Path=/; HttpOnly; SameSite=Strict${isSecure ? "; Secure" : ""}${!cookie.token ? "; Max-Age=0" : cookie.stay ? "; Max-Age=7776000" : ""}` } : {});
    } catch (e) {
      if (!(e instanceof Refused)) log.error(e);
      if (response.headersSent) return response.destroy();
      send(e instanceof Refused ? e.status : 500, { error: e instanceof Refused ? e.message : "server" }, e.status === 413 ? { connection: "close" } : {});
    }
  }

  return http.createServer({ requestTimeout: 120000 }, (request, response) => {
    let url;
    try { url = new URL(request.url, "http://x"); } catch { return response.writeHead(400, COMMON).end(); }
    if (url.pathname.startsWith("/api/")) return void answerApi(request, response, url);
    let file;
    try { file = files.get(decodeURIComponent(url.pathname)); } catch { }
    if (request.method !== "GET" && request.method !== "HEAD") return response.writeHead(405, COMMON).end();
    if (!file) return response.writeHead(404, { ...COMMON, "content-type": TYPES.txt }).end("not found");
    const headers = { ...COMMON, "content-type": file.type, "cache-control": "no-cache", etag: file.tag, vary: "accept-encoding" };
    if (request.headers["if-none-match"]?.includes(file.tag)) return response.writeHead(304, headers).end();
    const canPack = file.canPack && /\bgzip\b/.test(request.headers["accept-encoding"] ?? ""), bytes = canPack ? file.packed ??= gzipSync(file.bytes) : file.bytes;
    response.writeHead(200, { ...headers, "content-length": bytes.length, ...canPack ? { "content-encoding": "gzip" } : {} });
    response.end(request.method === "HEAD" ? undefined : bytes);
  });
}
