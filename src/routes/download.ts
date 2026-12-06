import type { APIRoute } from "astro";
import { getDownloadLinks } from "../data.js";

export const prerender = false;

// /download: the latest DMG; /download?version=1.2: that version's DMG.
export const GET: APIRoute = async ({ url }) => {
  const version = url.searchParams.get("version");
  const downloads = await getDownloadLinks();
  const download = version ? downloads.find((entry) => entry.version === version) : downloads[0];

  if (!download) {
    return new Response("Not found", { status: 404 });
  }

  return Response.redirect(new URL(`/${encodeURIComponent(download.filename)}`, url), 302);
};
