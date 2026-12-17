import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The current Next.js defaults for new projects, which become the only mode in the next major version.
  // With them a page the player leaves is hidden instead of removed, so a running game keeps its state.
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
