# SPEC-020 · Apply the new look and the new menu

- **Status:** implemented
- **Owner:** @rafasdoliveira
- **Author:** @rafasdoliveira
- **Approved by:** @rafasdoliveira, 2026-12-30
- **Date:** 2026-12-30
- **User story:** US-016 (#184)
- **Issue:** #186
- **Type:** feat
- **Area:** `apps/web` (tokens, font, `components/ui`, frame of the app, screens before signing in), `docs/agents/design.md`
- **Source:** US-016 (#184); prototype in Figma, approved by the owner on 2026-12-30 (pages "Design System" and "App"); code of `apps/web` (checked on 2026-12-30)
- **Related ADRs:** ADR-023, ADR-028

## Problem

The owner does not like the colors nor the experience of the platform (2026-12-28), and the deploy waits for the change. The menu of a psychologist splits four areas into three groups, and on the phone the account and the sign-out are two small icons at the top, away from the menu.

## Users

- **Psychologist with an account:** every day, on the computer and on the phone, often between two sessions.
- **Platform admin:** now and then; the owner asked for every profile on the phone too (2026-12-30).
- **Who has not signed in:** sign-in, sign-up, e-mail confirmation, password, terms and privacy.

## Contracts and integrations

None: no route of the API is created or changed. The font comes with the app (`@fontsource-variable/instrument-sans`, OFL-1.1) in place of Figtree, so no other site is called (SPEC-003, AC-10).

Values of the design system, which replace the ones of `apps/web/src/index.css`:

| Token | Value | Token | Value |
| ----- | ----- | ----- | ----- |
| `brand` (new) | `#4A1D3F` | `ink` | `#2E1428` |
| `on-brand` (new) | `#FFFFFF` | `body` | `#4A3044` |
| `primary` | `#C2375F` | `muted` | `#6A4A62` |
| `primary-strong` | `#9C2448` | `line` | `#EFDCE5` |
| `primary-soft` | `#F7E3EA` | `field` | `#96788C` |
| `link` (new) | `#7A2E62` | `warning` | `#7A4B0A` |
| `scheduled` (new) | `#F3CFDB` | `warning-soft` | `#FCEFD2` |
| `canvas` | `#FBF3F6` | `danger` | `#B42318` |
| `surface` | `#FFFFFF` | `danger-soft` | `#FEF3F2` |
| `subtle` | `#F4EAF0` | `danger-strong` | `#8F1B12` (as today) |

`accent` (honey) leaves the app. Corners: 10 px (small), 12 px (buttons and fields) and 16 px (surfaces).

The menus:

| Who | Side menu (computer) | Bottom menu (phone) | "Mais" (phone) |
| --- | -------------------- | ------------------- | -------------- |
| Psychologist | Agenda, Pacientes, Financeiro; at the foot, Suporte, the name of the person and "Sair" | Agenda, Pacientes, Financeiro, Mais | Suporte, Minha conta, Sair |
| Platform admin | Contas, Chamados, Uso; at the foot, the name and "Sair" | Contas, Chamados, Uso, Sair | — |

"Computer" is a screen from 1024 px wide, the width from which the lists are tables; below it is "phone", tablets included.

## Acceptance criteria

Interface texts in pt-BR, as they must appear.

**Look**

- **AC-1** · Given any page, when it opens, then its colors are the ones of the table above, its font is Instrument Sans, and no request goes to another site to get them.
- **AC-2** · Given the pairs of text and background in use, the ones of the side menu included, when their contrast is measured, then every text has at least 4.5:1 and the border of a field at least 3:1.
- **AC-3** · Given a button with text or a field of a form, when it is shown, then it is 46 px high and its text has 16 px; a small button inside a list keeps at least 36 px.
- **AC-4** · Given a page inside the app, when it opens, then its `h1` is bold, with 36 px on the computer and 28 px on the phone, and there is only one per page.
- **AC-5** · Given a printed anamnesis (SPEC-010, AC-14), when it is printed, then no menu goes to the paper, and the text is dark on white.

**Menu on the computer**

- **AC-6** · Given a psychologist on the computer, when any page opens, then the side menu shows, in this order and without groups, "Agenda", "Pacientes" and "Financeiro", with "Suporte", her name and "Sair" at the foot; it stays in place while the page scrolls, and there is no header above the page.
- **AC-7** · Given the platform admin on the computer, when any page opens, then the menu shows "Contas", "Chamados" and "Uso", with the name and "Sair" at the foot, and nothing of the psychologist's.
- **AC-8** · Given a page of an area, such as the record of a patient, when it opens, then the item of that area is marked with a white background and `aria-current="page"`, and no other item is; on `/account` the marked one is her name.
- **AC-9** · Given the keyboard, when she goes through the menu with Tab, then every item takes the focus in the order of the screen, with a visible outline over the dark background, and Enter opens it.

**Menu on the phone**

- **AC-10** · Given a psychologist on the phone, when any page opens, then the menu at the bottom shows "Agenda", "Pacientes", "Financeiro" and "Mais", each with an icon and its name, there is no header at the top, and the end of the page is not hidden by the menu.
- **AC-11** · Given the same menu, when she chooses "Mais", then `/more` opens, titled "Mais", with her name, "Suporte", "Minha conta" and "Sair"; "Mais" is the marked item there, in `/support` and in `/account`.
- **AC-12** · Given the platform admin on the phone, when any page opens, then the menu at the bottom shows "Contas", "Chamados", "Uso" and "Sair", and `/more` leads to `/admin/accounts`.
- **AC-13** · Given `/more` open on the computer, where the side menu has everything, then it leads to the first page of her menu.
- **AC-14** · Given "Sair" in any of the menus, when it is chosen, then the app asks "Sair da conta?", with "Para voltar, você precisará entrar de novo com e-mail e senha." and the buttons "Sair" and "Voltar"; given a sign-out that fails, then the message "Não foi possível sair. Verifique sua conexão e tente de novo." is seen without scrolling, and goes away on another page.

**Before signing in**

- **AC-15** · Given the computer, when the sign-in, the sign-up, the e-mail confirmation or a page of the password opens, then the left side has the brand panel, with the hexagons, "Favo" and "Agenda, prontuário e financeiro do consultório em um só lugar.", and the right side has the title and the form.
- **AC-16** · Given the phone, when any of these pages opens, then the panel is not shown, and "Favo" comes above the title and the form, in one column.

**Edges**

- **AC-17** · Given something typed and not saved, when an item of any menu, "Mais" included, is chosen, then the app asks before losing it, as today.
- **AC-18** · Given a screen of 360 px and a person whose name has 200 characters without spaces, when any page opens, then nothing goes past the side of the screen and the name is cut with an ellipsis in the menu.
- **AC-19** · Given a toast on the phone, when it is shown, then it is above the menu at the bottom and does not cover it.

## Out of scope

- The start page ("Início"), its item in the menus and the next session shown in the side menu: the second spec of US-016, which takes the last three criteria of the story. Until then the first page is still the schedule.
- The new layout inside each area (schedule in a grid, forms in side panels, the patient's page, support as a history): the areas get the new colors, font, buttons and titles, and keep their structure.
- "Salas" and "Clínica" in the menus, which come with those features.
- A logo: "Favo" is written with the font of the app.
- A dark theme.

## Risks and questions

- AC-10 and AC-11 replace the phone part of SPEC-018 (AC-4): "Minha conta" and "Sair" leave the header, which no longer exists, and go to "Mais". The computer part stays: her name at the foot of the side menu opens `/account` (blocks no AC).
- The side menu no longer shrinks to icons, as in the prototype: it always takes 264 px from 1024 px on (blocks no AC).
- Tablets below 1024 px change from the side menu to the one at the bottom, which leaves the whole width to the content (AC-10).
- `primary` as text over `subtle` has 4.46:1, below AC-2 (measured on 2026-12-30): a link or an action over that background uses `link` or `primary-strong`.
- `primary` is a red-pink close to `danger`: a destructive action always says what it does in its text, and asks first, as the design guide already requires (blocks no AC).
- The look of each page is checked by eye, at 360, 768 and 1440 px, since jsdom has no layout: AC-3, AC-4, AC-10, AC-18 and AC-19 have both an automated part (classes, content) and this check.

---

Checklist before approving (or run the `review-spec` skill):

- [x] The **User story** field points to the story (`US-NNN (#N)`), and every story criterion this spec takes on is covered by an `AC-N`; the ones left to another spec of the same story are listed in "Out of scope"
- [x] Every criterion becomes an automated test without interpretation
- [x] There is at least one error case (rejection, no permission, invalid data) and one edge case (empty list, limit, time zone, narrow screen)
- [x] Every endpoint or integration cited exists in the contract, or is in "Pending on other teams"
- [x] "Out of scope" has at least one item
- [x] No open question blocks `AC-1`

## Implementation

Branch `186-apply-the-new-look-and-menu`. Tests, in `apps/web/src/`: `test/design-tokens.test.ts` (tokens), `test/look.test.tsx` (look), `pages/Dashboard.test.tsx` (menus), `components/auth/BrandPanel.test.tsx` (panel) and `pages/account/AccountPage.test.tsx` (account).

| Criterion | Tests | Status |
| --------- | ----- | ------ |
| AC-1 | tokens · AC-1 | ✅ 👁 |
| AC-2 | tokens · AC-2 | ✅ |
| AC-3 | look · AC-3 | ✅ 👁 |
| AC-4 | look · AC-4 | ✅ 👁 |
| AC-5 | menus · AC-5 | ✅ 👁 |
| AC-6 | menus · AC-6 | ✅ |
| AC-7 | menus · AC-7 | ✅ |
| AC-8 | menus · AC-8 | ✅ |
| AC-9 | menus · AC-9 | ✅ |
| AC-10 | menus · AC-10 | ✅ 👁 |
| AC-11 | menus · AC-11 | ✅ |
| AC-12 | menus · AC-12 | ✅ |
| AC-13 | menus · AC-13 | ✅ |
| AC-14 | menus · AC-14 | ✅ |
| AC-15 | panel · AC-15 | ✅ 👁 |
| AC-16 | panel · AC-16 | ✅ 👁 |
| AC-17 | menus · AC-17; account · AC-21 | ✅ |
| AC-18 | menus · AC-18 | ✅ 👁 |
| AC-19 | look · AC-19 | ✅ 👁 |

- **Checked by eye** in Chrome, over the production build, at 360, 768 and 1440 px: every page with its title, controls of 46 px and nothing past the side, with no request to another address; a name of 200 characters cut in the menus; a toast above the menu of the phone; the pages of a list in one line at 360 px; an anamnesis printed without the menus.
- **The admin pages** were seen by eye only without data; what they list is covered by their own tests.
