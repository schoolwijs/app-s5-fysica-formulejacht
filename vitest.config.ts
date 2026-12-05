import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['mockup/**/*.test.ts', 'src/**/*.test.ts'] } });
