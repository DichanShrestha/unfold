import type {
  PickerSelection,
  PickerStepSummary,
} from "@onboarding/schemas";

/**
 * The picker talks to the dashboard's public picker API, not to `window.opener`.
 * The session id is a short-lived bearer capability, so no dashboard cookie is
 * needed (and CORS stays simple: `credentials: "omit"`).
 */

export type PickerSessionInfo = {
  sessionId: string;
  projectId: string;
  projectName: string;
  environmentKind: string;
  flowId: string;
  flowName: string;
  dashboardOrigin: string;
  expiresAt: string;
  steps: PickerStepSummary[];
};

export type PickerSubmitResult = {
  stepPosition: number;
  projectId: string;
  flowName: string;
  step: PickerStepSummary;
};

export type PickerUndoResult = {
  removedId: string;
  projectId: string;
  flowName: string;
  steps: PickerStepSummary[];
};

type ErrorBody = { error?: string };

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ErrorBody;
    return body.error ?? `Request failed with ${response.status}.`;
  } catch {
    return `Request failed with ${response.status}.`;
  }
}

export async function fetchPickerSession(
  dashboardOrigin: string,
  sessionId: string,
): Promise<PickerSessionInfo> {
  const response = await fetch(
    `${dashboardOrigin}/api/picker/sessions/${encodeURIComponent(sessionId)}`,
    { credentials: "omit", headers: { accept: "application/json" } },
  );

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return (await response.json()) as PickerSessionInfo;
}

export async function submitPickerSelection(
  dashboardOrigin: string,
  sessionId: string,
  selection: PickerSelection,
): Promise<PickerSubmitResult> {
  const response = await fetch(
    `${dashboardOrigin}/api/picker/sessions/${encodeURIComponent(sessionId)}/selection`,
    {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(selection),
    },
  );

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return (await response.json()) as PickerSubmitResult;
}

export async function removePickerSelection(
  dashboardOrigin: string,
  sessionId: string,
  stepId: string,
): Promise<PickerUndoResult> {
  const endpoint = new URL(
    `/api/picker/sessions/${encodeURIComponent(sessionId)}/selection`,
    dashboardOrigin,
  );
  endpoint.searchParams.set("stepId", stepId);

  const response = await fetch(endpoint, {
    method: "DELETE",
    credentials: "omit",
    headers: { accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return (await response.json()) as PickerUndoResult;
}
