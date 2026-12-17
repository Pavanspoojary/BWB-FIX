import type { NextConfig } from 'next';
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  webpack(config, { isServer, webpack, nextRuntime }) {
    // Embed the export entry only in server code. No public static worker URL.
    if (isServer && nextRuntime === 'nodejs') {
      const worker = buildSync({
        entryPoints: ['src/engine/export.worker.ts'],
        bundle: true,
        write: false,
        platform: 'browser',
        minify: true,
        banner: { js: '/*!\n' + readFileSync('src/engine/argano/LICENSE', 'utf8') + '\n*/' },
      });
      config.plugins.push(new webpack.DefinePlugin({
        __BWB_EXPORT_WORKER__: JSON.stringify(worker.outputFiles[0].text),
      }));
    }
    return config;
  },
};

export default nextConfig;
