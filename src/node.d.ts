// The few Node built-ins the worker uses. Orca runs the worker in Node; these keep tsc working without @types/node.
declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: readonly string[],
    options: { cwd?: string; timeout?: number; maxBuffer?: number },
    callback: (error: (Error & { code?: string; killed?: boolean }) | null, stdout: string, stderr: string) => void
  ): unknown
}
declare module 'node:os' {
  export function homedir(): string
  export function tmpdir(): string
}
declare module 'node:path' {
  export function join(...parts: string[]): string
}
