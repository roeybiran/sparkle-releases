#!/usr/bin/env node
// sparkle-releases upload <releases-dir> [--bucket <name>] [--dry-run]
//
// Publishes a release made with distribute-macos-app: uploads the new DMG,
// deltas and release notes from the release folder to the R2 bucket, then
// release-notes.json and appcast.xml (last, so the appcast never points at a
// file that isn't there yet).
//
// A file is new when the local appcast references it and the live one does
// not. The bucket defaults to the one bound as RELEASES in ./wrangler.jsonc.
// Uses the project's wrangler and its login.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const CONTENT_TYPES: Record<string, string> = {
  ".dmg": "application/x-apple-diskimage",
  ".delta": "application/octet-stream",
  ".html": "text/html; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function usage(message?: string): never {
  if (message) console.error(message);
  console.error("Usage: sparkle-releases upload <releases-dir> [--bucket <name>] [--dry-run]");
  process.exit(1);
}

function wrangler(...args: string[]) {
  return execFileSync("npx", ["wrangler", ...args], {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function bucketFromWranglerConfig() {
  const config = fs.readFileSync("wrangler.jsonc", "utf-8");
  for (const block of config.match(/\{[^{}]*"binding":\s*"RELEASES"[^{}]*\}/g) ?? []) {
    const name = block.match(/"bucket_name":\s*"([^"]+)"/)?.[1];
    if (name) return name;
  }
  usage("No R2 binding named RELEASES in ./wrangler.jsonc; pass --bucket.");
}

// File names of every enclosure (DMGs and deltas) in an appcast.
function referencedFiles(appcast: string) {
  return new Set(
    [...appcast.matchAll(/<enclosure\b[^>]*\burl="([^"]+)"/g)].map(([, url]) =>
      decodeURIComponent(new URL(url!).pathname.split("/").pop()!),
    ),
  );
}

function upload(args: string[]) {
  const dryRun = args.includes("--dry-run");
  const bucketFlag = args.indexOf("--bucket");
  const bucket = bucketFlag >= 0 ? args[bucketFlag + 1] ?? usage("--bucket needs a name") : bucketFromWranglerConfig();
  const releasesDir = args.find((arg, i) => !arg.startsWith("--") && args[i - 1] !== "--bucket") ?? usage();

  const put = (filename: string) => {
    const contentType = CONTENT_TYPES[path.extname(filename)] ?? "application/octet-stream";
    console.log(`${dryRun ? "would upload" : "uploading"} ${filename}`);
    if (!dryRun) {
      wrangler("r2", "object", "put", `${bucket}/${filename}`, "--file", path.join(releasesDir, filename), "--content-type", contentType, "--remote");
    }
  };

  const localAppcast = fs.readFileSync(path.join(releasesDir, "appcast.xml"), "utf-8");
  const liveAppcast = wrangler("r2", "object", "get", `${bucket}/appcast.xml`, "--remote", "--pipe");
  const live = referencedFiles(liveAppcast);
  const newFiles = [...referencedFiles(localAppcast)].filter((file) => !live.has(file));

  for (const file of newFiles) {
    if (!fs.existsSync(path.join(releasesDir, file))) {
      throw new Error(`appcast.xml references ${file}, which is not in ${releasesDir}`);
    }
  }

  // Each new DMG's release notes, written next to it as "<name>.html".
  const notes = newFiles
    .filter((file) => file.endsWith(".dmg"))
    .map((file) => file.replace(/\.dmg$/, ".html"))
    .filter((file) => fs.existsSync(path.join(releasesDir, file)));

  if (!newFiles.length && localAppcast === liveAppcast) {
    console.log("Nothing new to upload.");
    return;
  }

  for (const file of [...newFiles, ...notes, "release-notes.json", "appcast.xml"]) {
    put(file);
  }
}

const [command, ...args] = process.argv.slice(2);

if (command === "upload") {
  upload(args);
} else {
  usage(command ? `Unknown command: ${command}` : undefined);
}
