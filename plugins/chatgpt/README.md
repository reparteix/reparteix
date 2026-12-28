# Reparteix for the ChatGPT directory

This submission is a skills-only plugin. It does not declare an MCP server, require desktop execution, run a Reparteix backend, or request access to any existing group.

## Build and test

From the repository root, run `npm ci` and `npm run build:chatgpt` (Python 3 is used only to create the ZIP). The result is `dist-chatgpt/reparteix-chatgpt.zip`. It includes a generated copy of the canonical skill and a bundled Node script that uses the app's domain schemas and balance calculations. The script runs without npm installs or network access; use Node.js 22 or newer. CI runs the extracted package on Node 22.

The helper reads drafts of up to 256,000 bytes and backups of up to 8 MiB. Links are capped at 2,000 characters; if either backup or link is too large for sharing, keep the original file and use file import. The helper does not rewrite it. Use an up-to-date web app for import; the shared rounding rules were verified in production with Reparteix 1.52.4.

In a **new** ChatGPT chat with the skill installed, try:

> Anna paid €90 for a meal on 28 December 2026. Split it equally between Anna, Pau and Gina. Prepare it for Reparteix.

The answer should show two €30 transfers, offer a valid `.reparteix.json` download, and only put the data into an **Obre a Reparteix** URL with the user's agreement. If asked for the link after the file, use `--link-from` on that file. Open the link in a clean browser and check that the imported group has the same expense and balances. In a separate chat, provide an incomplete expense (for example, omit the amount) and check that ChatGPT asks for the missing information rather than generating an import. If an environment cannot run the bundled script, the skill falls back to directing the user to the website and must not invent an import URL.

## Submit to the directory

In [OpenAI Platform → Plugins](https://platform.openai.com/plugins), use a verified publisher identity with permission to submit. Upload the ZIP as a skills-only plugin, confirm the verified publisher and complete any listing fields requested by the portal. The package includes a square Reparteix logo, listing text and sample prompts; do not invent URLs for policy fields, review the scan and test the user flow before submitting. See the [submission guide](https://developers.openai.com/plugins/deploy/submission) and [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines). No developer identity, credentials or sensitive group data belong in the ZIP.

**Listing summary:** Split shared expenses and see who owes whom. Open a prepared split in Reparteix to review and save it in your browser, without a Reparteix account. Reparteix does not connect to your existing groups from ChatGPT.

**Privacy:** The skill operates on what the user supplies to ChatGPT. The handoff script runs without network access and sends nothing to a Reparteix backend. An optional handoff link includes the group data in the URL fragment; it is not encrypted and should not be shared publicly. The file option does not put those details in a URL.
