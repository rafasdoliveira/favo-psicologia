# Design guide

How the screens of `apps/web` look, behave and talk to the person. Read it before creating or changing a screen; the `ux-reviewer` agent (`.claude/agents/ux-reviewer.md`) reviews against it.

It describes the screens already rewritten (sign-in, patients, schedule, finances, records, support, platform admin). A new pattern enters this file in the same PR that creates it.

## Who uses it

Psychologists and clinic managers; later, in a portal of their own, parents and patients. A psychologist is often between two sessions, sometimes on the phone and sometimes with the patient in the room. So:

- The main action of the screen is visible without searching, and the next step is always clear
- Nothing typed is lost without asking
- Clinical content appears only where she went to see it, never in a list, a notice or a page title. The first lines of the last notes, in "Visão geral" of the patient, are the owner's decision (SPEC-022, AC-16)

The identity says **trust, security and clarity, with welcome**: plum for the frame, pink for what she can do and white pages, with the hexagons of a honeycomb ("favo") before signing in. Calm screens, without decoration that competes with the content.

The screens under `/admin` are for the platform admin, now and then, on a computer or a phone; they follow the same rules, and none shows patient data (ADR-023).

## Layout

- The frame belongs to `Dashboard.tsx`: from 1024 px (`useWideScreen`) the side menu, always in sight, and below it the menu at the bottom, with "Mais" (`/more`) for what does not fit; there is no header (SPEC-020). The menus are in `apps/web/src/components/AppMenu.tsx`, and a new area of the app enters there. Every screen uses all the width available: no `max-w-*` on a page or a form, but for the pairs of label and value of "Cadastro", which would be too far apart
- The width is filled with columns: fields in up to three (`sm:grid-cols-2 lg:grid-cols-3`), questions and answers in two, texts in cards side by side (`NOTE_GRID`). A text to read keeps lines of at most `max-w-[75ch]` inside its card, beyond which reading tires
- Before signing in, every page uses `AuthLayout`: the brand panel beside the form on the computer, only the name above it on the phone
- Order of a page: the link back, which has the name of where it goes (`BackLink`: "Pacientes", the name of the patient), the `h1` with the actions beside it, the error, the filters, the content
- One `h1` per page, with the class `page-title` of `index.css` (28 px on the phone, 36 px on the computer); sections with `h2` (`text-sm font-semibold text-ink`; `text-lg font-bold` on the start page, whose sections are not inside a card)
- A surface is the `Card` or its classes, `rounded-xl border border-line bg-surface`, with `p-4` and no shadow; only what floats (dialog, menu) has one. The whole row of a list is the link, and its focus is drawn inside (`DataTable` does both)
- A list whose rows have several values is a `DataTable`, straight on the page with a line between the rows. Search and filters of one list go above it, and the size of the page, the count and the pages below (`PatientsPage`); a filter that changes more than the list, as the period and the patient of `FinancesPage` change the totals, stays above. The progress notes use `Paged`, which puts the pages under the list
- Totals are blocks side by side (`Totals`), each with its amount and how many appointments it adds up. An amount never breaks in two lines
- Few and short columns that are compared down the page, such as the months of `UsagePage`, are a table on the phone too (`alwaysTable` of `DataTable`), with the numbers aligned right (`align: 'right'`) and the thousands of `pt-BR`
- A table with many columns is a table only from 1024 px; below, each item is a row between two lines, with its name first and the other values under or beside it; only what makes no sense without its label keeps it (`meta.card` of a column of `DataTable`; `meta.only` for what is only in one of the two)
- Written for the phone first: one column, opening with `sm:`, `md:` and `lg:`; groups of buttons and filters have `flex-wrap`, and a field of choice takes the width of its container and cuts a long name with an ellipsis. Nothing but a row of tabs scrolls sideways at 360 px
- A history in time (the progress notes) is a list grouped by month in Brasília time, the most recent first (`NoteList`), with a summary on top of counts and dates, never clinical text
- What belongs to one person or thing has one page with a fixed top (who it is, the main actions) and its parts in tabs, each with its own address, as `PatientLayout`: the tabs are links inside a `nav` (`LinkTabs`), and only their row scrolls sideways on the phone. A long text to write leaves the tabs and takes the whole page (anamnesis, progress note)
- What she filters or the page she is on goes in the URL (`useSearchParams`), so reloading, going back and sharing keep it. The exception is the search by the name of a patient, which would stay in the browser's history: it is kept only in memory (`useRememberedSearch`)
- The link back to a list opens it as she left it: the pages of an item carry `positionQuery` in their address, and the ones of a patient, which have a page of their own, use `BackToPatients`. The menu opens the list from its start, and so does the link back after another part of the app

