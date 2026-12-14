// Secrets of the e2e tests only; the API refuses to start without JWT_SECRET
process.env.JWT_SECRET ??= 'segredo-apenas-dos-testes-e2e-0123456789abcdef'
