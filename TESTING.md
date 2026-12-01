# Browser tests

Install dependencies and the Playwright browser once:

```sh
npm ci
npx playwright install chromium
```

Run the tests with `npm run test:e2e`, or use `npm run test:e2e:ui` for the interactive runner. The suite starts Vite servers on ports 4199 and 4200, so those ports must be available.

Run `npm run check` to check the Svelte and TypeScript code. This check also runs before deployment.

Run `npm run test:policies` to test coach and runner database permissions against a disposable PostgreSQL container. Docker must be running; the `postgres:17` image is downloaded if needed. The CI deployment gate also runs these policy checks and typechecks the coach Edge Function using Deno.

Tests run against isolated browser storage or mocked Supabase responses, even when local Supabase settings exist. They do not verify live authentication, cloud persistence, or database access policies. GitHub Actions runs the desktop and mobile Chromium tests on pushes and pull requests. Pages deployment also requires the tests to pass.