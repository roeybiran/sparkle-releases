# @roeybiran/sparkle-releases

Serve a [Sparkle](https://sparkle-project.org) app's appcast, DMGs and delta updates from a Cloudflare R2 bucket on an [Astro](https://astro.build) site running on Cloudflare Workers, and upload new releases to that bucket.

Pages stay static: release data is read from the bucket at build time. Only the release files themselves are served on demand.

## Setup

```sh
npm i @roeybiran/sparkle-releases
```

Bind the bucket as `RELEASES` in `cloudflare.config.ts`. `dev: { remote: true }` lets builds and `astro dev` read the real bucket:

```ts
env: {
  RELEASES: bindings.r2({ name: "my-app-releases", dev: { remote: true } }),
},
```

Add the integration (with `@astrojs/cloudflare` 15 or later as the adapter):

```js
// astro.config.mjs
import sparkleReleases from "@roeybiran/sparkle-releases";

export default defineConfig({
  integrations: [sparkleReleases()],
  adapter: cloudflare(),
});
```

This adds these on-demand routes, served from the bucket with ETag, conditional and range request support:

| Route | Serves |
| --- | --- |
| `/appcast.xml` | `appcast.xml` |
| `/<file>.dmg` | `<file>.dmg` |
| `/<file>.delta` | `<file>.delta` |
| `/download` | Redirects to the newest DMG, or to a version's DMG with `?version=1.2` |

## Release data in pages

```astro
---
import { getLatestRelease, getReleaseNotes } from "@roeybiran/sparkle-releases/data";

const latest = await getLatestRelease(); // { version, filename, minimumSystemVersion? }
const notes = await getReleaseNotes(); // [{ version, date, body, downloadURL? }], newest first
---
```

Reads happen at build time in prerendered pages, so rebuild the site after each release.

## Uploading a release

```sh
npx sparkle-releases upload <releases-dir> [--bucket <name>] [--dry-run]
```

`<releases-dir>` holds what `generate_appcast` produced: `appcast.xml`, the DMGs and deltas, a `<name>.html` release-notes file next to each DMG, and `release-notes.json`. The command uploads the files the local appcast references and the live one does not, then `release-notes.json`, then `appcast.xml` last, so the appcast never points at a missing file. The bucket defaults to the one bound as `RELEASES` in `./cloudflare.config.ts` (or `./wrangler.jsonc`). It uses the Cloudflare CLI (`npx cf`), so run `npx cf auth login` first. `cf r2 objects put` accepts files up to 300 MB.

## Bucket layout

All files sit at the bucket root:

```
appcast.xml
release-notes.json
MyApp 1.2.dmg
MyApp 1.2.html
MyApp12-11.delta
```

## License

MIT

## Releasing (maintainers)

```sh
npm version patch   # or minor / major: bumps package.json, commits and tags
git push --follow-tags
```

The tag triggers `.github/workflows/publish.yml`, which publishes to npm through trusted publishing, with provenance.
