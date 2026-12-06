# Sonnely

[Open Sonnely](https://sonnely.com) · [Browse models](https://sonnely.com/models) · [Read the API docs](https://sonnely.com/docs/api)

Sonnely offers one consumer workspace for private AI chat, image generation,
and video creation alongside an open-source inference gateway. Open `/chat`
and choose a tool in the message composer. The developer workspace at
`/console/chat` keeps the API playground, key
management, limits, and request logs. Sign in with a Solana wallet. Finalized
USDC and SOL payments fund the same prepaid USD balance for both surfaces.

Built with [Vibestack](https://github.com/lalalune/vibestack) — thank you to
its authors. Every application rule lives as a story in `spec/` with a Quint
state machine beside it; the verified TypeScript core, Effect adapters and
React hooks are generated and proved from those models, and the shell around
them is VibeLang on Effect 4. `pnpm check` simulates every machine, replays
the generated code against the model, proves every obligation with Dafny,
drives the HTTP shell against the spec, and explores the page with Bombadil.

![Sonnely consumer homepage](.github/screenshots/sonnely-home.webp)

## Getting started

Use Node 26 (see [`.nvmrc`](.nvmrc)) and pnpm 10.24.0 from the repository
root. The default local setup uses file-backed state under
`apps/app/dist/data` and needs no cloud credentials.

```sh
pnpm install --frozen-lockfile
pnpm build
PORT=3010 node apps/app/dist/src/main.js
```

Open [the local app](http://localhost:3010) and choose Chat, Image, or Video.
The header links to the model catalog, documentation, and developer console.
Connect a Solana Wallet Standard wallet and sign the one-time login message.
Check the API with `curl -fsS http://localhost:3010/api/health`. In the developer
workspace at `/console/chat`, open the account menu to switch wallets or sign out. In the console you can change workspace preferences, create a test
API key, inspect usage and sign out. Use a disposable wallet and local state
for this walkthrough. Live inference needs an enabled provider and a funded
account. On-chain funding needs a configured treasury and Solana RPC for the
wallet's network.

To exercise metering locally without a provider, set `SONNELY_ADMIN_WALLETS`
to your disposable wallet before starting the server. After signing in, open
`/console/admin/customers`, select your account and apply a small audited
balance adjustment. Create an inference key at `/console/keys` and select a
chat model from the local catalog at `/api/sonnely/v1/models`.

```sh
curl -N http://localhost:3010/api/sonnely/v1/chat/completions \
  -H "Authorization: Bearer $SONNELY_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"model":"MODEL_ID","messages":[{"role":"user","content":"Hello"}],"stream":true}'
```

Set `SONNELY_KEY` to the key you just created and replace `MODEL_ID`. With
no provider configured, the local server emits a deterministic staging
response. Open `/console/usage` to find the request and its charge.

![Sonnely Playground with model and endpoint controls, a sample conversation, and a verification receipt option](.github/screenshots/sonnely-playground.webp)

The screenshot shows a disposable local workspace with sample chat history.

For frontend hot reload, keep the app server on port 3010 and run
`pnpm -C apps/app dev` in a second terminal. Vite prints the UI address and
proxies `/api` to port 3010. Use the same browser hostname throughout a wallet
sign-in.

With a disposable administrator and a second signed-in wallet, open
`/console/admin/customers` and select the second wallet. Create a disposable
key as that customer before testing **Revoke key**. Use **Reset sessions**
after a fresh administrator sign-in, then reload the customer’s console to
confirm the prior session ended. Both actions record the administrator and
target account in the audit log.

The Overview at `/console/admin` shows provider reconciliation and
held-credit review when matching request data is available. The existing HTTP
journeys seed these scenarios with a local provider fixture, including a
second reconciliation and settlement attempt to verify that charges are
applied once. After `pnpm build`, run them with the account security journeys.

```sh
pnpm -C apps/app exec vitest run test/admin-api.test.ts test/row-security.test.ts
```

### Consumer composer

Chat streams text with Stop, edit, retry, and conversation history controls.
The developer Playground at `/console/chat` uses the same compact composer
and keeps its endpoint picker, provider controls, and verification receipts.
The site header shows the signed-in wallet’s credit balance, with a link to
billing.

Choose Search docs to get links and excerpts from Sonnely’s documentation.
The model selector follows the current mode. Image generation shows the
selected model’s price and uses the same wallet and ledger as the developer
Playground. Open the Chats tab in the left sidebar to resume a conversation.
Gallery shows recent images and ready videos for the connected wallet while
history is enabled. Select an item to preview or download it and see its
generation time, model, saved prompt, and clip length when available. Saved
images expire after one hour. Clearing chat history removes gallery items
and their details.

Image and Video have shareable mode links at `/chat?mode=image` and
`/chat?mode=video`. The input keeps its draft when switching tools. Video
quotes the selected model, asks for consent, and displays generation and
private playback in the conversation. A video model becomes selectable when
its provider is configured on the server. The local integration tests use a
simulated provider and exercise quote, reservation, settlement, and download
through the actual HTTP shell.

The composer follows Microsoft’s guidance on visible capabilities and
recoverable errors, the W3C pattern for accessible chat updates, and the AI
SDK tool guidance on showing execution state and requiring confirmation for
sensitive actions.
[Microsoft HAX](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/)
· [W3C chat accessibility](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA23.html)
· [Tool usage guidance](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage)

## Verification

Install PostgreSQL 16 server binaries and put `initdb` and `pg_ctl` on
`PATH`. On macOS, run `brew install postgresql@16` and
`export PATH="$(brew --prefix postgresql@16)/bin:$PATH"`. On Ubuntu 24.04,
install `postgresql-16` and
`export PATH="/usr/lib/postgresql/16/bin:$PATH"`. Run verification as
your regular user.

```sh
pnpm exec vibestack doctor --install-dafny
pnpm -C apps/app exec playwright install chromium
pnpm verify
```

On a fresh Ubuntu machine, add `--with-deps` to the Playwright install
command to install Chromium’s system libraries.

- `pnpm build` generates the spec output and builds the workspace app.
- `pnpm check` runs the spec checks, including simulation, replay, Dafny proofs,
  application tests, conformance traces and browser exploration.
- `pnpm quick` runs types, tests and lint. `pnpm verify` also runs the build,
  browser tests and spec checks.
- `pnpm gen` refreshes derived code after changing the spec.
  `pnpm accept` records reviewed rules.

The persistence suite creates a fresh PostgreSQL cluster on a private Unix
socket and removes it after the tests. The app test task runs on every
`pnpm verify`, including warm runs. GitHub Actions runs the same command
on pull requests and pushes to `main`. Verification requires no database
service setup or credentials.

## Vibestack Studio

From the repository root after the frozen install, build the app and its
Studio catalogs, then start Studio.

```sh
pnpm build
pnpm studio --port 0
```

Open the localhost URL printed in the terminal. **Stories** opens the product
specifications in [`spec/`](spec/index.md). **States** shows their state machines,
and **Layout** opens the generated application and component examples. Studio comes
from the official `vibestack-studio` archive pinned alongside the compiler in
[the workspace catalog](pnpm-workspace.yaml).

![Vibestack Studio showing the Deposits state machine, the rule for opening a payment intent, and its Quint guard](.github/screenshots/vibestack-studio.webp)

In **States**, open **Deposits** and select the `open` transition to read
its rule and Quint guard alongside the [payments spec](spec/app/billing/deposits.md).

Application examples use the same React components as the live app. In
**Layout**, open **ChatSection** and disable the element inspector to try the
**Private inference** sample transcript. Open **BatchSection** to see its
signed-out wallet gate. Logs, Settings, Referrals, and Playground also have
independent previews. Component details link to the corresponding machine and
design guidance.

Open **App / App** to see the same sections inside the console navigation and
account shell. In **Layout**, select a story to preview its example data or
interactive state. The app and Studio both serve the workspace’s `public/`
directory, so examples can use the app’s images and sample media.
The Playground speech sample is a CC0 recording by Arlo Barnes, resampled to 16 kHz. [Wikimedia Commons source](https://commons.wikimedia.org/wiki/File:LL-Q1860_(eng)-Arlo_Barnes-voicemail.wav).

```sh
pnpm test:browser
```

The Chromium browser task checks generated stories for rendering and
accessibility. Studio shows presentation states, including the wallet gate
at protected routes. Use the running app and the corresponding journey tests
to exercise wallet signing, metering, payments, and operator actions.

| Workflow | Studio examples | Application journey |
| --- | --- | --- |
| Landing, catalog and docs | App home and catalog, CatalogCards, DocsPage, Blocks | [Public pages](apps/app/test/site.test.vibe), [model discovery](apps/app/test/models.test.vibe), [OpenAPI](apps/app/test/docs-openapi.test.ts) |
| Wallet, onboarding, settings and teams | App settings and teams, WalletGate, Onboarding, SettingsSection | [Onboarding](apps/app/test/onboarding-focus.test.tsx), [session streams](apps/app/test/session-streams.test.tsx), [workspace journeys](apps/app/test/app.test.vibe) |
| Playground and inference | App conversation, ChatSection, PlaygroundResultContent | [Playground](apps/app/test/console-chat.test.ts), [gateway inference](apps/app/test/gateway-inference.test.ts) |
| Keys, activity and usage | App keys, activity and usage, LogsSection, BatchSection | [Gateway requests](apps/app/test/gateway-inference.test.ts), [request logs](apps/app/test/console-logs-pipeline.test.ts), [usage export](apps/app/test/usage-export.test.ts) |
| Billing and support | App billing and support, CreditRecovery, SupportFeedback | [Billing and recovery](apps/app/test/billing-payments.test.tsx), [admin and support API](apps/app/test/admin-api.test.ts) |
| Operations | AdminWorkspace, AdminOverview, CustomersTable, TraceList, TicketList | [Admin access and management](apps/app/test/admin-api.test.ts), [payouts](apps/app/test/payouts-api.test.ts) |

## Architecture

Sonnely pins the Vibestack compiler and Studio to the 0.2.1 archives in the
[pnpm catalog](pnpm-workspace.yaml). The lockfile records the exact archive
contents from the [official release](https://github.com/lalalune/vibestack/releases/tag/v0.2.1).
Start at [the root spec](spec/index.md), follow a story to its Quint model, and
use the generated TypeScript core, Effect `Machine` layer or React hooks at
the boundary that runs it.

| Workflow | Start here | How it runs |
| --- | --- | --- |
| Public pages, model discovery, docs and navigation | [Navigation spec](spec/app/nav.md), [model spec](spec/app/models.md), [docs spec](spec/app/docs/index.md) | [App](apps/app/src/web/App.tsx) uses generated React hooks for local navigation. The documentation catalog is generated from the spec and served through the [docs API](apps/app/src/api/docs.vibe). |
| Wallet sign-in, workspace preferences, API keys, teams and support | [Session spec](spec/app/session.md), [console spec](spec/app/console/index.md), [keys](spec/app/keys.md), [teams](spec/app/teams.md), [support](spec/app/support.md) | The [session shell](apps/app/src/api/session.vibe) verifies Solana signatures before sending typed events. The [machine transport](apps/app/src/machines.vibe) streams authorized snapshots to React. |
| Chat, API inference, batch, realtime and usage | [Gateway specs](spec/app/gateway/index.md), [console specs](spec/app/console/index.md), [usage spec](spec/app/usage.md) | The [gateway shell](apps/app/src/api/gateway.vibe) connects the HTTP API and provider I/O to generated request and metering transitions. The [gateway journey](apps/app/test/gateway-inference.test.ts) exercises this boundary. |
| Deposits, balances, payouts and operations | [Billing specs](spec/app/billing/index.md), [admin specs](spec/app/admin/index.md) | The [billing shell](apps/app/src/api/billing.vibe) supplies chain evidence to the generated deposit and ledger machines. The [admin shell](apps/app/src/api/admin.vibe) enforces wallet roles when applying operator transitions. |
| Persistence and recovery | [Server composition](apps/app/src/main.vibe), [storage adapter](apps/app/src/store.vibe), [PostgreSQL adapter](apps/app/src/postgres-store.vibe) | Generated `stored(key)` layers consume Effect's `KeyValueStore`. Sonnely supplies file or PostgreSQL storage, including the data cutover and writer policy. |

The [upstream full-stack example](https://github.com/lalalune/vibestack/tree/v0.2.1/examples/fullstack)
implements HTTP synchronization in its shell and uses generated React hooks
over a local Effect runtime. Sonnely's [server transport](apps/app/src/machines.vibe)
streams its remote machines over one session-bound connection. The [React client](apps/app/src/web/remote.ts)
selects a runtime decoder by machine name. Whole snapshots use generated
state decoders. Authorized projections validate the fields they publish
and use generated decoders for their nested data. Operator role changes
update the admin registry, CRM and referral views on the open connection.

The [browser transport](apps/app/src/web/browser-transport.vibe) owns HTTP,
event-stream subscriptions and cross-tab channels. The [session schema](apps/app/src/session-view.vibe)
types what the server emits and validates what the browser receives.
[Device preferences](apps/app/src/web/device-store.vibe) use Effect’s Web
Storage layer. The browser socket lifecycle for [realtime transcription](apps/app/src/web/areas/console/realtime.vibe)
uses Effect Socket. Batch uses [scoped native IndexedDB and Web Locks](apps/app/src/web/areas/console/batch-storage.vibe)
for existing per-wallet checkpoints and cross-tab writer exclusion. The
stock persistence layer covers key-value storage and has no IndexedDB or
Web Locks adapter at the pinned version.

Consumer Chat and the developer Playground share the [chat workspace](apps/app/src/web/areas/console/ChatSection.tsx).
Its message, scroll, prompt, and model controls follow the [Radix shadcn AI Elements patterns](https://ui.shadcn.com/docs/ai-elements/radix/chat)
using the existing [UI package](packages/ui). The [chat model](spec/app/console/chat.md)
owns messages and history. The [VibeLang request shell](apps/app/src/web/areas/console/playground-stream.vibe)
streams responses and verification receipts. The Playground’s multipart endpoints compose the same
input and attachment primitives around their typed request fields.

The app and Studio load the same [design tokens](packages/design-system/tokens.json)
and [UI library](packages/ui/src/index.ts). Put layout and state styles in
the owning React component using Tailwind utilities. Use semantic tokens
for color and radius, and add reusable motion to the design system’s
generated animation tokens. The [Docs Markdown renderer](apps/app/src/web/areas/docs/Markdown.tsx)
uses local Tailwind variants for the markup that Streamdown renders.
The app stylesheet loads the shared theme, UI sources, and dependency
styles. Stylelint enforces this boundary. Command navigation and onboarding
use the browser’s modal top layer for keyboard and dismissal behavior.

[Wallet-scoped machines](apps/app/src/fleet.vibe) borrow from Effect's `RcMap`
for the lifetime of a request or stream. Effect's `Cache` retains up to 200
machines for reuse. A live request or subscriber keeps its instance even
after the cache evicts its entry.

The [Batch workflow](apps/app/src/web/areas/console/batch-workflow.vibe) locks
each wallet’s IndexedDB checkpoint while it imports, runs, or clears a job.
The wallet-scoped server batch machine owns the job and row statuses. The
browser keeps input and results, checks its saved rows against the server
before resuming, and reuses the checkpoint ID with the signed-in session.
The [checkout shell](apps/app/src/web/areas/billing/checkout.vibe)
opens and resumes generated deposit intents, validates quotes and wallet
transactions, and asks the server to confirm finality. [Playground
streaming](apps/app/src/web/areas/console/playground-stream.vibe) consumes the
response through Effect Stream and publishes answer text as it arrives. It
delivers the receipt after the completion marker. The [specialized request
shell](apps/app/src/web/areas/console/playground-request.vibe) uses the workload
registry to encode and validate requests and decode their results. React renders
these results and keeps temporary inputs such as the chat draft and checkout amount.

The [model catalog](spec/app/models.md) supplies the public and console
inventories, gateway endpoint registration, and the token charge calculation.
The public and console views keep their own display badges. [Workspace
Keys](spec/app/keys.md) owns key lifecycle and spend. The gateway records a
[credential snapshot](spec/app/gateway/index.md) in each inference or realtime
request for authorization and settlement.

[Server composition](apps/app/src/main.vibe) provides one scoped Effect
`KeyValueStore` to the generated machines, background workers and readiness
endpoint. Each runtime owns the writer lock for its storage boundary while
its layer scope is active.

`/api/health` is the fast shallow liveness check. `/api/ready` keeps local
checks fresh while probing the store writer, machine-state decoding, billing
configuration, treasury address syntax, the configured Solana RPC's genesis
hash, and the public catalogs of providers with configured keys. External
probes are bounded to four seconds and cached for thirty seconds. The response
lists each check and returns 503 when a check fails. Provider credentials are
reported as unverified because public catalog requests do not authenticate
them.

The [file store](apps/app/src/store.vibe) uses Effect's `KeyValueStore.layerFileSystem`,
replaces its direct writes with same-directory atomic renames, and holds a
process-held SQLite writer lock in the data directory through Node's built-in
`node:sqlite`. The lock is internal metadata rather than application state, is
hidden from key enumeration and the PostgreSQL file import, and is preserved
when application keys are cleared. Because the operating system releases it
when the process exits, crash recovery does not depend on a stale lease clock.
Moving the
[PostgreSQL store](apps/app/src/postgres-store.vibe) to Effect's `KeyValueStore.layerSql`
requires migrating existing `machine_state` rows to Effect's storage schema.
Keep the advisory writer lock and file cutover guard around either SQL layer.

The billing shell supplies the on-chain verifier with Effect's
`HttpRouter.provideRequest`. Both recovery loops use scoped fibers supplied
by the same application machine layer that serves HTTP requests.

## Contributing

1. Use [GitHub Issues](https://github.com/Sonnely-AI/sonnely/issues) to report a bug or propose a change. For bugs, include the steps to reproduce and what you expected to happen.
2. Fork the repository and create a branch from `main`. Read the [contributor instructions](AGENTS.md) and find the affected story from the [root spec](spec/index.md).
3. Follow the [local setup](#getting-started) and [verification](#verification) instructions. Open a pull request against `main` with the behavior you changed and the checks you ran.

Sonnely is available under the [MIT License](LICENSE).

### Reviewing changes

Run `pnpm verify` before publishing changes. The `review` stage lists
changed rules and stories whose prose and Quint models need sign-off. The
build, app tests, and browser tests can also run individually through
`pnpm build`, `pnpm -C apps/app test`, and `pnpm test:browser`.

The operator console uses the [account security audit](spec/app/admin/index.md),
[provider-cost report](apps/app/src/api/billing/reconciliation.vibe), and
[held-credit review](apps/app/src/api/billing/reviews.vibe). Session reset
requires a recent wallet sign-in. Customer key revocation is scoped to the
selected account. The provider report reconciles completed NEAR requests
with authoritative billing IDs. NEAR has announced a move for its
[billing cost endpoint](https://github.com/nearai/docs/blob/main/api-reference/openapi.json#L6984-L7048).
The integration uses the current endpoint until NEAR publishes the replacement
base URL. Held-credit review records the decision before settlement and
resumes an approved decision after a restart.

Invite links park a same-site cookie until [wallet verification](apps/app/src/api/session.vibe)
or an authenticated session claims the invite. The generated
[Referrals machine](spec/app/admin/referrals.md) owns the attribution and
keeps one credited invite per wallet. A failed storage write keeps the invite
available for retry.

## Deployment

The [Phala staging workflow](.github/workflows/phala-image.yml) builds the
Vibestack image from `main` in GitHub Actions. It boots the
published digest on an isolated Linux runner and checks health, writable
state, a console route, its JavaScript, and the machine event stream before
updating the staging `latest` tag. Deploy that verified digest to the Sonnely
staging CVM to check public ingress and runtime credentials when a CVM is
provisioned. Public [Sonnely](https://sonnely.com) runs on Railway. Configure
the service to watch `main` and confirm the deployed commit in Railway
before checking the public site.

The [Dockerfile](Dockerfile) generates the machine code, builds the app and
serves the web assets and HTTP API from one Node process with
`NODE_ENV=production`. Before releasing, configure `SONNELY_ADMIN_WALLETS`
with the administrator wallet list for the target environment. The
[container entrypoint](deploy/railway/entrypoint.sh) prepares the attached
volume and drops privileges before starting Node. The
[Phala Compose configuration](deploy/phala/docker-compose.yml) forwards
`SONNELY_ADMIN_WALLETS`, `SOLANA_TREASURY`, `SOLANA_RPC_URL` and credentials
for a provider (`NEAR_AI_API_KEY`, `PHALA_AI_API_KEY` or `TINFOIL_API_KEY`)
from the deployment environment. Set any secrets in the deployment's
encrypted environment.

Machine state has exactly one active writer for its persistence boundary. A booting instance
waits up to 60 seconds for an outgoing instance to release the writer lock. If the old instance
has not released the lock by then, the replacement fails its boot instead of splitting writes;
once the release happens, the waiting boot continues immediately. The container healthcheck
start period is longer than that handover window.

Without `DATABASE_URL`, that boundary is the file data directory at `/app/dist/data`. It persists
only as long as the filesystem backing that path, so production file-backed state requires the
attached volume; unmounted container storage is ephemeral. The volume is not a shared writer
boundary for replicas: run one file-backed instance, or use PostgreSQL for a multi-instance
deployment. A crashed file writer's process-held lock is released by the operating system, while
committed keys remain crash-safe through atomic rename.

With `DATABASE_URL` set, the boundary is the PostgreSQL schema and the writer lock is its
database advisory lock.

### Video

The Video tool offers three Nureta Seahorse resolutions. Choose a clip
length of 5, 8, 10, 12 or 15 seconds beside the model picker. The default is
5 seconds. Sonnely adds its 10% markup to Nureta's live price for the selected
model and length. The Chat composer asks
the signed-in wallet to confirm that its user is at least 18. Sonnely
keeps a dated wallet record of that declaration.

To enable generation, set `SONNELY_NURETA_API_KEY` and
`SONNELY_NURETA_MEDIA_ORIGIN` in the deployment's secret manager. The
media origin must match the exact HTTPS origin of Nureta's signed video
downloads. Sign in with a funded wallet, accept the age statement and
current terms, and choose a model and clip length. Select **Check price**,
then accept the quote. Generate a neutral clip and compare the quote with
the wallet charge and playback result.
See [Nureta's video API pricing](https://developer.nureta.ai/docs/video#models-pricing)
and [provider content rules](https://nureta.ai/en/guide/nsfw-video-generation-api).

## Layout

| Path | What |
| --- | --- |
| `spec/` | The product: stories, rules and Quint machines, one tree rooted at `spec/index.md` |
| `apps/app/` | The application: VibeLang server + React areas in `src/web/areas/` |
| `packages/design-system/` | Sonnely's design tokens (oklch palette, Geist fonts) |
| `packages/ui/` | Shared shadcn-style components |
| [Python SDK](sdk/python/pyproject.toml) | Source for the Python client and its PyPI build |
| `public/sdk/` | Versioned SDK downloads linked from the [SDK guide](https://sonnely.com/docs/sdks) |
| [pnpm workspace catalog](pnpm-workspace.yaml) | Pinned Vibestack compiler and Studio packages |
