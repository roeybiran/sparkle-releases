// Parses a Sparkle appcast. Shared by the pages (at build time) and the
// Worker (at request time, for /download).
import { XMLParser } from "fast-xml-parser";

export type AppcastItem = {
  date?: string;
  description?: string;
  link?: string;
  minimumSystemVersion?: string;
  version: string;
};

export type AppDownload = {
  filename: string;
  minimumSystemVersion?: string;
  version: string;
};

type ParsedAppcastItem = {
  description?: { __cdata?: string };
  enclosure?: { url?: string };
  pubDate?: string;
  "sparkle:minimumSystemVersion"?: string;
  "sparkle:shortVersionString"?: string;
};

type ParsedAppcast = {
  rss: {
    channel: {
      item: ParsedAppcastItem[];
    };
  };
};

export function parseAppcast(xml: string): AppcastItem[] {
  const appcast = new XMLParser({
    attributeNamePrefix: "",
    isArray: (_name, jpath) => jpath === "rss.channel.item",
    cdataPropName: "__cdata",
    ignoreAttributes: false,
    parseAttributeValue: false,
    parseTagValue: false,
    trimValues: true,
  }).parse(xml) as ParsedAppcast;

  return appcast.rss.channel.item.flatMap((item) => {
    const version = item["sparkle:shortVersionString"]?.trim();

    if (!version) {
      return [];
    }

    const description = item.description?.__cdata?.trim();

    return [{
      ...(item.pubDate ? { date: item.pubDate.trim() } : {}),
      ...(description ? { description } : {}),
      ...(item.enclosure?.url ? { link: item.enclosure.url } : {}),
      ...(item["sparkle:minimumSystemVersion"]
        ? { minimumSystemVersion: item["sparkle:minimumSystemVersion"].trim() }
        : {}),
      version,
    }];
  });
}

// The DMG of every appcast item, newest first.
export function getDownloads(items: AppcastItem[]): AppDownload[] {
  return items.flatMap((item) => {
    if (!item.link) {
      return [];
    }

    const filename = decodeURIComponent(new URL(item.link).pathname)
      .split("/")
      .pop();

    return filename
      ? [{
          filename,
          ...(item.minimumSystemVersion
            ? { minimumSystemVersion: item.minimumSystemVersion }
            : {}),
          version: item.version,
        }]
      : [];
  });
}
