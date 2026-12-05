# IdentityHub design

The design of the proof of concept and the reasoning behind it, one file per review criterion:

| Criterion | File |
|---|---|
| Code architecture | [architecture.md](architecture.md): layout, layers and the rules between them, data model, APIs, tests |
| Frontend craft | [frontend.md](frontend.md): component structure, data loading, state, errors, accessibility |
| Security practices | [security.md](security.md): multi-tenancy, sessions, credentials, API keys, secret masking, secure coding |
| Product thinking | [user-experience.md](user-experience.md): every state the user can meet, the error messages, noisy scanners, the tickets list |
| Scope definition | [scope.md](scope.md): what is supported, what is not, and the assumptions made |
| Architectural knowledge | [design.md](design.md): how each requirement was read, the main choices, the alternatives, and their trade-offs |

Supporting detail: [auth.md](auth.md) covers registration, password hashing and salts, sessions, API keys and how a request finds its workspace. [security.md](security.md) summarizes it.
