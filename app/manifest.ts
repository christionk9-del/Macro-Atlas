import type { MetadataRoute } from "next";

/** Lets people add the site to their Home Screen, which iPhones ask for before they show its notifications. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Macro Atlas", short_name: "Macro Atlas", description: "The world economy on a 3D globe.", start_url: "/", display: "standalone",
    background_color: "#050d13", theme_color: "#050d13",
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
  };
}
