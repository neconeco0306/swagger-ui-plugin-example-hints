const { devices } = require('@playwright/test');

module.exports = {
  testDir: 'test',
  forbidOnly: true,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'node test/server.js', url: 'http://localhost:4173/page?v=5' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'iphone', use: { ...devices['iPhone SE'] } },
  ],
};
