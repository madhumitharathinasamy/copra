import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CocoShell Pro · Copra Operations",
    short_name: "CocoShell Pro",
    description:
      "Copra & Ice Cream Shell processing, Odaiyal daily tracking, settlement tally, and encrypted vault workspace.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#F5F7F6",
    theme_color: "#0B4D36",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Incoming Lots",
        short_name: "Lots",
        url: "/dashboard/incoming-lots",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Odaiyal",
        short_name: "Odaiyal",
        url: "/dashboard/odaiyal",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Copra Making",
        short_name: "Copra",
        url: "/dashboard/copra-making",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Ice Cream Shells",
        short_name: "Shells",
        url: "/dashboard/ice-cream-shells",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "History",
        short_name: "History",
        url: "/dashboard/history",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
