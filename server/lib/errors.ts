export type ErrorKind = "expected" | "unexpected";

export class AppError extends Error {
  readonly kind: ErrorKind;
  readonly userMessage: string;
  readonly detail?: string;

  constructor(kind: ErrorKind, userMessage: string, detail?: string) {
    super(userMessage);
    this.name = "AppError";
    this.kind = kind;
    this.userMessage = userMessage;
    this.detail = detail;
  }
}

export const expectedError = (userMessage: string, detail?: string): AppError =>
  new AppError("expected", userMessage, detail);

export const unexpectedError = (detail: string): AppError =>
  new AppError(
    "unexpected",
    "An unexpected problem occurred. Please try again or contact support.",
    detail,
  );

export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
  return new AppError(
    "unexpected",
    "An unexpected problem occurred. Please try again or contact support.",
    detail,
  );
}
