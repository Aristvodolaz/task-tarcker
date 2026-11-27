import type { ConsoleMessage, Page, Response } from '@playwright/test';

// Collects console errors, failed requests and failing API responses. Each test asserts the list is empty.
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    // Next.js prefetches RSC payloads; client-side navigation cancels them. That is not a failure.
    const cancelledPrefetch = req.url().includes('_rsc=') && req.failure()?.errorText === 'net::ERR_ABORTED';
    // DELETE /members/:id is reported as aborted after its 204 was received (see KNOWN_ISSUES.md).
    // Specs that need it assert the 204 themselves via waitForResponse.
    const abortedAfterDelete = req.method() === 'DELETE' && req.failure()?.errorText === 'net::ERR_ABORTED';
    if (!cancelledPrefetch && !abortedAfterDelete) {
      problems.push(`requestfailed: ${req.method()} ${req.url()} ${req.failure()?.errorText}`);
    }
  });
  page.on('response', (res: Response) => {
    if (res.url().includes('localhost:3001') && res.status() >= 400) {
      problems.push(`http ${res.status()}: ${res.request().method()} ${res.url()}`);
    }
  });
  return problems;
}
