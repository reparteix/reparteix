---
name: reparteix
description: Split shared expenses equally in chat, suggest repayments and prepare a new group for import in Reparteix.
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
   equal splits for this handoff. Amounts must fit the currency precision (EUR 2 digits, JPY 0, KWD 3). For other splits, direct the user to the app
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
   receipt image or bank/card details in a link. If the user already got the file
   and now asks for an import link, run `node <skill-path>/scripts/prepare-reparteix.mjs --link-from sopar.reparteix.json`.
   Use the existing file; do not generate or overwrite a second group.
4. Tell the user to review before importing. The helper prepares a **new group** and never looks up existing groups.
   The link and file represent the same group; import one, not both. Reparteix
   saves it in their browser only after import.

## Other environments

- If the user specifically asks to operate their local Reparteix store and the
  `reparteix` command is already installed, see [CLI guide](references/reparteix-cli.md).
- For developers working in the Reparteix checkout, see the [SDK reference](references/reparteix-sdk.md).
- Neither is needed for the chat flow. Do not install the CLI or try to load source files from the packaged skill.
