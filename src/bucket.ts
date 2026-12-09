// Reads the release files from the R2 bucket bound as RELEASES in the site's
// cloudflare.config.ts. Works in on-demand routes and, when the binding sets
// `dev: { remote: true }`, in prerendered pages at build time.
import { env } from "cloudflare:workers";

export const BINDING = "RELEASES";

export function getBucket(): R2Bucket {
  const bucket = (env as Record<string, unknown>)[BINDING] as R2Bucket | undefined;

  if (!bucket) {
    throw new Error(`No R2 binding named ${BINDING}. Add it to cloudflare.config.ts.`);
  }

  return bucket;
}

export async function getText(key: string) {
  const object = await getBucket().get(key);

  if (!object) {
    throw new Error(`${key} is missing from the releases bucket`);
  }

  return object.text();
}

// Streams a release file, with conditional and range requests.
export async function serveFile(request: Request, key: string) {
  const bucket = getBucket();
  const object =
    request.method === "HEAD"
      ? await bucket.head(key)
      : await bucket.get(key, { onlyIf: request.headers, range: request.headers });

  if (!object) {
    return new Response("Not found", { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  // The appcast changes with every release; versioned files never change.
  headers.set(
    "Cache-Control",
    key === "appcast.xml" ? "public, max-age=300" : "public, max-age=31536000, immutable",
  );

  if (!("body" in object)) {
    // HEAD, or a conditional GET whose precondition failed.
    headers.set("Content-Length", String(object.size));
    return new Response(null, { status: request.method === "GET" ? 304 : 200, headers });
  }

  const { body } = object as R2ObjectBody;
  const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;

  if (request.headers.has("Range") && range) {
    const offset = range.suffix !== undefined ? object.size - range.suffix : (range.offset ?? 0);
    const length = range.suffix ?? range.length ?? object.size - offset;
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    return new Response(body, { status: 206, headers });
  }

  return new Response(body, { headers });
}
