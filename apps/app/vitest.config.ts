import { project } from "vibestack/testing/vitest";

export default project({ root: import.meta.dirname, tests: ["test/**/*.test.{ts,tsx,vibe}"] });
