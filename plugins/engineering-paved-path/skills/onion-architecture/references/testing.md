# Testing by ring

Onion's payoff is that "business rules can be tested without the UI, Database, Web Server, or
any other external element" (Uncle Bob). Test each ring with the cheapest tool that proves it.
The project's own test conventions win over the file names below.

| Ring | Test type | Setup | File name |
|---|---|---|---|
| Domain | Pure unit | none: call the function | `test/<module>-<topic>.test.ts` |
| Application | Unit with **hand-written fakes** of the ports | in-memory `FakeFindingsRepository`, `FakeUnitOfWork`, fixed `clock` | `test/<module>-service.test.ts` |
| Repository (Drizzle) | Integration against real Postgres | a throwaway database (e.g. testcontainers) | a suffix that lets you run these separately, e.g. `*.it.test.ts` |
| Adapter | Unit on the mapping, with the SDK stubbed at the HTTP/fetch level or by injecting a client | mocks | `test/<tool>-adapter.test.ts` |
| Route / plugin | `app.inject()` with `ContainerOverrides` | mock adapters from `src/adapters/mocks.ts` | `*.test.ts`, or `*.it.test.ts` if it needs the DB |
| Architecture | dependency-cruiser | see [enforcement.md](enforcement.md) | a CI step |

Guidelines:
- **Fakes over mocking libraries for ports.** A fake repository is a `Map` with the port's
  methods. If a port is hard to fake, it is too big ("Don't mock what you don't own": fake
  *your* ports, not Drizzle or Octokit).
- **Also test the real repository**: fakes can hide SQL mistakes, tenancy filters and
  constraint violations (Three Dots). Every repository method with non-trivial SQL gets an
  integration test.
- **Route tests check wiring, not rules**: status codes, the error envelope, schema rejection
  (422), and that the right use case was called. Business cases belong to the domain and
  application tests.
- **Deterministic time**: pass a `clock` instead of `new Date()` in rules you assert on.
- **No real keys or network**: LLM, GitHub and embeddings always come from mocks in unit tests.
