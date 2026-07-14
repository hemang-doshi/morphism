import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  transpilePackages: ['@morphism/domain'],
  async redirects() {
    return [
      { source: '/privacy', destination: '/settings/privacy', permanent: true },
      { source: '/settings/team', destination: '/settings/workspace', permanent: true },
    ];
  },
};

export default nextConfig;
