import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The current Next.js defaults for new projects, which become the only mode in the next major version.
  // With them a page the player leaves is hidden instead of removed, so a running game keeps its state.
  cacheComponents: true,
  partialPrefetching: true,
  // The browser only talks to this site, so /api is forwarded to the backend when BACKEND_URL is set.
  async rewrites() {
    const backend = process.env.BACKEND_URL;
    if (backend === undefined || backend === '') {
      return [];
    }
    return [{ source: '/api/:path*', destination: `${backend.replace(/\/+$/, '')}/api/:path*` }];
  },
};

export default nextConfig;
