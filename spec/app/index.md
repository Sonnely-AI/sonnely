# App

The Sonnely application: the public site, the documentation, the console a
workspace is run from, and the inference API, all served from `apps/app`.

Machine state persistence is a shell boundary, not a second domain model.
Generated `stored(key)` machines own application state; the configured store
owns durability and writer exclusion for the whole data directory. Without
`DATABASE_URL`, exactly one file-backed app process may actively write a data
directory: a booting process waits for the current owner's process-held lock,
recovers it when a crashed owner's process exits, and fails boot rather than
splitting writes when ownership is not handed over. Committed file state is
written by same-directory atomic rename. With `DATABASE_URL`, the PostgreSQL
schema is the persistence boundary and its advisory writer lock has the same
single-active-writer meaning. PostgreSQL takes the same directory lock before
importing committed files. It places a marker under that lock before
the import to prevent a production file-backed boot during or after cutover.
If the import fails, PostgreSQL can retry against the original files. The
production file fallback requires an explicit operator rollback.

- [Navigation](./nav.md): where the visitor is and where they can go.
- [Session](./session.md): a Solana wallet's claim on a workspace.
- [Site](./site/): the public pages and what is on them.
- [Models](./models.md): the model catalog and its pricing.
- [Docs](./docs/): the guides and reference the product ships with.
- [Console](./console/): the workspace surface: playground, keys, usage,
  billing, teams and admin.
- [Keys](./keys.md): API keys, their limits and their lifetime.
- [Usage](./usage.md): metering, request logs and analytics.
- [Billing](./billing/): the credit ledger, Solana funding and confidential
  payments.
- [Teams](./teams.md): workspaces shared with a team.
- [Support](./support.md): support tickets and referrals.
- [Admin](./admin/): the operator surface.
- [Gateway](./gateway/): the OpenAI-compatible inference API and its receipts.
