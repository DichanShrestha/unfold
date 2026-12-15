# @onboarding/ui

Shared shadcn/ui primitives for the dashboard (`apps/web`).

`apps/demo` deliberately does **not** import this package. The demo simulates a
customer application, so it must keep its own visual language and prove that
the dashboard's CSS and the runtime never leak into a customer site.

Only add components here after a real screen needs them.
