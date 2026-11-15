---
name: EthioDeploy deployment controls
description: Limits of the EthioDeploy CLI and dashboard controls relevant to production setup.
---

The EthioDeploy CLI can inspect projects, deploy commits, and set encrypted environment values. It does not expose controls for enabling external database access or attaching custom domains. The CLI may also reject the documented runtime-only environment option; verify its actual capabilities before sending production secrets. Validate an external database secret's format without printing it or raw parser errors; a CLI token is not a PostgreSQL URL.

The published CLI can be run with `pnpm dlx ethiodeploy`; it reads its token from the environment. Use its project and deployment status commands to confirm the connected repository, default branch, and deployed commit. EthioDeploy automatically builds pushes to the default branch, but a build may take several minutes. The CLI does not provide a switch for enabling auto-deploy.

The CLI's local wait can time out while the remote deployment continues building or exporting the image. **Why:** A cold Nix build and image transfer exceeded the shell's five-minute command limit even though the deployment later reached `READY`. **How to apply:** After a deploy command times out, query the deployment list/status for that commit before retrying; avoid creating duplicate builds.

**Why:** The project database's internal hostname was unreachable from the workspace, the CLI rejected the runtime-only flag, and a value entered as an external database URL was not a PostgreSQL URL. CLI v0.2.0 exposes encrypted/sensitive variables but not runtime-only scope; a successful redeploy can still leave a specific variable named in Docker ARG/ENV warnings.

**How to apply:** Before a production cutover, confirm secrets are runtime-only through a supported control, attach the custom domain, and enable external database access before migrating records. After changing secret scope, redeploy and inspect that deployment's build warnings; if a secret name remains, verify that exact variable in the dashboard before calling it protected. Check a database secret's scheme in memory, suppress raw parse errors, and rotate any credential that appears in diagnostics. Do not launch against an empty target when preserving source data is required. For a GitHub push, confirm the CLI shows the matching `READY` deployment before diagnosing a stale live asset; use the dashboard if auto-deploy settings need to be changed.
