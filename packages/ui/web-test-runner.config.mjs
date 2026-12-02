import {playwrightLauncher} from '@web/test-runner-playwright';

// Real browsers for DOM modules (D043). WebKit is unavailable locally.
export default {
  files: ['test/dom/**/*.test.js'],
  nodeResolve: {exportConditions: ['development']},
  browsers: [playwrightLauncher({product: 'chromium'}), playwrightLauncher({product: 'firefox'})],
  testFramework: {config: {timeout: '5000'}},
};
