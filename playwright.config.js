import { defineConfig } from '@playwright/test';
import fs from 'node:fs';

const CHROME_CANDIDATES = [
  '/opt/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
];
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 960, height: 540 },
    headless: true,
    launchOptions: {
      executablePath,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
