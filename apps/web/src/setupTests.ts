import "@testing-library/jest-dom";
import { afterAll, beforeAll, vi } from "vitest";

if (typeof globalThis !== "undefined") {
	// Suppress Apollo Client dev-only warnings in tests.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(globalThis as any).__DEV__ = false;
}

const noisyPatterns = ["addTypename", "canonizeResults", "go.apollo.dev/c/err#"];

// React Router v6.22+ future flags warning is noisy in tests; allow-list by substring.
const routerPatterns = ["Future Flag Warning"];

const wrapConsole = (method: "error" | "warn") => {
	const original = console[method];
	return vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
		const first = args[0];
		if (typeof first === "string" && (noisyPatterns.some((p) => first.includes(p)) || routerPatterns.some((p) => first.includes(p)))) {
			return;
		}
		original(...args);
	});
};

let restoreError: { mockRestore: () => void } | undefined;
let restoreWarn: { mockRestore: () => void } | undefined;

beforeAll(() => {
	restoreError = wrapConsole("error");
	restoreWarn = wrapConsole("warn");
});

afterAll(() => {
	restoreError?.mockRestore();
	restoreWarn?.mockRestore();
});
