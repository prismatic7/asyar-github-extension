# GitHub

Your open work and a repo's state from the search bar, via the `gh` CLI.

Commands that need a repository take it as an argument; when it is omitted they fall back to the `repo` preference. Results are collapsed to one HUD line.

| Command | What it does | Arguments |
| --- | --- | --- |
| GitHub · My PRs | Pull requests you authored | — |
| GitHub · Open PR | Open a pull request in the browser | `number`; `repo` — `owner/name`, optional |
| GitHub · My Issues | Issues assigned to you | — |
| GitHub · CI Status | Recent workflow runs and how many are failing | `repo` — `owner/name` |
| GitHub · Repo | Description, last push and star count | `repo` — `owner/name` |

## Permissions

- `shell:spawn` — run `/bin/sh` and the `gh` binary. `gh` lives under `/opt/homebrew`, which the launcher does not auto-trust for a direct spawn, so calls go through `/bin/sh` with each argument quoted.

## Requires

- `gh` at `/opt/homebrew/bin/gh` — `brew install gh` — authenticated with `gh auth login`.
- The `repo` preference: the default `owner/name` used when a command is run without one. Leave it empty to skip those commands.
