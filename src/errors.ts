import { Cause, Data, type Exit } from "effect";

export class ControllerError extends Data.TaggedError("ControllerError")<{
  readonly message: string;
}> {}

export class CleanupError extends Data.TaggedError("CleanupError")<{
  readonly message: string;
  readonly failures: readonly string[];
}> {}

export class SidepulseCommandError extends Data.TaggedError(
  "SidepulseCommandError",
)<{
  readonly command: string;
  readonly exitCode?: number | undefined;
  readonly timedOut?: boolean | undefined;
  readonly stderr?: string | undefined;
  readonly message: string;
}> {}

export class PowerReportError extends Data.TaggedError("PowerReportError")<{
  readonly message: string;
}> {}

export class T3TransientError extends Data.TaggedError("T3TransientError")<{
  readonly message: string;
}> {}

export class T3ProtocolError extends Data.TaggedError("T3ProtocolError")<{
  readonly message: string;
}> {}

export class T3ConfigError extends Data.TaggedError("T3ConfigError")<{
  readonly message: string;
}> {}

export function reportExitFailure<A, E>(
  exit: Exit.Exit<A, E>,
  fallback = "Controller stopped unexpectedly",
): boolean {
  if (exit._tag !== "Failure") return false;
  const failure = Cause.findErrorOption(exit.cause);
  if (failure._tag === "Some" && failure.value instanceof Error) {
    console.error(failure.value.message);
    return true;
  }
  const defect = Cause.findDefect(exit.cause);
  if (defect._tag === "Success") {
    const value = defect.success;
    const label =
      value instanceof Error && value.name ? value.name : "unexpected defect";
    console.error(`${fallback} (${label})`);
    return true;
  }
  console.error(fallback);
  return true;
}
