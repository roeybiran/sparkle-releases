// Astro integration: serves a Sparkle app's release files from the R2 bucket
// bound as RELEASES, at the site's own URLs.
import type { AstroIntegration } from "astro";

const routes = {
  "/appcast.xml": "appcast",
  "/[file].dmg": "dmg",
  "/[file].delta": "delta",
  "/download": "download",
};

export default function sparkleReleases(): AstroIntegration {
  return {
    name: "@roeybiran/sparkle-releases",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        for (const [pattern, file] of Object.entries(routes)) {
          injectRoute({
            pattern,
            entrypoint: new URL(`./routes/${file}.js`, import.meta.url),
            prerender: false,
          });
        }
      },
    },
  };
}
