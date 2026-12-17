---
name: manage-backlog
description: Reviews the backlog and the board (issues, PRs, milestones, current state) and prepares iterations and releases, reporting what is out of order and fixing only what is the agent's. Use it when asked for a triage, a backlog or board review, the state of the project, planning the next iteration or week, or preparing a release or a new version.
---

# Manage the backlog

The process of the project (stories, specs, issues, board, releases) is in `AGENTS.md`, "Workflow", and in `docs/README.md`. This skill checks that it is being followed as a whole and keeps the board telling the truth. It has three flows: **triage**, **iteration** and **release**. Without a flow named in the request, run the triage.

What belongs to the owner is never decided here: **priority**, **estimate** and **target**, merging a PR, closing an issue without a PR, accepting an ADR or approving a spec, and anything on `main`. The skill asks for them, already filled in, in the final report.

In **supervised** mode (`.agents/autonomy.json`, ADR-011) every board change and every new issue asks for confirmation; in **autonomous** mode the agent makes the changes listed as its own.

## Triage

### 1. Gather

```bash
gh project item-list <number> --owner <owner> --format json --limit 500   # .github/board.json
gh issue list --state open --limit 200 --json number,title,labels,milestone,updatedAt,assignees
gh pr list --state open --json number,title,createdAt,isDraft,headRefName,statusCheckRollup
gh api repos/{owner}/{repo}/milestones --jq '.[] | {title, open_issues, due_on}'
git ls-remote --heads origin
```

And read `docs/agents/current-state.md` and `docs/specs/README.md`.

### 2. Check

| Check | Out of order when | Who fixes |
| ----- | ----------------- | --------- |
| Open issue off the board | it is not among the board items | Agent: `node scripts/board.mjs move <N> todo` |
| Size | an open item has none | Agent: estimated by the scale of "Board" in `AGENTS.md` |
| Priority | an open item has none (an implementation issue inherits its story's) | Owner; the agent fills in only the inherited one |
| Work in progress | more than 2 items "In Progress" for one person, or one "In Progress" without a branch or PR moved in 7 days | Report; the owner chooses what goes back to "todo" |
| Column | a closed issue out of "Done", or an issue with a merged PR still open | Agent moves the card; closing is the owner's |
| PRs waiting | green PR waiting for the merge; PR with failing CI; Dependabot PR older than 7 days | Report: owner merges; the agent fixes a failing PR of its own task or opens an issue for the dependency |
| Stale issue | no change in 30 days | Report with a suggestion: priority P2, a milestone, or close |
| Current state | an item of `current-state.md` that is pending and cites no issue | Agent creates the issue (step 1 of "Workflow") and adds the number to the item |
| Specs | spec "approved" without an implementation issue, or story with every spec implemented and still open | Report |
| Milestone | open issue without a milestone, or a milestone past its date | Agent suggests; the owner decides |
| Branches | remote branch whose PR was merged | Report: deleting a remote branch is blocked for agents |

### 3. Report

A short list grouped by "fixed by the agent", "needs the owner" (each item with the exact command or choice, e.g. "priority of #40: P1 or P2?") and "for information". Leave out what is in order.

## Iteration

1. Read the board: what is left in the current iteration, and the "todo" items by priority.
2. Propose the next iteration: the unfinished items plus the highest priority "todo" ones, keeping the sum of the sizes close to what the last iteration delivered (count its items in "Done").
3. With the owner's agreement, `node scripts/board.mjs set <N> --iteration next` for each item. If the iteration field has no future iteration, say so: the owner adds it in the board settings, or the agent adds it through the GitHub API when asked.

## Release

Releases follow `AGENTS.md`, "Versions and releases" (ADR-008).

1. Find what `develop` has that `main` does not: `git log --oneline origin/main..origin/develop` (with no `main` yet, everything; the owner creates it from `develop`, since agents cannot push to `main`).
2. Choose the version: before `1.0.0`, any `feat` or breaking change bumps the minor, only `fix` bumps the patch. `node scripts/version.mjs show` gives the current one.
3. If the version was not bumped yet, open a `chore` issue and PR on `develop` that bumps it.
4. Check the release items: open PRs that should go in, items of `current-state.md` marked as needed before production (for a `1.0.0`), and CI green on `develop`.
5. Give the owner the release PR, already filled in, from `develop` to `main`, titled `chore(release): vX.Y.Z`, merged with a merge commit: in autonomous mode the agent opens it; the merge is the owner's. The tag and the GitHub Release come from `release.yml`.

## Output

- Triage: the report of step 3, and the issues created or cards moved.
- Iteration: the proposed list, with sizes and the total.
- Release: the version, what goes in, and the link of the release PR or the commands for the owner.
