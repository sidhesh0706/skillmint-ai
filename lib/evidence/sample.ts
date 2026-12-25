import type { Vault } from "./vault";

export const sampleVault: Vault = {
  version: 1,
  project: {
    name: "Sample / Parcel Ledger",
    url: "https://github.com/",
    commit: "",
    description: "A synthetic parcel tracking project with an API, a status dashboard and automated tests.",
    languages: ["TypeScript"],
    skills: ["TypeScript", "Next.js", "PostgreSQL", "REST APIs", "GitHub Actions", "Automated testing"],
    directories: ["app", "lib", "tests", ".github/workflows"],
    checks: ["app/api/parcels/route.ts", "tests/parcels.test.ts", ".github/workflows/checks.yml"],
    evidence: [
      { id: "sample-readme", title: "Sample README.md", kind: "repository",
        text: "Parcel Ledger tracks parcel status through a Next.js dashboard and REST APIs. PostgreSQL stores parcel status events." },
      { id: "sample-package", title: "Sample package.json", kind: "repository",
        text: "Declared dependencies: Next.js, TypeScript, PostgreSQL and Vitest." },
      { id: "sample-api", title: "Sample app/api/parcels/route.ts", kind: "repository",
        text: "The parcel status endpoint validates status transitions and persists events in PostgreSQL." },
      { id: "sample-ci", title: "Sample .github/workflows/checks.yml", kind: "repository",
        text: "GitHub Actions runs automated testing and type checks." },
    ],
    limitations: ["Synthetic source excerpts. No repository or AI provider was contacted."],
  },
  posting: "Required: TypeScript, React, PostgreSQL and REST APIs.\nPreferred: Docker and CI/CD.",
  contribution: "Implemented parcel status validation in TypeScript and persisted events in PostgreSQL.",
  confirmed: true,
  bullet: "Implemented parcel status validation in TypeScript and persisted events in PostgreSQL; Reduced latency by 47%.",
  selectedIds: ["sample-readme", "sample-package", "sample-api", "sample-ci"],
  asset: "Implemented parcel status validation in TypeScript and persisted events in PostgreSQL.",
  citationIds: [],
};
