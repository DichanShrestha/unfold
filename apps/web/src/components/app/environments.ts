/** Environment names are shared by the rail, the page and the code samples. */
export function labelForEnvironment(kind: string): string {
  switch (kind) {
    case "DEVELOPMENT":
      return "Development";
    case "STAGING":
      return "Staging";
    case "PRODUCTION":
      return "Production";
    default:
      return kind.charAt(0) + kind.slice(1).toLowerCase();
  }
}
