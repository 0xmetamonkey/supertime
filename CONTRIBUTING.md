# Contributing to Supertime

Thanks for taking the time. This project is open source and for-profit; contributions are judged on
whether they make the protocol or product better, not on who wrote them.

## Before you start

- Open an issue for anything larger than a bug fix or a documentation correction, so the approach
  can be agreed before you spend time on it.
- Never commit secrets. `.env.local`, `research_docs/monkey-keys.secret.json`, and any generated
  credentials are ignored on purpose. If you think you have found a leaked secret, follow
  [SECURITY.md](SECURITY.md) instead of opening a public issue.
- Do not add dependencies that are incompatible with the MIT license, and do not copy code from
  projects with incompatible terms.

## Workflow

1. Branch from `master` using a descriptive name, for example `feat/st-id-attestations` or
   `fix/resolver-checksum`.
2. Keep commits focused and use the existing style: `feat(protocol): ...`, `fix(treasury): ...`,
   `docs(protocol): ...`.
3. Run the checks that apply to your change:

   ```bash
   npm run lint
   npx tsc --noEmit
   npx tsx scripts/test-protocol.ts
   npm run treasury:update        # if you touched the treasury reader
   ```

4. Describe what changed and how you verified it in the pull request. Screenshots help for UI work.

## Protocol changes

Changes to `app/lib/protocol/` or `docs/protocol/` are protocol changes, not ordinary app changes.
They must:

- preserve the permanent UID contract (`st_uid_...` is never reissued or reused);
- preserve the zero-substitution guarantee in the resolver;
- keep wallet ownership non-custodial (signatures only, never private keys);
- come with tests in `scripts/test-protocol.ts` or a new test file;
- update the relevant document in `docs/protocol/`.

If a change would break an existing identity or a previously resolved name, open an issue first and
describe the migration path.

## Code style

- TypeScript strict mode; avoid `any` in new code.
- Follow the surrounding file's conventions rather than reformatting unrelated code.
- Keep server-only secrets in route handlers or server modules, never in client components.
- Prefer small, readable functions over clever abstractions.

## Review

Maintainers review for correctness, security, and fit with the protocol guarantees. A change can be
declined even if it works, if it weakens self-custody, the open-source terms, or the zero-substitution
rule. That is not a comment on the contributor.

## License

By contributing you agree that your contribution is licensed under the MIT license in
[LICENSE](LICENSE).
