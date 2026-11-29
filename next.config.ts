import type { NextConfig } from 'next';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const isStaticExport = process.env.STATIC_EXPORT === '1';

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  ...(isStaticExport ? { output: 'export' as const, images: { unoptimized: true }, trailingSlash: true } : {}),
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
};

export default config;
