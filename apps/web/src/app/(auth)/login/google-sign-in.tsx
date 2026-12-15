"use client";

import { useActionState } from "react";
import { Button } from "@onboarding/ui/components/button";
import { signInWithGoogle } from "./actions";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-4 shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}

export function GoogleSignIn({ initialError }: { initialError?: string }) {
  const [state, formAction, pending] = useActionState(signInWithGoogle, {
    error: initialError,
  });

  return (
    <form action={formAction} className="mt-6">
      <Button
        type="submit"
        variant="outline"
        size="lg"
        className="h-11 w-full gap-2.5 text-[13px] font-medium"
        disabled={pending}
      >
        {pending ? "Opening Google…" : (
          <>
            <GoogleMark />
            Continue with Google
          </>
        )}
      </Button>

      {state.error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[12px] leading-relaxed text-destructive"
        >
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