## Colors

The tokens are CSS variables in `apps/web/src/index.css`, read by `apps/web/tailwind.config.js`. Use them by their meaning; never a hexadecimal or a palette color of Tailwind (`slate-500`, `red-600`) in a component.

| Token | Color | Use |
| ----- | ----- | --- |
| `brand`, `brand-on` | `#4A1D3F`, `#FFFFFF` | Plum: the side menu and the brand panel before signing in; what is written on them |
| `primary`, `primary-strong` | `#C2375F`, `#9C2448` | Main action and the open item of the menu of the phone; hover, and text on `primary-soft` or `subtle` |
| `primary-soft` | `#F7E3EA` | What is selected, as the open tab or a chosen card |
| `link` | `#7A2E62` | Links and the text of an outline button |
| `scheduled` | `#F3CFDB` | Details over `brand`: initials, slogan, hexagons, the count of what waits in an item of the side menu; and the background of the highlight of the start page, with texts in `link`, `ink` and `body` |
| `canvas`, `surface`, `subtle` | `#FBF3F6`, `#FFFFFF`, `#F4EAF0` | Hover of a row and head of a table; page and card; label and hover of a menu |
| `ink`, `body`, `muted` | `#2E1428`, `#4A3044`, `#6A4A62` | Title and value; text; support and placeholder |
| `line`, `field` | `#EFDCE5`, `#96788C` | Division and border of a card; border of a field or of an outline button |
| `danger`, `danger-strong`, `danger-soft` | `#B42318`, `#8F1B12`, `#FEF3F2` | Error (`FormAlert`) and destructive action. Close to `primary`: the text of the action always says what it does, and a success never uses the pinks alone (its icon is `link`) |
| `warning`, `warning-soft` | `#7A4B0A`, `#FCEFD2` | Warning: she can go on, but should know. In the schedule, `warning-soft` is a session whose note is missing, `brand` the next one, `scheduled` the ones to come and `subtle` the ones done; `warning` is the background of "Marcar como pago", over `warning-soft` |

- Color never says something alone: a status always has its text, and a link in the middle of a sentence is underlined
- Text needs a contrast of 4.5:1 and the border of a field 3:1 (WCAG AA). `apps/web/src/test/design-tokens.test.ts` proves it for the pairs in use: a new pair enters it

## Typography

- Instrument Sans in everything, served by the app itself (`@fontsource-variable/instrument-sans`): no font or other resource comes from another site (SPEC-003, AC-10)
- `text-base` (16 px) in fields, buttons and texts to read (notes, answers, messages); on the iPhone a smaller field makes the page zoom. `text-sm` (14 px) in lists, labels and small buttons. `text-xs` (12 px) only for hints, dates, statuses and the names in the menu of the phone; nothing below it
- Weights: 400 in the text, 600 in labels, buttons and section titles, 700 in the title of a page or of a dialog

## Components to reuse

