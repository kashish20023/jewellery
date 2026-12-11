import type { NextConfig } from "next";

// Allow next/image to optimise photos served from the configured object storage.
const storagePublicHost = (() => {
  try {
    return process.env.STORAGE_PUBLIC_URL ? new URL(process.env.STORAGE_PUBLIC_URL).hostname : null;
  } catch {
    return null;
  }
})();

// Cloudinary serves every delivery URL from the shared res.cloudinary.com host,
// so the allowance is scoped to this account's cloud name rather than the host.
const cloudinaryCloud = process.env.CLOUDINARY_CLOUD_NAME?.trim() || null;

// `next dev` serves React Refresh, whose runtime evaluates a string of
// JavaScript, and talks to the compiler over a websocket. Both are refused by
// the production CSP, and a refused script-src kills the whole client bundle:
// the storefront still renders its server HTML but nothing hydrates, so menus,
// search and the bag stop responding. The two allowances below are therefore
// scoped to development and never reach a deployed build.
const isDev = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Only the exact hosts the storefront actually serves images from; broad
    // wildcards would let anyone launder arbitrary content through the optimizer.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      ...(cloudinaryCloud
        ? [{ protocol: "https" as const, hostname: "res.cloudinary.com", pathname: `/${cloudinaryCloud}/**` }]
        : []),
      ...(storagePublicHost ? [{ protocol: "https" as const, hostname: storagePublicHost }] : []),
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://checkout.razorpay.com`,
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com data:",
              "img-src 'self' data: blob: https://images.unsplash.com" +
                (cloudinaryCloud ? " https://res.cloudinary.com" : "") +
                (storagePublicHost ? ` https://${storagePublicHost}` : ""),
              "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com" +
                (isDev ? " ws://localhost:* ws://127.0.0.1:*" : ""),
              "frame-src https://api.razorpay.com https://checkout.razorpay.com",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
