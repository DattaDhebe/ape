# Answer exact lookups locally

If you need fields already present in one small public JSON file, APE can copy them without sending a request to a model. The [interactive demo](https://dattadhebe.github.io/ape/fields/) runs in your browser. Ordinary APE setup leaves direct answers off.

## Start a session

Use Node.js 22 or 24 and Git in a trusted repository root. Review the entire file and your project’s rules. Approve only public data you can disclose directly. The local reader does not ask the agent to apply additional instructions. If those instructions require review, redaction, citations, calculations or any other work, keep using your agent directly.

Preview first. APE checks the files locally. It prints the selected paths and fallback program without showing file contents or launching that program.

```sh
npx --ignore-scripts DattaDhebe/ape fields --file package.json
```

Add `--yes` to start. To keep all requests local, leave out the agent command.

```sh
npx --ignore-scripts DattaDhebe/ape fields --file package.json --yes
```

> From package.json, give me name and version as JSON.

In a terminal, enter one independent request per line. Type `/exit` to end the session and forget the approvals. To use another file, repeat `--file` before `--yes`. With an approved array of routes, a request could be “From routes.json, return name, km and closed for code R8 as JSON.” APE needs one exact match.

## Send other work to your agent

Choose **one** command. An unmatched request starts a fresh process and goes to its standard input. The program inherits your working directory, terminal output, environment and permissions. Use a trusted executable and trusted arguments. Your agent may read other files, send data, edit the project or incur charges. The selected file list applies only to the local reader.

```sh
npx --ignore-scripts DattaDhebe/ape fields --file package.json --yes -- codex exec -
npx --ignore-scripts DattaDhebe/ape fields --file package.json --yes -- claude -p
```

For another client, use a foreground program that accepts one request on standard input and terminates. APE passes literal arguments without a shell. Use a native executable outside the project or a Node entry point on Unix. Windows requires a native `.exe`. Shells and `.cmd` launchers are unsupported. Keep your normal project instructions and agent permissions. Each fallback is independent. A follow-up that depends on conversation history belongs in your usual agent session.

Piped input is one UTF-8 request, including any newlines. APE forwards the original bytes once on a miss. A local answer goes to standard output as one JSON object followed by a newline, with status on standard error. Piped local success exits 0. A local miss without a fallback exits 1. Invalid setup or input exits 2. APE passes through the fallback exit code. It never automatically retries. Cancellation targets the immediate child only.

## What qualifies

- The request must identify the source and explicitly ask for JSON with specific keys. The matcher recognizes a limited set of English phrasings. Unclear requests, calculations, edits and unsupported output requirements go to the fallback.
- The file must contain one object or an array of records with an unambiguous equality match. Output is limited to 12 top-level scalar fields. The parser rejects duplicate members and numeric tokens other than safe integers. It preserves strings, booleans and nulls. It never evaluates data as instructions.
- Use one to eight reviewed JSON files up to 64 KiB each. Give plain lowercase project-relative paths with forward slashes, up to three directories deep. Use a normal Git root with a `.git` directory. Linked, ignored and some sensitive-looking files are ineligible. APE’s content checks can miss private material. Review files yourself.
- APE stores file fingerprints only in memory and checks them again before returning a local answer. If a file changes, restart and review it before approving again. Avoid concurrent writers. When approval fails at startup, the launcher stops before invoking any agent.
- The browser illustrates the request and JSON checks using editable fictional data. Only the terminal and host integrations can verify Git visibility, paths, file identity and file contents on disk.

## Use the reader in another host

A trusted host can install the [session handler](../profiles/field-lookup.mjs) before it makes its normal model request. Keep file approvals in host configuration and honor any existing access checks for each request. The prompt cannot add files.

```js
import { fieldSession } from './profiles/field-lookup.mjs'

const lookup = await fieldSession(process.cwd(), ['package.json'])
if (!lookup) throw new Error('Review the project and approved files.')

async function answer(request) {
  const result = await lookup(request)
  if (result) return result.text
  return runYourAgent(request)
}
```

This example assumes your existing `runYourAgent` function handles an ordinary request. To undo the integration, remove the lookup and invoke that function directly. No repository settings or background services are installed.

[Inspect the comparison and the cases that needed an agent](../eval/agent/fields/README.md).
