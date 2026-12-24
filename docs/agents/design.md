# Design guide

How the screens of `apps/web` look, behave and talk to the person. Read it before creating or changing a screen; the `ux-reviewer` agent (`.claude/agents/ux-reviewer.md`) reviews against it.

It describes the screens already rewritten (sign-in, patients, schedule, finances, records, support, platform admin). A new pattern enters this file in the same PR that creates it.

## Who uses it

Psychologists and clinic managers; later, in a portal of their own, parents and patients. A psychologist is often between two sessions, sometimes on the phone and sometimes with the patient in the room. So:

- The main action of the screen is visible without searching, and the next step is always clear
- Nothing typed is lost without asking
- Clinical content appears only where she went to see it, never in a list, a notice or a page title

The identity says **trust, security and clarity, with welcome**: petrol for what is serious, warm neutrals and a touch of honey (from "favo", honeycomb) for what receives the person. Calm screens, without decoration that competes with the content.

The screens under `/admin` are for the platform admin, on a computer and now and then; they follow the same rules, and none shows patient data (ADR-023).

## Layout

- The frame (sidebar, header, mobile menu, padding) belongs to `Dashboard.tsx`. Every screen uses all the width available: no `max-w-*` on a page or a form
- The width is filled with columns: fields in up to three (`sm:grid-cols-2 lg:grid-cols-3`), questions and answers in two, texts in cards side by side (`NOTE_GRID`). A text to read keeps lines of at most `max-w-[75ch]` inside its card, beyond which reading tires
- Before signing in, every page uses `AuthLayout`
- Order of a page: the link back ("Voltar para a agenda"), the `h1` with the actions beside it, the error, the filters, the content
- One `h1` per page (`text-xl font-semibold text-ink`); sections with `h2` (`text-sm font-semibold text-ink`)
- A surface is the `Card` or its classes, `rounded-xl border border-line bg-surface`, with `p-4` and no shadow; only what floats (dialog, menu) has one. The whole row of a list is the link, and its focus is drawn inside (`DataTable` does both)
- A list whose rows have several values is a `DataTable`. Search and filters of one list go at its top, inside the same surface, which also holds the size of the page, the count and the pages (`PatientsPage`); a filter that changes more than the list, as the period and the patient of `FinancesPage` change the totals, stays above. The progress notes use `Paged`, which puts the pages under the timeline
- Totals are cards side by side when they have the width of the page (`FinancesPage`); in a column of a page they are one surface with a line per total (`Totals` with `stacked`). An amount never breaks in two lines
- Few and short columns that are compared down the page, such as the months of `UsagePage`, are a table on the phone too (`alwaysTable` of `DataTable`), with the numbers aligned right (`align: 'right'`) and the thousands of `pt-BR`
- A table with many columns is a table only from 1024 px; below, each row is a card with the same data, in the order of the columns, as a `dl` of label and value in two columns, three from `sm:` (`DataTable` does it, with `useMediaQuery`, so only one of them is on the page and the buttons are not doubled)
- Written for the phone first: one column, opening with `sm:`, `md:` and `lg:`; groups of buttons and filters have `flex-wrap`, and a field of choice takes the width of its container and cuts a long name with an ellipsis. Nothing scrolls sideways at 360 px
- A history in time (the progress notes) is a timeline (`NoteTimeline`): a summary on top with counts and dates, never clinical text, and the items on a vertical line grouped by month in Brasília time, the most recent first, with the date beside the text on the computer and above it on the phone
- What she filters or the page she is on goes in the URL (`useSearchParams`), so reloading, going back and sharing keep it. The exception is the search by the name of a patient, which would stay in the browser's history: it is kept only in memory (`useRememberedSearch`)
- The link back to a list opens it as she left it: the pages of an item carry `positionQuery` in their address, and the ones of a patient, which have a page of their own, use `BackToPatients`. The menu opens the list from its start, and so does the link back after another part of the app

## Colors

The tokens are CSS variables in `apps/web/src/index.css`, read by `apps/web/tailwind.config.js`. Use them by their meaning; never a hexadecimal or a palette color of Tailwind (`slate-500`, `red-600`) in a component.

