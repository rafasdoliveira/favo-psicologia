# Design guide

How the screens of `apps/web` look, behave and talk to the person. Read it before creating or changing a screen; the `ux-reviewer` agent (`.claude/agents/ux-reviewer.md`) reviews against it.

It describes the screens already rewritten (sign-in, patients, schedule, finances, records, support). The tabs of the platform admin in `apps/web/src/components/` (`Admin*.tsx`, `data-table.tsx`, the `badge-*` classes of `index.css`) come from the prototype and are not a model. A new pattern enters this file in the same PR that creates it.

## Who uses it

A psychologist, often between two sessions, sometimes on the phone and sometimes with the patient in the room. So:

- The main action of the screen is visible without searching, and the next step is always clear
- Nothing typed is lost without asking
- Clinical content appears only where she went to see it, never in a list, a notice or a page title

## Layout

- The frame (sidebar, header, mobile menu, padding) belongs to `Dashboard.tsx`. A page starts with `mx-auto max-w-… space-y-4`: `max-w-2xl` for a form or one item, `max-w-3xl` for a list or a record, `max-w-4xl` for the schedule and the finances
- Before signing in, every page uses `AuthLayout`
- Order of a page: the link back ("Voltar para a agenda"), the `h1` with the main action beside it, the notice, the filters, the content
- One `h1` per page (`text-lg font-semibold text-slate-900`); sections with `h2` (`text-sm font-semibold text-slate-900`)
- A surface is `rounded-lg border border-slate-200 bg-white`, with `p-4`; a list is that surface with `divide-y divide-slate-100`, and the whole row is the link
- Written for the phone first: one column, opening with `sm:grid-cols-2` or `md:`; groups of buttons and filters have `flex-wrap`. Nothing scrolls sideways at 360 px
- What she filters or the page she is on goes in the URL (`useSearchParams`), so reloading, going back and sharing keep it

## Colors

| Meaning | Classes |
| ------- | ------- |
| Main action, link, selected item | `bg-verde` with `hover:bg-verde-escuro`, `text-verde` |
| Success or information | `Notice` (`bg-verde-claro/40`, `border-verde-claro`) |
| Error, destructive action | `FormAlert` (`text-red-600`, `bg-red-50`, `border-red-200`), `bg-red-600` |
| Warning: she can go on, but should know | `bg-amber-50`, `border-amber-200`, `text-amber-900` |
| Text: title, body, support | `text-slate-900`, `text-slate-700`, `text-slate-500` |

- Only the colors of `tailwind.config.js` and the Tailwind palette: no hexadecimal in a component
- Color never says something alone: a status always has its text
- Normal text needs a contrast of 4.5:1 (WCAG AA). On white, `text-slate-500` is the lightest that passes; `text-slate-400` is only for a placeholder or a decorative icon

## Components to reuse

| Need | Use |
| ---- | --- |
| Button | `Button` (`default`, `outline`, `destructive`, `ghost`), in `apps/web/src/components/ui/index.tsx` |
| Link that looks like the main button | `buttonLink`, in `apps/web/src/components/auth/AuthLayout.tsx` |
| Text field with label, hint and error | `TextField`, in `apps/web/src/components/auth/TextField.tsx` |
| Labeled select or textarea with error | `ChoiceField`, in `apps/web/src/pages/schedule/form-parts.tsx` |
| Success and error messages | `Notice` and `FormAlert`, in `apps/web/src/components/auth/AuthLayout.tsx` |
| Failure to load | `LoadFailure`, in `apps/web/src/components/LoadFailure.tsx` |
| Pages of a list | `Paged`, in `apps/web/src/components/Paged.tsx` |
| Confirmation | `AlertDialog`, in `apps/web/src/components/ui/index.tsx` |
| Leaving with something not saved | `useUnsavedChanges`, in `apps/web/src/hooks/useUnsavedChanges.ts` |
| Message left for the next page | `useNotice`, in `apps/web/src/hooks/useNotice.ts` |

- One main button (`default`) per group of actions; the others are `outline`
- A link goes to another page; a button does something. Never a `div` or a `span` with `onClick`
- Icons come from `lucide-react`. A button with only an icon has an `aria-label`

## Forms

- The label is always visible; the placeholder never replaces it
- Optional fields say so in the hint ("Opcional."), together with the format when it is not obvious ("Com DDD.")
- The right `type`, `inputMode` and `autoComplete`, so the phone opens the right keyboard
- `noValidate`, with the schema of `packages/shared` on submit: each message under its field and a `FormAlert` before the button. What was typed stays after an error, except the password
- While saving, the button is disabled and says what is happening ("Salvando...", "Enviando...")
- After saving, she goes to what was saved, with a `Notice`; a long text to write uses `useUnsavedChanges`

## States of a screen

Every screen that reads data handles all of them:

| State | What it shows |
| ----- | ------------- |
| Loading | "Carregando..." (`text-sm text-slate-500`) |
| Failure | `LoadFailure`, with "Tentar novamente". Never an empty list or a zero in its place: it would read as nothing to see |
| Failure to reload | What was already on the screen stays |
| Empty | A sentence saying that there is nothing and, when she can create the first item, the button to do it, in a dashed border |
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

- Everything works with the keyboard, in the order of the screen, with the focus visible (`focus-visible:ring-2 ring-verde`)
- A field error goes in `aria-describedby` with `aria-invalid` (`TextField` and `ChoiceField` do it); `FormAlert` has `role="alert"`, and `Notice` is an `output`, so both are announced
- When the part of the screen that had the focus disappears (a step of a form, a removed item), the focus goes to the title or to the closest field
- Sections have a name (`aria-labelledby`), and a toggle has `aria-pressed` or `aria-expanded`
- On the phone, what is tapped has at least 24 px of height and width and does not touch another target
- A new oxlint accessibility warning is fixed, not silenced

## Known gaps

What the screens do today against this guide. Do not copy it, and do not report it again:

- The white text on `verde`, the `text-verde` links and `text-slate-400` text are below 4.5:1 (#75)
- The sidebar and the mobile header say "Psycho" instead of "Favo" (#76)
- The patient pickers load only the first 100 patients (#40)
- There is no dark theme, and the Inter font is not loaded (`docs/agents/current-state.md`)
