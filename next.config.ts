import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  turbopack: {
    // @anchor-lang/core's browser build references Node's fs in a code path the browser never runs
    resolveAlias: { fs: { browser: './app/empty.ts' } },
  },
};

export default nextConfig;
