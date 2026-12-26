# Holdfast • Working agreement

Read brief/BRIEF.md, SPEC.md, DESIGN.md, FLOWS.md and TESTS.md before changing the product. The original take-home and Aditya's decisions take priority. START.md is the operator's guide. Run only the phase requested. Inspect existing files first. Preserve user work. Keep the starter brief separate from the eventual submission docs.

- Keep the total effort near 10–12 hours including planning already done. Track remaining time with the developer. Choose a working vertical slice first. Cut incidental scope early.
- Build the gateway logic yourself. General databases, libraries and runners are fine. No existing webhook platform as a backend. Use invented data only.
- Keep APIs, scheduling, delivery and UI logically separate in one small codebase. Prefer the existing package manager. Avoid broad rewrites and unnecessary dependencies. Maintain a lockfile.
- Never expose secrets in prompts, logs, screenshots or commits. Never inspect unrelated local AI sessions. Keep unsanitized exports outside this repository. Do not run Paxel, upload sessions, push, publish, or change cloud accounts without the owner's direction.
- Use the available frontend-design skill for UI work if installed. Follow the product-specific design constraints. Inspect rendered desktop and mobile screens, including keyboard behavior. Report unavailable tooling truthfully.
- Test failure paths. Use controlled receivers in tests. Do not send requests to unrelated third-party systems. Do not claim guarantees, test results or deployments without evidence.
- End each phase with changes, commands and observed outcomes, outstanding risks, one proposed commit message and the next milestone. Keep genuine milestones. Never manufacture AI mistakes, commit history, personal reflections or metrics.
