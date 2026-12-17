# Platform admin

How to give and take away the access of a platform admin (SPEC-014). It is done only in the database: no screen, route or command does it. The e2e tests of `apps/api` run the statements below as they are written here.

A platform admin has no account and never reaches patient or clinical data (ADR-023). A psychologist who also runs the platform uses another e-mail for it: do not turn her user into an admin, because she would no longer reach her own patients.

## Open the database

Locally, with the containers up:

```bash
docker compose exec postgres psql -U favo -d favo
```

In production, the way comes with the deploy, still to be decided.

## Create an admin

Change the e-mail and the name. The e-mail is stored in lowercase, which is how the sign-in looks for it.

```sql
INSERT INTO users (id, name, email, platform_admin, updated_at)
VALUES (gen_random_uuid(), 'Nome da pessoa', lower('admin@exemplo.com'), true, now());
```

The person has no password yet. They open "Esqueci minha senha" on the sign-in screen, ask for the link with that e-mail and create one, which also confirms the e-mail. If the database answers that the e-mail already exists, it belongs to another user: use another one.

## Take the access away

```sql
UPDATE users SET active = false, updated_at = now()
WHERE email = lower('admin@exemplo.com') AND platform_admin;
```

It works at once: the sign-in refuses them and the admin routes stop answering. `UPDATE 0` means that no admin has that e-mail. To give the access back, run it with `active = true`; the password is still the same.
