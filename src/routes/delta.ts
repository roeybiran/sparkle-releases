import type { APIRoute } from "astro";
import { serveFile } from "../bucket.js";

export const prerender = false;

export const GET: APIRoute = ({ params, request }) => serveFile(request, `${params.file}.delta`);
