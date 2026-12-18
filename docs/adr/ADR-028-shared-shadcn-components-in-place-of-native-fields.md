# ADR-028 · Build the lists and fields of the web app from shared shadcn/ui components, in place of native elements

- **Status:** accepted
- **Date:** 2026-12-18
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira (written by the agent from the owner's review of 2026-12-18)
- **Accepted by:** @rafasdoliveira, 2026-12-18
- **Related:** #123, #124, #125, #126, #127, #128, #40, `docs/agents/design.md`

## Context

The owner's review of 2026-12-18 found that the screens of `apps/web` do not look like one system: the filters and forms use 9 native `<select>` elements and about 8 native `type="date"` fields, which each browser draws its own way, and each list (patients, support, finances, the admin's accounts and usage) has a structure of its own. The design guide itself prescribed the native select (`selectStyles`). The rest of the interface is already shadcn/ui on Radix (button, checkbox, alert dialog, sidebar, toast), and the guide already planned a table on TanStack Table for the lists, with each row becoming a card on the phone (decided on 2026-12-17). The native select also has no search, so the patient pickers load at most 100 patients (#40).

## Decision

- Every list of rows and columns uses one `DataTable` of `apps/web/src/components/ui/`, built on `@tanstack/react-table`: titles, alignment and states (loading, failure, empty) in one place, a card per row below 1024 px, the filters at its top and one `Pagination` at its foot (#124, #125).
- Every choice among options uses `Select` (`@radix-ui/react-select`) for a short fixed list, or `Combobox` (`@radix-ui/react-popover` with `cmdk`) for a long one that needs search, such as patients (#126).
- Every date uses `DatePicker`, a popover with the calendar of `react-day-picker` in pt-BR that also accepts typing `dd/mm/aaaa`, with a range version for period filters (#127). The value stays `YYYY-MM-DD` in Brasília time, as the schemas of `packages/shared` read it today.
- Short forms open in `Dialog` (`@radix-ui/react-dialog`), and views of one page that change by a choice use `Tabs` (`@radix-ui/react-tabs`, already installed) (#128).
- The time of day stays a native `type="time"` field, styled as `Input`: shadcn/ui has no time picker, and the phone's own control is the quickest way to type one.
- The components follow the shadcn/ui code (copied into the repository, not a package), with the tokens of `apps/web/src/index.css`, and enter "Components to reuse" of `docs/agents/design.md` in the PR that delivers each one. A screen does not use a native `<select>` or `type="date"`, nor build its own table.

## Alternatives considered

- **Keep the native elements, only styled:** no new dependency, and the phone opens its own wheel, but the list of options and the calendar keep each browser's look, and a native select cannot be searched, which #40 needs.
- **Another accessible library (React Aria, Headless UI, MUI):** each would bring a second way of building components next to the Radix primitives the app already uses, and MUI its own visual identity.
- **Write each table and picker by hand:** what the screens do today; the look and the states diverge from screen to screen, and keyboard behavior of a listbox or a calendar is easy to get wrong.

## Consequences

- **We gain:** the same look and behavior in every browser and screen; a fix in a component reaches every list or field; search in the patient pickers; the states of the design guide implemented once.
- **We pay:** six new dependencies (`@tanstack/react-table`, `@radix-ui/react-select`, `@radix-ui/react-popover`, `@radix-ui/react-dialog`, `cmdk`, `react-day-picker`, which brings `date-fns`) in a bundle that already passes 500 kB, which makes the code splitting more urgent. `react-day-picker` works with `Date` in the browser's time zone, so the conversion to and from the `YYYY-MM-DD` of Brasília must live in the component alone. The Radix Select and Popover need polyfills in jsdom (`hasPointerCapture`, `scrollIntoView`) in `apps/web/src/test/setup.ts`, and the tests that used `selectOptions` on native elements change to the clicks and keys a person uses. Every screen is migrated, one module per PR.
- **Revisit when:** shadcn/ui or Radix stops being maintained, a component needs behavior TanStack Table or `react-day-picker` cannot give, or the bundle budget forces lighter replacements.
- **Rule in the code:** the components of `apps/web/src/components/ui/`; "Components to reuse" and "Layout" of `docs/agents/design.md`, checked by the `ux-reviewer` agent; the acceptance criteria of #126 and #127 that no native `<select>` or `type="date"` is left in `apps/web/src/pages`.
