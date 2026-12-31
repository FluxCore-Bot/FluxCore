import "@testing-library/jest-dom";

// One second is too short for a page's first render when all suites run at
// once. Waiting ends as soon as the condition holds, so tests that pass are
// no slower. Server tests have no document and need none of this.
if (typeof document !== "undefined") {
  const { configure } = await import("@testing-library/react");
  configure({ asyncUtilTimeout: 4000 });
}
