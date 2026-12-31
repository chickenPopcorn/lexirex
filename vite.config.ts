import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { brand } from './build/brand';
import { connection } from './build/connection';
import { local } from './build/local';
import { painters } from './build/painters';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'TALESAURUS_');
  const port = Number(env.TALESAURUS_PORT || (mode === 'google' ? 52510 : 52508));
  return {
    base: './',
    publicDir: false,
    define:
      mode === 'preview' || mode === 'test'
        ? { __SUPABASE_URL__: '""', __SUPABASE_KEY__: '""' }
        : connection(env, mode === 'google'),
    plugins: [painters(), brand(), local(mode, env)],
    build: { target: 'es2022', assetsInlineLimit: 0 },
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true,
      fs: { deny: ['.private', '.env*', '.git'] },
    },
    preview: { host: '127.0.0.1' },
    test: {
      testTimeout: 30000,
      include: ['tests/**/*.test.{ts,tsx,js}'],
      coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'] },
    },
  };
});
