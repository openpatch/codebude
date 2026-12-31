// The web server: the app's files, and the API below api/.
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { PAGES } from "../shared/routes.js";
import { Refused, createApi } from "./api.js";
import { assetFile } from "./assets.js";

const TYPES = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", wasm: "application/wasm", png: "image/png", svg: "image/svg+xml", json: "application/json", webmanifest: "application/manifest+json", txt: "text/plain; charset=utf-8", wav: "audio/wav", ttf: "font/ttf", otf: "font/otf", zip: "application/zip" };
const LARGEST = 48 * 2 ** 20;
// Programs become scripts of the page (blob:, eval for the debugger), but nothing comes from or goes to other servers.
const POLICY = "default-src 'none'; script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; manifest-src 'self'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'";
const COMMON = { "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "content-security-policy": POLICY, "cross-origin-opener-policy": "same-origin" };

/** Nothing in a picture may do anything if somebody opens it as a page. */
const ASSET_POLICY = "sandbox; default-src 'none'; style-src 'unsafe-inline'";
/** Pages that students write run in a frame of their own (web-frame.html): `sandbox` takes away its origin, so that their scripts reach neither the app nor its cookie, and nothing comes from other servers. */
const FRAME_POLICY = "sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-downloads; default-src data: blob: 'unsafe-inline' 'unsafe-eval'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";

/** All files of the app, read once; index.html tells it that there is a server, and finds its files from every address. */
function readApp(folder) {
  const files = new Map(), list = path.join(folder, "chunks.json");
  // written by scripts/web.mjs: the files with a hash in their names, and what every page loads after app.js
  const { hashed = [], preload = [] } = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, "utf8")) : {}, forever = new Set(hashed);
  // all at once, instead of each when the one before it has been read; and who is logged in, which school.js asks first
  const links = ['<link rel="preload" as="fetch" crossorigin href="/api/me">', ...preload.filter(f => fs.existsSync(path.join(folder, f))).map(f => f.endsWith(".css") ? `<link rel="preload" as="style" crossorigin href="/${f}">` : `<link rel="modulepreload" crossorigin href="/${f}">`)];
  for (const f of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const full = path.join(f.parentPath, f.name), name = path.relative(folder, full).replaceAll("\\", "/"), type = TYPES[path.extname(name).slice(1)] ?? "application/octet-stream";
    let bytes = fs.readFileSync(full);
    if (name === "index.html" || name === "projects/index.html") bytes = Buffer.from(bytes.toString().replace(/(href|src)="(?:\.\.?\/)?(?=\w)/g, '$1="/').replace("<head>", '<head>\n  <meta name="codebude-server" content="/api/">').replace("</head>", `${links.map(l => `  ${l}\n`).join("")}</head>`));
    files.set("/" + name, { bytes, type, tag: `"${createHash("sha256").update(bytes).digest("base64url").slice(0, 22)}"`, packed: null, canPack: /text|json|wasm|svg/.test(type), isForever: forever.has(name) });
  }
  if (!files.has("/index.html")) throw new Error(`There is no app in ${folder}`);
  files.set("/", files.get("/index.html"));
  return files;
}

async function readBody(request, limit) {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const parts = [];
  let size = 0;
  if (Number(request.headers["content-length"]) > limit) throw new Refused(413, "large");
  for await (const part of request) {
    if ((size += part.length) > limit) throw new Refused(413, "large");
    parts.push(part);
  }
  if (!size) return {};
  try {
    const body = JSON.parse(Buffer.concat(parts).toString());
    if (body && typeof body === "object") return body;
  } catch { }
  throw new Refused(400, "invalid");
}

/** `isBehindProxy`: a web server in front does HTTPS and says who asks; `assets`: the folder with the asset library, if there is one; it is for everybody, also for IDEs on other websites; `isAssetsOnly`: without the small collection of the app.; `isLocalFine`: teachers may also copy asset libraries from addresses in the network of the server; `github`: another place for its repositories, for tests. */
export function createServer({ data, app, assets = null, isAssetsOnly = false, isBehindProxy = false, setupCode = null, isLocalFine = false, github = undefined, log = console }) {
  const files = readApp(app), api = createApi(data, { setupCode, isLocalFine, github, appFile: address => {
    try { return files.get("/" + decodeURIComponent(address))?.bytes; } catch { }
  }, serverAssets: () => {
    const found = libraryFile("library.json") ?? (isAssetsOnly ? null : files.get("/asset-library/library.json"));
    try { return found && JSON.parse(found.bytes); } catch { return null; }
  } });
  /** A file of the folder with the asset library, or null. It comes before the small one of the app. */
  function libraryFile(name) {
    if (!assets || !fs.existsSync(assets)) return null;
    const small = isAssetsOnly ? null : files.get("/asset-library/library.json");
    return assetFile(assets, name, small && JSON.parse(small.bytes));
  }

  /** git asks for a name and a password: any name, and a key that was made in the library. */
  async function answerGit(request, response, url) {
    const headers = { "x-content-type-options": "nosniff", "cache-control": "no-store" }, refuse = (status, text, more = {}) => response.writeHead(status, { ...headers, ...more, "content-type": TYPES.txt }).end(text + "\n");
    try {
      const [, which, rest] = /^\/git\/(library|assets)(?:\.git)?\/(info\/refs|git-[a-z-]+)$/.exec(url.pathname) ?? [];
      if (!rest || !data.libraries.isAvailable) return refuse(404, "not found");
      const given = Buffer.from(/^Basic (.+)$/i.exec(request.headers.authorization ?? "")?.[1] ?? "", "base64").toString(), user = api.userOfKey(given.slice(given.indexOf(":") + 1));
      if (!user) return refuse(401, "The password for git is a key from your library in Codebude", { "www-authenticate": 'Basic realm="Codebude", charset="UTF-8"' });
      if (which === "library") await data.libraries.serve(request, response, user.id, rest, url.searchParams, headers);
      else await data.assets.serve(request, response, user.id, rest, url.searchParams, headers, { space: api.spaceLeft(user), language: /^de\b/i.test(request.headers["accept-language"] ?? "") ? "de" : "en" });
    } catch (e) {
      log.error(e);
      if (response.headersSent) response.destroy();
      else refuse(500, "This did not work");
    }
  }

  async function answerApi(request, response, url) {
    const send = (status, value, headers = {}) => response.writeHead(status, { ...COMMON, "content-type": TYPES.json, "cache-control": "no-store", ...headers }).end(JSON.stringify(value ?? {}));
    const isSecure = isBehindProxy && request.headers["x-forwarded-proto"] === "https", cookieName = isSecure ? "__Host-codebude" : "codebude";
    try {
      // other websites cannot do anything in the name of whoever is logged in here
      if (request.method !== "GET") {
        const site = request.headers["sec-fetch-site"], origin = request.headers.origin;
        if (site && site !== "same-origin" || !site && origin && new URL(origin).host !== request.headers.host || !/^application\/json\b/.test(request.headers["content-type"] ?? "")) throw new Refused(403, "origin");
      }
      const token = new RegExp(`(?:^|;\\s*)${cookieName}=([\\w-]+)`).exec(request.headers.cookie ?? "")?.[1];
      const from = isBehindProxy && request.headers["x-forwarded-for"]?.split(",").at(-1).trim() || request.socket.remoteAddress;
      const found = await api({ method: request.method, address: url.pathname.slice(5), query: url.searchParams, body: await readBody(request, url.pathname.endsWith("/network") ? 512 * 1024 : LARGEST), token, from });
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
      if (found.bytes) {
        const headers = { ...COMMON, "content-security-policy": ASSET_POLICY, "content-type": found.type, "cache-control": found.isForever ? "private, max-age=31536000, immutable" : "private, no-cache", etag: `"${found.tag}"` };
        return void (request.headers["if-none-match"]?.includes(found.tag) ? response.writeHead(304, headers).end() : response.writeHead(200, { ...headers, "content-length": found.bytes.length }).end(found.bytes));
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
    if (url.pathname.startsWith("/git/")) return void answerGit(request, response, url);
    let file;
    try { file = files.get(PAGES.test(url.pathname) ? "/" : decodeURIComponent(url.pathname)); } catch { }
    if (request.method !== "GET" && request.method !== "HEAD") return response.writeHead(405, COMMON).end();
    if (url.pathname.startsWith("/asset-library/") && (isAssetsOnly || assets && fs.existsSync(assets))) {
      // the server's own collection comes before the one of the app
      let found = null;
      try { found = libraryFile(decodeURIComponent(url.pathname.slice("/asset-library/".length))); } catch (e) { if (!(e instanceof URIError)) log.error(e); }
      file = !found ? isAssetsOnly ? null : file : { ...found, tag: `"${createHash("sha256").update(found.bytes).digest("base64url").slice(0, 22)}"`, isFromLibrary: true };
    }
    if (!file) return response.writeHead(404, { ...COMMON, "content-type": TYPES.txt }).end("not found");
    const isFrame = file === files.get("/web-frame.html"), headers = { ...COMMON, ...isFrame ? { "content-security-policy": FRAME_POLICY } : file.isFromLibrary ? { "content-security-policy": ASSET_POLICY, "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin" } : {}, "content-type": file.type, "cache-control": isFrame ? "max-age=604800" : file.isForever ? "public, max-age=31536000, immutable" : "no-cache", etag: file.tag, vary: "accept-encoding" };
    if (request.headers["if-none-match"]?.includes(file.tag)) return response.writeHead(304, headers).end();
    const canPack = file.canPack && /\bgzip\b/.test(request.headers["accept-encoding"] ?? ""), bytes = canPack ? file.packed ??= gzipSync(file.bytes) : file.bytes;
    response.writeHead(200, { ...headers, "content-length": bytes.length, ...canPack ? { "content-encoding": "gzip" } : {} });
    response.end(request.method === "HEAD" ? undefined : bytes);
  }).on("close", api.stopNetworks);
}