| Need | Use |
| ---- | --- |
| Button | `Button` (`default`, `soft` for a second action or the option chosen, `outline`, `destructive`, `ghost`), 46 px high like the fields (`size="sm"`, 36 px, inside a list), in `apps/web/src/components/ui/index.tsx` |
| The look of a button in a link or a part of a dialog | `buttonStyles({ variant })`, in the same file |
| Choice among a few fixed options (type, situation, items per page) | `Select`, in `apps/web/src/components/ui/select.tsx` (Radix Select, ADR-028). The list opens over the page; a value that is not among the options shows the placeholder ("Escolha"). Never a native `<select>` |
| Choice between two or three options that need an explanation | Native radios in cards, the name and the description tied to each one by `aria-labelledby` and `aria-describedby`, the chosen one on `primary-soft`, as in `apps/web/src/pages/records/AnamnesisModelChoice.tsx` |
| Choice that opens a page of its own (how the account will use Favo) | Links in cards with a border, the name and the description in each, as `Choice` in `apps/web/src/pages/SignUpPage.tsx`: the choice stays in the address |
| Choice in a long list, with a search by part of the name | `Combobox`, in `apps/web/src/components/ui/combobox.tsx` (Radix Popover and cmdk); the patients are always `PatientPicker` or `PatientFilter`, in `apps/web/src/components/PatientPicker.tsx`, which search in the API when there are more than 100 |
| Surface | `Card`, in the same file |
| Field where a password is created | `NewPasswordField`, in `apps/web/src/components/auth/NewPasswordField.tsx`: the rules of `PASSWORD_RULES` as a checklist while typing |
| Checkbox with its text | `CheckField`, in `apps/web/src/components/ui/check-field.tsx`, with the error under it; `refusedBy` when the error is of the group |
| Warning that stays on the page, next to what it is about (outside of the working hours, sessions in a block) | A box with `border-warning/40 bg-warning-soft text-warning`, as in `apps/web/src/pages/schedule/OutsideHours.tsx`; never a toast, which goes away before she decides |
| Date field | `DatePicker`, in `apps/web/src/components/ui/date-picker.tsx`, inside a `ChoiceField`: typed as `dd/mm/aaaa` or chosen in the calendar; the form keeps `YYYY-MM-DD`, or what is typed until it is whole, for the schema to refuse. `max` and `firstYear` only limit the calendar |
| Period of a filter | `DateRangePicker`, in the same file: start and end in one field, with one calendar |
| Phone or CPF field | `TextField` with `mask`, or `MaskedInput` in `apps/web/src/components/ui/masked-input.tsx` |
| Link that looks like the main button | `buttonLink`, in `apps/web/src/components/auth/AuthLayout.tsx` |
| Text field with label, hint and error | `TextField`, in `apps/web/src/components/auth/TextField.tsx` |
| Creating or editing a record without leaving the page (a patient, a block of the schedule) | `Drawer`, in `apps/web/src/components/ui/drawer.tsx`: 540 px at the right on the computer, the whole screen on the phone, only the fields scrolling. It has an address of its own, entered in `apps/web/src/pages/drawers.tsx` with the page that shows behind it when opened directly; open it with `useDrawerLink` and leave it with `useDrawerExit` (`apps/web/src/hooks/useDrawerRoute.ts`), so the page behind stays as it was. `useDrawerState` asks before losing what was typed and holds it open while it saves. Why it was not saved goes in the `alert` of `DrawerFooter`, always in sight. It opens at the first field or, when something has to be read before it, at what has `READ_FIRST` (`AcceptRequestDrawer`) |
| Link back | `BackLink`, in `apps/web/src/components/BackLink.tsx`, above the title; before signing in, the `back` of `AuthLayout` |
| Labeled `Select`, `Combobox` or textarea with error | `ChoiceField`, in `apps/web/src/pages/schedule/form-parts.tsx` |
| Success after an action | `notifySuccess`, a toast (shadcn/ui Sonner) in `apps/web/src/components/ui/sonner.tsx` |
| Information or warning that needs nothing typed (signed out, session expired) | `notifyInfo` and `notifyWarning`, in the same file |
| Error; the result that is the content of a page before signing in ("enviamos um link para...") | `FormAlert` and `Notice`, in `apps/web/src/components/auth/AuthLayout.tsx` |
| Failure to load | `LoadFailure`, in `apps/web/src/components/LoadFailure.tsx` |
| List with several values per item | `DataTable`, in `apps/web/src/components/ui/data-table.tsx`, on TanStack Table (ADR-028): columns made once with `columnsOf`, a table from 1024 px and a row per item below, the filters at the top, the total and the pages at the foot, and the states below (loading, failure, empty, empty by a filter with "Limpar filtros", or the text of `clearLabel`). What is loading, that nothing was found or how many items there are is told to a screen reader by one live region, always there. `linkTo` makes the whole row a link, named by its title (each cell has its own area of the link, since Safari before 2026 ignores `relative` on a `<tr>`), or by `linkName` when the title does not say enough (the date of a session, without the patient); `action` puts a button on it. Every list with pages uses it, except the progress notes (`NoteList`) |
| Pages of a list | `Paged`, in `apps/web/src/components/Paged.tsx`, with `Pagination` at the foot: "Itens por página" (10, 20 or 50; 10 at first), the count ("1 a 10 de 57") and two arrows, "Página anterior" and "Próxima página", with the numbered pages between them; on the phone, or in a narrow column (`narrow`), the count, the arrows and "2 de 6", without the choice of the size. Nothing is shown up to 10 items. `useListPosition` (`apps/web/src/hooks/useListPosition.ts`) keeps `?page=` and `?size=` in the address, a new size opens the first page, and `keepWhilePaging` in the query keeps the list on the screen while the next page loads, with "Carregando..." in place of the count. Another page takes the focus and the scroll to the top of the list; another size keeps the focus on the choice |
| History in time, with its summary | `NoteList` and `NotesSummary`, in `apps/web/src/pages/records/NoteList.tsx` |
| Long text written in parts, with a preview | `DocumentEditor`, in `apps/web/src/pages/documents/DocumentEditor.tsx`: the parts beside the form, kept in `?part=`, each saved as she goes on, and what is missing said by part, with the way to it |
| List beside what is read (tickets) | `TicketsLayout`, in `apps/web/src/pages/support/TicketsLayout.tsx`: a list of 360 px of bordered cards, the open one over `primary-soft` and with `aria-current`, and the item at the right, with the focus on its title when it is chosen; one page for both addresses, so the list is not loaded again. On the phone, one or the other, with `BackLink` |
| What happened, item by item (a ticket) | `TicketHistory`, in `apps/web/src/pages/support/TicketHistory.tsx`: an ordered list on a line, with a hollow mark for an event and a full one for a message, and the day above the first item of each following one |
| Something to print | `DocumentSheet`, in `apps/web/src/pages/documents/DocumentSheet.tsx`, with `PrintButton` and `useDocumentTitle`: a title without the name of the patient, everything around it with `print:hidden` |
| What needs attention (start page) | `HomePage`, in `apps/web/src/pages/home/HomePage.tsx`: one highlight over `scheduled`, figures without a border over `canvas` (`warning-soft` for what is owed) and short lists of links with at most 5 items and "e mais N" |
| Photo | `PhotoImage`, in `apps/web/src/components/PhotoImage.tsx`: fills its space, or is shown whole with `whole`; without one, "Sem foto", and "Foto indisponível" when it does not load. To send, name and remove them, `PhotosField` in `apps/web/src/pages/clinic/PhotosField.tsx`, always with the warning about people |
| Confirmation | `AlertDialog`, in `apps/web/src/components/ui/index.tsx`; asked over a drawer before saving (a clash, a series), `SaveQuestion` in `apps/web/src/pages/schedule/form-parts.tsx`, which leaves the drawer as it was filled in |
| The week or the day of the schedule | `ScheduleGrid`, in `apps/web/src/pages/schedule/ScheduleGrid.tsx`: 56 px an hour (48 px on the phone), each session as tall as it lasts and never below 24 px, the ones that would cover each other side by side, the state told by color and text |
| Totals of a period | `Total`, in `apps/web/src/pages/finances/parts.tsx`: the amount never breaks, and what waits for her comes first and in the whole width on the phone |
| Sections of one form page | The title and what it is about at the left and the fields at the right from 1024 px, with a line between them, as `AccountPage` (`apps/web/src/pages/account/AccountPage.tsx`) |
| Short form or task over the page (a reply, a payment) | `Dialog`, in `apps/web/src/components/ui/dialog.tsx`: title and description, the button "Fechar janela" (never only "Fechar", which reads as closing a ticket), `DialogClose` for a "Cancelar" of the form, and `unsaved` with the texts of `useUnsavedChanges`, so every way of closing with something typed asks first. Closed, it gives the focus back to what opened it, by a `DialogTrigger` or by state, or to the title of the page |
| Views of one page that change by a choice (statuses of a list) | `Tabs`, in `apps/web/src/components/ui/tabs.tsx`, with `useTabParam` (`apps/web/src/hooks/useTabParam.ts`) keeping the tab in `?tab=`, replacing the entry of the history; the selected tab is told by a line under it and by the color, not by the background alone |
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
- A save refused because the data was changed in another tab or device (409) keeps what was typed, gives the untouched fields their current value and shows the current data next to the buttons, as in `RescheduleDrawer` (#44); a short form with nothing private may leave the fields as they are and show the current data above them (`ChangeRentalDrawer`). The clinical record still asks to copy the text and reload the page

## States of a screen

Every screen that reads data handles all of them:

| State | What it shows |
| ----- | ------------- |
| Loading | "Carregando..." (`text-sm text-muted`) |
| Failure | `LoadFailure`, with "Tentar novamente", which gives the focus to the title of its part. Never an empty list or a zero in its place: it would read as nothing to see |
| Failure to reload | What was already on the screen stays |
| Empty | A sentence saying that there is nothing and, when she can create the first item, the button to do it, in a dashed border; in a `DataTable`, without that border |
| Empty by a filter or a search | Another sentence, which says that the filter found nothing |
| Not found or refused | The message of the API and a link to the closest page that exists |

## Actions hard to undo

- They ask first, in an `AlertDialog` whose title is the action, whose description says what happens, and what cannot be undone
- The buttons name the action ("Desativar conta", "Sair sem salvar"), never "Sim", "OK" or "Confirmar". The action comes first, red when it cannot be undone or takes an access away, and "Voltar" beside it
- An action that can be undone does not ask

## Text

- Brazilian Portuguese, with the terms of the glossary in `AGENTS.md`. The messages live in `packages/shared`, next to the schemas
- Short sentences, addressed as "você", without technical words, without blaming the person and without exclamation marks. An error says what happened and what to do: "Algo deu errado. Tente novamente em instantes."
- Do not assume the gender of who uses it or of the patient: "Quem atende", not "A psicóloga"
- A button starts with a verb: "Agendar atendimento", "Abrir chamado"
- Dates as `dd/mm/aaaa` in Brasília time and money as `R$ 1.234,56`, always through the formatters of `packages/shared` and of `apps/web/src/pages/schedule/format.ts`

## Accessibility

- Everything works with the keyboard, in the order of the screen, with the focus visible (`focus-visible:ring-2 ring-primary`, with `ring-offset-2` on what is filled with a color, as `buttonStyles` does)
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

Decided by the owner on 2026-12-17 and drawn in the prototype approved on 2026-12-30, **not applied yet**: until its issue or spec is implemented, the screens follow the sections above. Each item leaves this section in the PR that delivers it.

| Delivery | What was decided |
| -------- | ---------------- |
| Portal for parents and patients | The same brand, more welcoming: warmer background, larger texts, more space and rounder corners, by redefining the tokens |
