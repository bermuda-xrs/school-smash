import { origin } from "@origin/ci";

origin({
  on: {
    pull_request: true,
    push: { branches: ["main"] },
  },
  jobs: {
    check: {
      image: "node:22",
      egress: { allow: ["registry.npmjs.org"] },
      steps: [
        "npm ci",
        "npm run lint",
        "npm run typecheck",
        "npm test",
        "npm run build",
      ],
    },
  },
});
