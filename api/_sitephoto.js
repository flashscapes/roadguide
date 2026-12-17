// Fallback photos for places Google returns without one: the main image
// from the business's own website. Website URLs are HMAC-signed by our own
// endpoints, so /api/photo can't be used to fetch arbitrary URLs.
import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";

const sign = (s) =>
  crypto.createHmac("sha256", "sitephoto:" + process.env.GOOGLE_PLACES_API_KEY)
    .update(s).digest("base64url").slice(0, 22);

export function siteRef(websiteUri) {
  if (!websiteUri || !/^https?:\/\//i.test(websiteUri)) return null;
  return "site:" + Buffer.from(websiteUri).toString("base64url") + "." + sign(websiteUri);
}

export function parseSiteRef(ref) {
  const [b64, sig] = String(ref).slice(5).split(".");
  if (!b64 || !sig) return null;
  const url = Buffer.from(b64, "base64url").toString();
  const a = Buffer.from(sig), b = Buffer.from(sign(url));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? url : null;
}

function isPrivate(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
  }
  return !/^[23]/.test(ip);
}

async function safeFetch(url, signal, accept) {
  for (let hop = 0; hop < 5; hop++) {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || u.username || u.port) throw new Error("blocked url");
    const addrs = await dns.lookup(u.hostname.replace(/^\[|\]$/g, ""), { all: true });
    if (!addrs.length || addrs.some((x) => isPrivate(x.address))) throw new Error("blocked host");
    const r = await fetch(u, {
      redirect: "manual", signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RoadTip/1.0; +https://flashscapes.github.io/roadguide)",
        "Accept": accept
      }
    });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { url = new URL(loc, u).href; continue; }
    if (!r.ok) throw new Error("status " + r.status);
    return { r, finalUrl: u.href };
  }
  throw new Error("too many redirects");
}

async function readLimited(r, max, truncate) {
  const chunks = []; let n = 0;
  for await (const c of r.body) {
    chunks.push(c); n += c.length;
    if (n > max) { if (truncate) break; throw new Error("too large"); }
  }
  return Buffer.concat(chunks);
}

const attr = (tag, name) => {
  const m = tag.match(new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return m ? (m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, "&").replace(/&#0?38;/g, "&").trim() : null;
};

export function findImages(html, baseUrl) {
  const meta = [], photos = [], logos = [];
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const key = (attr(tag, "property") || attr(tag, "name") || attr(tag, "itemprop") || "").toLowerCase();
    if (/^(og:image(:secure_url|:url)?|twitter:image(:src)?|image)$/.test(key)) meta.push(attr(tag, "content"));
  }
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const src = attr(tag, "data-src") || attr(tag, "src");
    if (src && /\.(jpe?g|webp)(\?|$)/i.test(src)) photos.push(src);
  }
  const out = [], isLogo = /logo|icon|favicon/i;
  const all = [...meta.filter((s) => s && !isLogo.test(s)), ...photos.filter((s) => !isLogo.test(s)).slice(0, 4),
               ...meta.filter((s) => s && isLogo.test(s))];
  for (const s of all) {
    if (!s || s.startsWith("data:") || /\.svg(\?|$)/i.test(s)) continue;
    try { const abs = new URL(s, baseUrl).href; if (!out.includes(abs)) out.push(abs); } catch {}
  }
  return out.slice(0, 6);
}

export async function fetchSitePhoto(siteUrl) {
  const signal = AbortSignal.timeout(8000);
  const page = await safeFetch(siteUrl, signal, "text/html");
  const html = (await readLimited(page.r, 1500000, true)).toString();
  for (const img of findImages(html, page.finalUrl)) {
    try {
      const { r } = await safeFetch(img, signal, "image/webp,image/jpeg,image/png,image/*");
      const type = (r.headers.get("content-type") || "").split(";")[0];
      if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) continue;
      const body = await readLimited(r, 4000000, false);
      if (body.length < 5000) continue;
      return { type, body };
    } catch { if (signal.aborted) break; }
  }
  return null;
}
