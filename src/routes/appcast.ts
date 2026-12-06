import type { APIRoute } from "astro";
import { serveFile } from "../bucket.js";

export const prerender = false;

export const GET: APIRoute = ({ request }) => serveFile(request, "appcast.xml");
