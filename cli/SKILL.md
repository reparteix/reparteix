---
name: reparteix-cli
description: Manage shared expenses in Reparteix from the terminal. Use for groups, participants, shared expenses, recorded payments, balances, JSON backups and WebRTC sync with the Reparteix web app.
metadata: {"openclaw":{"requires":{"bins":["reparteix"]}}}
---

# Reparteix CLI

Use the installed `reparteix` command directly. It runs in Node; do not start a browser or use the source checkout. If unavailable, point the user to the project's CLI package and installation instructions. Start with `reparteix --version` and use `reparteix --help` for the available commands.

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

- Ask the user to open **Sincronitzar** for the group in the webapp, leave it waiting, and pass the invitation directly to `reparteix sync join --stdin`. An invitation contains a passphrase: do not ask for it in a group chat, expose it in tool arguments or logs, or echo it back. If private stdin is unavailable, have the user run the join command locally using the packaged README instructions.
- For a group already joined, run `reparteix sync run GROUP_ID` when the user requests sync, while the other device also starts sync. This can both send and receive changes. Do not start it automatically after a local edit unless requested.
- Check the returned report and mention conflicts or rejections if present. If the peer is unavailable, check that the other device is online and waiting before retrying. Do not claim sync succeeded just because a local write succeeded.
- If direct sync is unavailable, `backup export GROUP_ID` and `backup import --json FILE` can transfer the data via a private file. Import changes the local store; export does not.