| Token | Color | Use |
| ----- | ----- | --- |
| `primary`, `primary-strong` | `#1F5F66`, `#174A50` | Main action, link, selected item; hover and text on `primary-soft` |
| `primary-soft` | `#E3F0F0` | Background of a notice of the screens before signing in (`Notice`) and of what is selected |
| `accent` | `#E0A33A` | Honey: the brand and details, such as the border of a warning. **Never text, nor the only sign of something**: 2.2:1 on white |
| `canvas`, `surface`, `subtle` | `#FAF8F5`, `#FFFFFF`, `#F3EFE9` | Page and hover of a row; card; label and hover of a menu |
| `ink`, `body`, `muted` | `#292524`, `#44403C`, `#6B645E` | Title and value; text; support and placeholder |
| `line`, `field` | `#E7E2DB`, `#8C857D` | Division and border of a card; border of a field or of an outline button |
| `danger`, `danger-strong`, `danger-soft` | `#B42318`, `#8F1B12`, `#FEF3F2` | Error (`FormAlert`) and destructive action |
| `warning`, `warning-soft` | `#7A4B0A`, `#FCF3E0` | Warning: she can go on, but should know |

- Color never says something alone: a status always has its text, and a link in the middle of a sentence is underlined
- Text needs a contrast of 4.5:1 and the border of a field 3:1 (WCAG AA). `apps/web/src/test/design-tokens.test.ts` proves it for the pairs in use: a new pair enters it

## Typography

- Figtree in everything, served by the app itself (`@fontsource-variable/figtree`): no font or other resource comes from another site (SPEC-003, AC-10)
- `text-base` (16 px) in fields and in texts to read (notes, answers, messages); on the iPhone a smaller field makes the page zoom. `text-sm` (14 px) in lists, labels and buttons. `text-xs` (12 px) only for hints, dates and statuses; nothing below it
- Weights: 400 in the text, 500 in labels and buttons, 600 in titles

## Components to reuse

