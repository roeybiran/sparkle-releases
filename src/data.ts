// Release data for pages: the appcast and release-notes.json in R2, as plain
// objects. Rendering (markup, Markdown, dates) is left to the site.
import { type AppcastItem, type AppDownload, getDownloads, parseAppcast } from "./appcast.js";
import { getText } from "./bucket.js";

export type { AppcastItem, AppDownload };

export type ReleaseNote = {
  version: string;
  /** ISO date, as written in CHANGELOG.md. */
  date: string;
  /** Markdown. */
  body: string;
  /** /download?version=…, when the appcast still offers that version's DMG. */
  downloadURL?: string;
};

/** Every appcast item, newest first. */
export async function getAppcastItems(): Promise<AppcastItem[]> {
  return parseAppcast(await getText("appcast.xml"));
}

/** The DMG of every appcast item, newest first. */
export async function getDownloadLinks(): Promise<AppDownload[]> {
  return getDownloads(await getAppcastItems());
}

/** The newest release with a DMG. */
export async function getLatestRelease(): Promise<AppDownload> {
  const [latest] = await getDownloadLinks();

  if (!latest) {
    throw new Error("No DMG downloads found in appcast.xml");
  }

  return latest;
}

/** Every release in release-notes.json, newest first. */
export async function getReleaseNotes(): Promise<ReleaseNote[]> {
  const entries = JSON.parse(await getText("release-notes.json")) as unknown;

  if (!Array.isArray(entries)) {
    throw new Error("Invalid release-notes.json");
  }

  const downloadable = new Set((await getAppcastItems()).flatMap((item) => (item.link ? [item.version] : [])));

  return entries.flatMap((entry: { body?: unknown; date?: unknown; version?: unknown }) => {
    if (
      typeof entry.body !== "string" ||
      typeof entry.date !== "string" ||
      typeof entry.version !== "string" ||
      Number.isNaN(new Date(entry.date).valueOf())
    ) {
      return [];
    }

    return [{
      version: entry.version,
      date: entry.date,
      body: entry.body,
      ...(downloadable.has(entry.version)
        ? { downloadURL: `/download?version=${encodeURIComponent(entry.version)}` }
        : {}),
    }];
  });
}
