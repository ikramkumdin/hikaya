import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ['@tj/core'],
  // monorepo: dependencies are installed at the repo root
  turbopack: { root: path.join(__dirname, '..', '..') },
};

export default nextConfig;
