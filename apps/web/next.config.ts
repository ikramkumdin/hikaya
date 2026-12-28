import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ['@tj/core'],
  // monorepo: dependencies are installed at the repo root
  turbopack: { root: path.join(__dirname, '..', '..') },
  // Google sign-in runs through this site's own /__/auth (Firebase's handler), so it works on iPhones and the home-screen app
  rewrites: async () => {
    const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'mizan-af10a';
    return [
      { source: '/__/auth/:path*', destination: `https://${project}.firebaseapp.com/__/auth/:path*` },
      { source: '/__/firebase/:path*', destination: `https://${project}.firebaseapp.com/__/firebase/:path*` },
    ];
  },
};

export default nextConfig;
