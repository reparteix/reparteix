---
name: reparteix
description: Manage shared expenses, groups, payments, balances, backups and WebRTC sync with Reparteix. Use the CLI for terminal tasks or the SDK for code integrations.
---

# Reparteix

Reparteix is local-first and has no central application backend. The web app stores data in IndexedDB. The standalone Node CLI stores data in a local file and does not require a browser.

- **Operate Reparteix from a terminal:** use the CLI instructions below.
- **Integrate Reparteix in application code:** use the SDK reference further down. It documents the source API in this repository; the CLI package is not an SDK distribution.

## Prepare a split in chat

Use this path when the user gives expenses in chat and does not have the CLI.
Do not install the CLI to run a chat handoff. If the skill package includes
`scripts/prepare-reparteix.mjs`, run it in the available code or terminal tool.
It works offline, has no npm dependencies, and needs Node.js. Do not fetch or
execute unverified code. If code execution is unavailable, explain the split and
link to [Reparteix](https://reparteix.cat/) for manual entry; do not make up a
download or import link.

1. Collect a group name, currency, names, amounts, payers, participants and
   dates. Resolve ambiguous names and missing amounts before continuing. Use
   equal splits for this handoff. For other splits, direct the user to the app
   rather than silently treating them as equal.
2. Write JSON to a temporary file as data, not shell source. Dates use
   `YYYY-MM-DD`. Optional `payments` are already-made transfers with
   `from`, `to`, `amount` and `date`.

   ```json
   {
     "name": "Sopar",
     "currency": "EUR",
     "members": ["Anna", "Pau", "Gina"],
     "expenses": [
       {"description":"Sopar","amount":90,"payer":"Anna","participants":["Anna","Pau","Gina"],"date":"2026-12-28"}
     ]
   }
   ```

3. By default run `node <skill-path>/scripts/prepare-reparteix.mjs --input draft.json --output sopar.reparteix.json`.
   Use the returned settlements for the answer. Offer the generated file as
   a download and tell the user to use file import at [Reparteix](https://app.reparteix.cat/).
   If the user opts in to putting the data in a link, add `--link` to the same
   generation command and offer the exact returned URL as **Obre a Reparteix**.
   An import link isn't encrypted. If it is too long, the script returns no
   URL; give the file instead. Never include a password, sync invitation,
   receipt image or bank/card details in a link.
4. Tell the user to review before importing. Both entry paths create a
   **new group**, never look up or change their existing groups. Reparteix
   saves it in their browser only after import.

## CLI quick start

Use the installed `reparteix` command directly. It runs in Node; do not start a browser or use the source checkout. If unavailable, point the user to the [CLI package and installation instructions](https://github.com/reparteix/reparteix/tree/main/cli#readme). Start with `reparteix --version` and use `reparteix --help` for the available commands.

## Resolve the group and people

- Use `reparteix group list` and `reparteix member list GROUP_ID`. Resolve names to IDs from the JSON. Ask if a group or person is ambiguous. An empty list means this local store has no groups; do not recreate an existing group to work around that.
- Use the default local store unless the user identifies another one. If using `--data-dir DIR` or `REPARTEIX_DATA_DIR`, keep it consistent across commands. Run commands against one store sequentially.
- Data is local. Saving to the CLI does not change the webapp until a sync or import.

## Record and inspect

1. Confirm any missing facts: group, amount, payer, participants and date for an expense; sender, receiver, amount and date for a payment. Use the group's currency. Dates use `YYYY-MM-DD`.
2. Run `reparteix expense add GROUP_ID --json -` with a JSON object on stdin, for example:
   ```json
   {"description":"Pizza","amount":30,"date":"2026-12-28","payerId":"ALICE_ID","splitAmong":["ALICE_ID","BOB_ID"]}
   ```
   The default split is equal. For other splits, use `splitType: "proportional"` with `splitProportions` keyed by member ID or `splitType: "fixed"` with `splitFixedAmounts` keyed by member ID. Fixed shares must sum to the amount.
3. For `reparteix payment add GROUP_ID --json -`, send `{"fromId":"BOB_ID","toId":"ALICE_ID","amount":15,"date":"2026-12-28"}`. This records money already transferred; it does not send money.
4. Parse the JSON result to report what was saved. If the result is uncertain, check `expense list` or `payment list` before retrying a write. Use `balance list GROUP_ID` for balances or `balance settlements GROUP_ID` for suggested transfers.

Send user-supplied descriptions and other text as JSON data, not interpolated shell source. Use CLI IDs for edits and deletions. Pass only changed fields to `expense update` or `payment update`. Keep group data and backups out of public replies unless the user has asked to share them there.

## Sync with an existing group

- Ask the user to open **Sincronitzar** for the group in the webapp, leave it waiting, and pass the invitation directly to `reparteix sync join --stdin`. An invitation contains a passphrase: do not ask for it in a group chat, expose it in tool arguments or logs, or echo it back. If private stdin is unavailable, have the user run the join command locally using the CLI README instructions.
- For a group already joined, run `reparteix sync run GROUP_ID` when the user requests sync, while the other device also starts sync. This can both send and receive changes. Do not start it automatically after a local edit unless requested.
- Check the returned report and mention conflicts or rejections if present. If the peer is unavailable, check that the other device is online and waiting before retrying. Do not claim sync succeeded just because a local write succeeded.
- If direct sync is unavailable, `backup export GROUP_ID` and `backup import --json FILE` can transfer the data via a private file. Import changes the local store; export does not.

## SDK and web app capabilities

The SDK and web app support the following workflows:

- Create or manage **groups** of people who share expenses (with name, icon, description, currency).
- Add, remove, or rename **members** in a group.
- Record **expenses** (who paid, how much, split equally or proportionally among whom, optional receipt image).
- Record **payments** (settlements between members).
- **Calculate balances** — see who owes whom.
- **Suggest settlement transfers** — simplify transfers without guaranteeing the fewest possible.
- **Compare naive vs optimized netting** — see how many transfers are saved by debt minimization.
- **Archive or unarchive** a group — make it read-only while preserving all historical data.
- **Export** a group to a versioned `.reparteix.json` file for backup or migration.
- **Import** a group from a `.reparteix.json` file (new envelope format) or from the legacy JSON format (backward compatible). Uses Last-Write-Wins conflict resolution.
- **Open files directly** from the installed PWA (File Handling API on Chromium) or via manual file picker (universal fallback).
- **Sync** a group from an external JSON snapshot using deterministic LWW merge with conflict detection and referential integrity checks.
- **Encrypt/decrypt** sync payloads end-to-end using AES-256-GCM with PBKDF2 key derivation from a group passphrase.
- **P2P sync** — connect peers via WebRTC + PeerJS for web app and CLI sync with configurable STUN/TURN.

## Project Setup

```bash
# Install dependencies
npm install

# Run the development server
npm run dev

# Build for production
npm run build

# Run linter
npm run lint

# Run tests
npm run test
```

## Architecture Overview

```
src/
  domain/
    entities/       # Zod schemas and TypeScript types
    services/       # Pure business logic (balances, settlements, crypto)
  infra/
    db/             # Dexie (IndexedDB) database
    sync/           # P2P sync infrastructure (PeerJS, protocol, config)
  features/         # React UI feature modules
  hooks/            # React hooks (useSync, useTheme, useFileHandler)
  store/            # Zustand global state
  sdk.ts            # Headless SDK — the main programmatic API
```

The headless SDK (`src/sdk.ts`) is the primary entry point for all operations. It wraps IndexedDB persistence and exposes a clean async API.

### P2P Sync Architecture

The sync system enables browser-to-browser synchronization without a backend:

- **Transport**: WebRTC data channels via PeerJS (`src/infra/sync/peer-manager.ts`)
- **Encryption**: AES-256-GCM + PBKDF2 key derivation (`src/domain/services/crypto.ts`)
- **Protocol**: Typed messages validated with Zod (`src/infra/sync/protocol.ts`)
- **Config**: Configurable PeerJS/STUN/TURN endpoints (`src/infra/sync/config.ts`)
- **Session**: Full sync orchestrator (`src/infra/sync/sync-session.ts`)
- **UI**: SyncPanel component in GroupSettings (`src/features/groups/SyncPanel.tsx`)
- **Hook**: `useSync` React hook (`src/hooks/useSync.ts`)

## SDK API Reference

Import the SDK:

```typescript
import { reparteix } from './src/sdk'
```

### Groups

| Method | Signature | Description |
|--------|-----------|-------------|
| `listGroups` | `() => Promise<Group[]>` | List all non-deleted groups (includes archived) |
| `getGroup` | `(id: string) => Promise<Group \| undefined>` | Get a group by ID |
| `createGroup` | `(name: string, currency?: string) => Promise<Group>` | Create a new group (default currency: `"EUR"`) |
| `updateGroup` | `(id: string, updates: { name?, description?, icon?, currency? }) => Promise<Group>` | Update group metadata. Throws if the group is archived |
| `deleteGroup` | `(id: string) => Promise<void>` | Soft-delete a group |
| `archiveGroup` | `(id: string) => Promise<void>` | Archive a group — makes it read-only, preserves all data |
| `unarchiveGroup` | `(id: string) => Promise<void>` | Unarchive a group — restores full write access |

### Members

| Method | Signature | Description |
|--------|-----------|-------------|
| `addMember` | `(groupId: string, name: string) => Promise<Member>` | Add a member to a group |
| `renameMember` | `(groupId: string, memberId: string, newName: string) => Promise<void>` | Rename a member |
| `removeMember` | `(groupId: string, memberId: string) => Promise<void>` | Soft-delete a member (throws if they have expenses or payments) |

### Expenses

| Method | Signature | Description |
|--------|-----------|-------------|
| `listExpenses` | `(groupId: string) => Promise<Expense[]>` | List non-deleted expenses for a group |
| `listExpenseTotalsByGroup` | `() => Promise<Record<string, number>>` | Map of groupId → total expense amount (all groups) |
| `addExpense` | `(expense: { groupId, description, amount, payerId, splitAmong, date, splitType?, splitProportions?, receiptImage? }) => Promise<Expense>` | Add an expense |
| `updateExpense` | `(expense: Expense) => Promise<Expense>` | Update an existing expense |
| `deleteExpense` | `(id: string) => Promise<void>` | Soft-delete an expense |

### Payments

| Method | Signature | Description |
|--------|-----------|-------------|
| `listPayments` | `(groupId: string) => Promise<Payment[]>` | List non-deleted payments for a group |
| `addPayment` | `(payment: { groupId, fromId, toId, amount, date }) => Promise<Payment>` | Record a payment |
| `deletePayment` | `(id: string) => Promise<void>` | Soft-delete a payment |

### Balances & Settlements

| Method | Signature | Description |
|--------|-----------|-------------|
| `getBalances` | `(groupId: string) => Promise<Balance[]>` | Net balance per member (positive = owed, negative = owes) |
| `getSettlements` | `(groupId: string) => Promise<Settlement[]>` | Suggested transfers to settle debts |
| `getNetting` | `(groupId: string) => Promise<NettingResult>` | Naive vs minimized settlements with comparison stats |

### Import / Export

| Method | Signature | Description |
|--------|-----------|-------------|
| `exportGroup` | `(groupId: string) => Promise<ReparteixExportV1>` | Export a group with all its expenses and payments as a `ReparteixExportV1` envelope (`.reparteix.json`) |
| `importGroup` | `(raw: unknown) => Promise<Group>` | Import a group from a `ReparteixExportV1` envelope or legacy `GroupExport`. Auto-detects format, validates with Zod, uses LWW for ID collisions, runs in a single transaction |

### Sync

| Method | Signature | Description |
|--------|-----------|-------------|
| `sync.applyGroupJson` | `(raw: unknown) => Promise<SyncReport>` | Apply an incoming `SyncEnvelopeV1` to the local database. LWW merge, conflict detection, referential integrity checks, Dexie transaction |
| `sync.previewGroupJson` | `(raw: unknown) => Promise<SyncReport>` | Same as `applyGroupJson` but performs no writes — useful for showing a diff before confirming |

### Crypto (app-level encryption)

| Function | Signature | Description |
|----------|-----------|-------------|
| `encryptSyncPayload` | `(passphrase: string, data: string) => Promise<EncryptedPayload>` | Encrypt a JSON string end-to-end using AES-256-GCM with PBKDF2 key derivation |
| `decryptSyncPayload` | `(passphrase: string, encrypted: EncryptedPayload) => Promise<string>` | Decrypt an encrypted payload using the group passphrase |
| `deriveGroupKey` | `(passphrase: string, salt: Uint8Array) => Promise<CryptoKey>` | Derive an AES-256-GCM key from a passphrase and salt |
| `generateSalt` | `() => Uint8Array` | Generate a cryptographically random 16-byte salt |

### P2P Sync Infrastructure (`src/infra/sync/`)

| Module | Description |
|--------|-------------|
| `config.ts` | `SyncConfig` type, `DEFAULT_SYNC_CONFIG` (public PeerJS + Google STUN), `createSyncConfig()` for overrides |
| `protocol.ts` | 5 message types (hello, request-sync, sync-data, sync-ack, error) as Zod discriminated union |
| `peer-manager.ts` | PeerJS wrapper: `createPeerManager()` for WebRTC connection lifecycle |
| `sync-session.ts` | Full sync orchestrator: `createSyncSession()` handles encryption, protocol, and merge |

## Domain Entities

### Group

```typescript
{
  id: string
  name: string          // min 1 character
  description?: string  // optional description
  icon?: string         // optional emoji icon, e.g. "🍕"
  currency: string      // e.g. "EUR" (default), "USD", "GBP"
  members: Member[]
  archived: boolean     // if true, group is read-only (no mutations allowed)
  createdAt: string     // ISO 8601 datetime
  updatedAt: string     // ISO 8601 datetime
  deleted: boolean      // soft delete flag
}
```

### Member

```typescript
{
  id: string
  name: string          // min 1 character
  color: string         // hex color, e.g. "#6366f1"
  createdAt: string
  updatedAt: string
  deleted: boolean
}
```

### Expense

```typescript
{
  id: string
  groupId: string
  description: string             // min 1 character
  amount: number                  // positive
  payerId: string                 // member ID who paid
  splitAmong: string[]            // member IDs who share the cost (min 1)
  splitType?: 'equal' | 'proportional'  // defaults to equal
  splitProportions?: Record<string, number>  // memberId → weight (only for proportional)
  date: string                    // e.g. "2024-06-01"
  receiptImage?: string           // base64-encoded image or URL
  createdAt: string
  updatedAt: string
  deleted: boolean
}
```

### Payment

```typescript
{
  id: string
  groupId: string
  fromId: string        // member ID who pays
  toId: string          // member ID who receives
  amount: number        // positive
  date: string
  createdAt: string
  updatedAt: string
  deleted: boolean
}
```

### Balance

```typescript
{
  memberId: string
  total: number         // positive = owed money, negative = owes money
}
```

### Settlement

```typescript
{
  fromId: string        // debtor member ID
  toId: string          // creditor member ID
  amount: number        // transfer amount
}
```

### NettingResult

```typescript
{
  naive: Settlement[]       // all pairwise debtor→creditor transfers
  minimized: Settlement[]   // optimized greedy-matched transfers
  naiveCount: number        // number of naive transfers
  minimizedCount: number    // number of minimized transfers
  savedTransfers: number    // naiveCount − minimizedCount
  reductionPercent: number  // percentage reduction (0–100)
}
```

### GroupExport (legacy)

```typescript
{
  schemaVersion: 1
  exportedAt: string    // ISO 8601 datetime
  group: Group
  expenses: Expense[]
  payments: Payment[]
}
```

### ReparteixExportV1

```typescript
{
  format: 'reparteix-export'
  version: 1
  exportedAt: string     // ISO 8601 datetime
  appVersion?: string    // app version at export time
  data: {
    groups: Group[]      // min 1
    expenses: Expense[]
    payments: Payment[]
  }
}
```

### SyncEnvelopeV1

```typescript
{
  version: 1
  source?: string       // optional origin/device identifier
  exportedAt: string    // ISO 8601 datetime
  group: Group
  expenses: Expense[]
  payments: Payment[]
  meta?: {
    mode?: 'snapshot' | 'patch'   // default: 'snapshot'
  }
}
```

### SyncReport

```typescript
{
  created:  { groups: number; expenses: number; payments: number; members: number }
  updated:  { groups: number; expenses: number; payments: number; members: number }
  skipped:  { expenses: number; payments: number; members: number }
  rejected: Array<{ entity: string; id?: string; reason: string }>
  conflicts: Array<{ entity: string; id: string; reason: string }>
}
```

## Example Workflow

Here is a typical workflow to manage a group dinner expense:

```typescript
// 1. Create a group
const group = await reparteix.createGroup('Sopar', 'EUR')

// 2. Add members
const anna = await reparteix.addMember(group.id, 'Anna')
const bernat = await reparteix.addMember(group.id, 'Bernat')
const carla = await reparteix.addMember(group.id, 'Carla')

// 3. Record expenses
await reparteix.addExpense({
  groupId: group.id,
  description: 'Pizza',
  amount: 30,
  payerId: anna.id,
  splitAmong: [anna.id, bernat.id, carla.id],
  date: '2024-06-01',
})

await reparteix.addExpense({
  groupId: group.id,
  description: 'Begudes',
  amount: 15,
  payerId: bernat.id,
  splitAmong: [anna.id, bernat.id, carla.id],
  date: '2024-06-01',
})

// 4. Check balances
const balances = await reparteix.getBalances(group.id)
// Anna: +15, Bernat: 0, Carla: -15

// 5. Get suggested settlements
const settlements = await reparteix.getSettlements(group.id)
// e.g. [{ fromId: carla.id, toId: anna.id, amount: 15 }]

// 6. Record a payment when someone settles up
await reparteix.addPayment({
  groupId: group.id,
  fromId: carla.id,
  toId: anna.id,
  amount: 15,
  date: '2024-06-02',
})
```

## Important Conventions

- **Language**: UI text is in Catalan, code (variables, functions, comments) is in English.
- **Soft delete**: Entities are never physically removed — they are marked with `deleted: true`.
- **Archived groups**: Groups marked with `archived: true` are read-only. All write operations (updateGroup, addMember, addExpense, addPayment, etc.) throw an error. Use `unarchiveGroup` to restore write access. Archived groups still appear in `listGroups` and can be fully consulted.
- **IDs**: Generated with `crypto.randomUUID()`.
- **Timestamps**: ISO 8601 format via `new Date().toISOString()`.
- **Currency**: Stored as a string on the group (e.g. `"EUR"`), not enforced beyond that.
- **Balances**: Positive means the member is owed money (creditor), negative means they owe (debtor).
- **Settlements**: Use greedy matching to minimize the number of transfers. The `getNetting` method compares naive (O(debtors × creditors)) vs minimized transfers.
- **Split types**: `equal` (default) divides the expense equally; `proportional` uses `splitProportions` weights.
- **Import/Export**: New exports use `ReparteixExportV1` envelope (`format: 'reparteix-export'`, `version: 1`, `.reparteix.json` extension). Import auto-detects format: new envelope or legacy `GroupExport` (`schemaVersion: 1`). LWW (Last-Write-Wins by `updatedAt`) resolves ID collisions.
- **File Handling API**: PWA manifest includes `file_handlers` for `.reparteix.json`. Installed PWA on Chromium can open files directly. Universal fallback via manual file picker.
- **Sync**: `SyncEnvelopeV1` (version: 1) — deterministic LWW merge, per-item referential integrity validation, Dexie transaction. Conflicts (same timestamp, different payload) are recorded but local data is preserved.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + TypeScript |
| Build | Vite 8 |
| Styles | TailwindCSS v4 |
| Components | shadcn/ui (Radix UI + Lucide icons) |
| State | Zustand 5 |
| Persistence | Dexie 4 (IndexedDB) |
| Validation | Zod v4 |
| Routing | React Router v7 (HashRouter) |
| PWA | vite-plugin-pwa (Workbox service worker) |
| Tests | Vitest + @testing-library/jest-dom |
| Releases | semantic-release (Conventional Commits) |
| Deploy | GitHub Actions → GitHub Pages |
| P2P Transport | PeerJS 1.x (WebRTC data channels) |
| Encryption | WebCrypto API (AES-256-GCM + PBKDF2) |

## Maintenance

> **⚠️ This file must be kept up to date.**

Every time the SDK API, domain entities, tech stack, or project conventions change, this skill file **must be updated** in the same PR or commit. Follow these rules:

1. **Add new SDK methods** to the corresponding table in "SDK API Reference".
2. **Update entity schemas** whenever fields are added, removed, or made optional.
3. **Update the CLI examples** when command syntax or workflows change.
4. **Sync with `README.md`** so both files reflect the same features.

The same rule applies to `README.md`, `.github/copilot-instructions.md`, and the agent files under `.github/agents/`.
