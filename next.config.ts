import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/", destination: "/newsite/index.html" },
      { source: "/gallery", destination: "/newsite/gallery/index.html" },
      { source: "/gallery/", destination: "/newsite/gallery/index.html" },
      { source: "/nearby", destination: "/newsite/nearby/index.html" },
      { source: "/nearby/", destination: "/newsite/nearby/index.html" },
      { source: "/styles.css", destination: "/newsite/styles.css" },
      { source: "/booking.css", destination: "/newsite/booking.css" },
      { source: "/app.js", destination: "/newsite/app.js" },
      { source: "/booking-core.mjs", destination: "/newsite/booking-core.mjs" },
      { source: "/reviews-ui.mjs", destination: "/newsite/reviews-ui.mjs" },
      { source: "/reviews.json", destination: "/newsite/reviews.json" },
      { source: "/analytics.js", destination: "/newsite/analytics.js" },
      { source: "/analytics-core.mjs", destination: "/newsite/analytics-core.mjs" },
      { source: "/assets/:path*", destination: "/newsite/assets/:path*" },
      { source: "/gallery/:path*", destination: "/newsite/gallery/:path*" },
      { source: "/nearby/:path*", destination: "/newsite/nearby/:path*" },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "i.imgur.com" },
      { protocol: "https", hostname: "imgur.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "d2w53g1q050m78.cloudfront.net" },
    ],
  },
};

export default nextConfig;