| Need | Use |
| ---- | --- |
| Button | `Button` (`default`, `outline`, `destructive`, `ghost`), 40 px high, in `apps/web/src/components/ui/index.tsx` |
| The look of a button in a link or a part of a dialog | `buttonStyles({ variant })`, in the same file |
| Choice among a few fixed options (type, situation, items per page) | `Select`, in `apps/web/src/components/ui/select.tsx` (Radix Select, ADR-028). The list opens over the page; a value that is not among the options shows the placeholder ("Escolha"). Never a native `<select>` |
| Choice between two or three options that need an explanation | Native radios in cards, the name and the description tied to each one by `aria-labelledby` and `aria-describedby`, the chosen one on `primary-soft`, as in `apps/web/src/pages/records/AnamnesisModelChoice.tsx` |
| Choice in a long list, with a search by part of the name | `Combobox`, in `apps/web/src/components/ui/combobox.tsx` (Radix Popover and cmdk); the patients are always `PatientPicker` or `PatientFilter`, in `apps/web/src/components/PatientPicker.tsx`, which search in the API when there are more than 100 |
| Surface | `Card`, in the same file |
| Field where a password is created | `NewPasswordField`, in `apps/web/src/components/auth/NewPasswordField.tsx`: the rules of `PASSWORD_RULES` as a checklist while typing |
| Date field | `DatePicker`, in `apps/web/src/components/ui/date-picker.tsx`, inside a `ChoiceField`: typed as `dd/mm/aaaa` or chosen in the calendar; the form keeps `YYYY-MM-DD`, or what is typed until it is whole, for the schema to refuse. `max` and `firstYear` only limit the calendar |
| Period of a filter | `DateRangePicker`, in the same file: start and end in one field, with one calendar |
| Phone or CPF field | `TextField` with `mask`, or `MaskedInput` in `apps/web/src/components/ui/masked-input.tsx` |
| Link that looks like the main button | `buttonLink`, in `apps/web/src/components/auth/AuthLayout.tsx` |
| Text field with label, hint and error | `TextField`, in `apps/web/src/components/auth/TextField.tsx` |
| Labeled `Select`, `Combobox` or textarea with error | `ChoiceField`, in `apps/web/src/pages/schedule/form-parts.tsx` |
| Success after an action | `notifySuccess`, a toast (shadcn/ui Sonner) in `apps/web/src/components/ui/sonner.tsx` |
| Information or warning that needs nothing typed (signed out, session expired) | `notifyInfo` and `notifyWarning`, in the same file |
| Error; the result that is the content of a page before signing in ("enviamos um link para...") | `FormAlert` and `Notice`, in `apps/web/src/components/auth/AuthLayout.tsx` |
| Failure to load | `LoadFailure`, in `apps/web/src/components/LoadFailure.tsx` |
| List with several values per item | `DataTable`, in `apps/web/src/components/ui/data-table.tsx`, on TanStack Table (ADR-028): columns made once with `columnsOf`, a table from 1024 px and a card per item below, the filters at the top, the total and the pages at the foot, all in one surface, and the states below (loading, failure, empty, empty by a filter with "Limpar filtros", or the text of `clearLabel`). What is loading, that nothing was found or how many items there are is told to a screen reader by one live region, always there. `linkTo` makes the whole row a link, named by its title (each cell has its own area of the link, since Safari before 2026 ignores `relative` on a `<tr>`), or by `linkName` when the title does not say enough (the date of a session, without the patient); `action` puts a button on it. Every list with pages uses it, except the progress notes, which are a timeline (`NoteTimeline`) |
| Pages of a list | `Paged`, in `apps/web/src/components/Paged.tsx`, with `Pagination` at the foot: "Itens por página" (10, 20 or 50; 10 at first), the count ("1–10 de 57"), "Anterior", the numbered pages (on the phone, "Página 2 de 6") and "Próxima". Nothing is shown up to 10 items. `useListPosition` (`apps/web/src/hooks/useListPosition.ts`) keeps `?page=` and `?size=` in the address, a new size opens the first page, and `keepWhilePaging` in the query keeps the list on the screen while the next page loads, with "Carregando..." in place of the count. Another page takes the focus and the scroll to the top of the list; another size keeps the focus on the choice |
| History in time, with its summary | `NoteTimeline` and `NotesSummary`, in `apps/web/src/pages/records/NoteTimeline.tsx` |
| Confirmation | `AlertDialog`, in `apps/web/src/components/ui/index.tsx` |
| Short form or task over the page (a reply, a payment) | `Dialog`, in `apps/web/src/components/ui/dialog.tsx`: title and description, the button "Fechar janela" (never only "Fechar", which reads as closing a ticket), `DialogClose` for a "Cancelar" of the form, and `unsaved` with the texts of `useUnsavedChanges`, so every way of closing with something typed asks first |
| Views of one page that change by a choice (statuses of a list) | `Tabs`, in `apps/web/src/components/ui/tabs.tsx`, with `useTabParam` (`apps/web/src/hooks/useTabParam.ts`) keeping the tab in `?tab=`, replacing the entry of the history; the selected tab is told by weight and color, not by the background alone |
| Leaving with something not saved | `useUnsavedChanges`, in `apps/web/src/hooks/useUnsavedChanges.ts` |

- One main button (`default`) per group of actions; the others are `outline`
- A link goes to another page; a button does something. Never a `div` or a `span` with `onClick`
- Icons come from `lucide-react`. A button with only an icon has an `aria-label`

## Forms

