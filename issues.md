# Remaining Work

The demo app is now focused on the core bill-splitting flow. These items are not blockers for deploying, but they are good next improvements before calling it production-ready.

## Verification

- Run `pnpm test:db`, `pnpm test:e2e:live`, and `pnpm verify:full` against a reachable migrated Postgres database before calling the hosted release production-ready.

## Accessibility

- Do a final manual screen-reader pass on hosted pages before using this beyond a portfolio demo.
