/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets a test build live next to the one you're running (NEXT_DIST_DIR=.next-test).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Lets phones and tablets on your home Wi-Fi use the dev server (hot reload etc.).
  allowedDevOrigins: ['192.168.0.161', '192.168.*.*', '10.*.*.*', '*.local'],
};

export default nextConfig;