- The label is always visible; the placeholder never replaces it
- Optional fields say so in the hint ("Opcional."), together with the format when it is not obvious ("Com DDD.")
- The right `type`, `inputMode` and `autoComplete`, so the phone opens the right keyboard
- `noValidate`, with the schema of `packages/shared` on submit: each message under its field and a `FormAlert` before the button. What was typed stays after an error, except the password
- While saving, the button is disabled and says what is happening ("Salvando...", "Enviando...")
- After saving, she goes to what was saved, and `notifySuccess` confirms it in a toast, called before leaving the page: the toaster belongs to the whole app, so it stays across pages and a reload never shows it again. An information or a warning that needs nothing typed, such as having signed out or a session that expired, is a toast too (`notifyInfo`, `notifyWarning`). An error never goes to a toast: it stays next to the form, until she reads it. A toast stays 5 s, or 8 s for a message over six words and for every warning, which often shows as she comes back to the tab. `dismissNotices` takes it away when what it talks about leaves the screen (another page of a list, week or day), when a new action starts (it would read as its result) and when the session ends; a long text to write uses `useUnsavedChanges`
- A save refused because the data was changed in another tab or device (409) keeps what was typed, gives the untouched fields their current value and shows the current data next to the buttons, as in `RescheduleForm` (#44). The clinical record still asks to copy the text and reload the page

## States of a screen

Every screen that reads data handles all of them:

| State | What it shows |
| ----- | ------------- |
| Loading | "Carregando..." (`text-sm text-muted`) |
| Failure | `LoadFailure`, with "Tentar novamente". Never an empty list or a zero in its place: it would read as nothing to see |
| Failure to reload | What was already on the screen stays |
| Empty | A sentence saying that there is nothing and, when she can create the first item, the button to do it, in a dashed border; in a `DataTable`, inside its surface and without that border |
| Empty by a filter or a search | Another sentence, which says that the filter found nothing |
| Not found or refused | The message of the API and a link to the closest page that exists |

## Actions hard to undo

- They ask first, in an `AlertDialog` whose title is the action, whose description says what happens, and what cannot be undone
- The buttons name the action ("Cancelar somente este", "Sair sem salvar"), never "Sim", "OK" or "Confirmar". The way out is clear: in a dialog about cancelling an appointment it is "Voltar", since "Cancelar" would be ambiguous
- An action that can be undone does not ask

## Text

- Brazilian Portuguese, with the terms of the glossary in `AGENTS.md`. The messages live in `packages/shared`, next to the schemas
- Short sentences, addressed as "você", without technical words, without blaming the person and without exclamation marks. An error says what happened and what to do: "Algo deu errado. Tente novamente em instantes."
- Do not assume the gender of who uses it or of the patient: "Quem atende", not "A psicóloga"
- A button starts with a verb: "Agendar atendimento", "Abrir chamado"
- Dates as `dd/mm/aaaa` in Brasília time and money as `R$ 1.234,56`, always through the formatters of `packages/shared` and of `apps/web/src/pages/schedule/format.ts`

## Accessibility

- Everything works with the keyboard, in the order of the screen, with the focus visible (`focus-visible:ring-2 ring-primary`)
- A field error goes in `aria-describedby` with `aria-invalid` (`TextField` and `ChoiceField` do it); `FormAlert` has `role="alert"`, announced again at each refusal of its form (outside of it, with its id in `form`; where a button saves without submitting, with a new `key` at each attempt), `Notice` is an `output` and the toasts are in the region "Avisos", with `aria-live`, so all are announced. The toasts sit above the menu at the bottom of the phone (`--toast-bottom`, in `index.css`) and stay out of the printed page
- When the part of the screen that had the focus disappears (a step of a form, a removed item), the focus goes to the title or to the closest field; a `Notice` or `FormAlert` that takes the place of a form takes the focus too (`takesFocus`)
- Sections have a name (`aria-labelledby`), and a toggle has `aria-pressed` or `aria-expanded`
- On the phone, what is tapped has at least 24 px of height and width and does not touch another target
- A new oxlint accessibility warning is fixed, not silenced

## Known gaps

What the screens do today against this guide. Do not copy it, and do not report it again:

- The symbol of the brand is a generic icon, until there is a logo
- There is no dark theme

## Planned

Decided by the owner on 2026-12-17, **not applied yet**: until its issue or spec is implemented, the screens follow the sections above. Each item leaves this section in the PR that delivers it.

| Delivery | What was decided |
| -------- | ---------------- |
| Anamnesis | A vertical stepper with the state of each section; on the phone, "Seção 3 de 10" with a progress bar and the list to jump |
| Page of the patient | A summary always visible beside the tabs Visão geral, Anamnese, Evoluções and Financeiro |
| Schedule | A time grid, with blocks as long as the session; one day at a time on the phone |
| Forms | Short tasks (schedule, reschedule, payment) in a side panel, long ones in a page (the toasts are done, #89) |
| Start page and menu | "Hoje": sessions of the day, notes to write and pending payments. Menu without groups: Hoje, Agenda, Pacientes, Financeiro, Suporte |
| Portal for parents and patients | The same brand, more welcoming: warmer background, larger texts, more space and rounder corners, by redefining the tokens |
