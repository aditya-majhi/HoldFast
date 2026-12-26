# Holdfast · AI Working Notes

> A concise record of the planning questions, design decisions, and review prompts that shaped Holdfast.

_I used ChatGPT to work through the assignment, challenge design decisions, and review test results. I used Codex in VS Code to implement changes in the repository. The prompts quoted below retain their original wording._

**Models used:** Pending verification against Codex session metadata and the ChatGPT conversation.

---

## The question that shaped the architecture

### Original prompt

> How will this work if we don't have any other server and the only one we have is down (given situation)?

### Decision

I had read “without setting up a server” as a constraint on the entire system. Once I separated the evaluator’s setup from Riya’s outage, I decided to give Holdfast its own ingestion URL and include two controllable receivers in the demo. The provider sends events to Holdfast first, so it can store them while Riya’s application is offline.

## An AI mistake I caught

### Original prompt

> Why this is taking 23 seconds while testing?

### Review finding

One run of the AI-generated burst test reported PASS with 100 accepted events, zero missing events, and a duration of 21,282 ms. Reviewing the script showed that the timer ran until the last response was read, while the pass condition checked counts and ignored timing. I asked for separate measurements of request dispatch, acknowledgement, and verification so I could tell whether the client sent the burst within ten seconds and how long Holdfast took to respond.

## A prompt that needed a rewrite

### First attempt

> Is the batch push added?

### Revision

> No, I mean when Riya tries to manually retry, there should be a bulk retry, right. Do we have that?

### Why the rewrite mattered

“Batch push” left it unclear whether I meant sending sample events, draining a queue, or recovering failed deliveries. Naming Riya’s action made the acceptance check concrete. If Orders already received a payment and Analytics failed, bulk replay should send that payment only to Analytics.

## Where I disagreed with the AI

### Original prompt

> If we need to configure the env everytime the evaluators change the destination, then this won't be a good part. So, we need to make this dynamic, what do you think?

### Decision

The AI suggested limiting the anonymous demo to built-in receivers. I wanted an evaluator to be able to start with those receivers and later try an endpoint they controlled without asking me to redeploy. I chose runtime configuration for public HTTPS destinations and kept server-side validation, accepting the extra work of checking outbound requests.

## A design decision I changed after using the dashboard

### Original prompt

> In the needs attention let's show how many actually failed to reach.

### Decision

I tested the meaning of the headline number with an example. If 60 events fail at both destinations and three fail at one, there are 123 failed deliveries across 63 original events. I chose 63 for the Overview so Riya can see how many events need attention, then inspect the destination failures for each one.

## Rules and agent setup

### Original prompt

> Great, now tell me how can I build a good UI with codex, because the dashboard or the UI shouldn't look like AI slop.

### Working approach

I used the repository’s `AGENTS.md` to keep Codex focused on the current phase, preserve existing work, and test failure paths with controlled receivers. It also asks for observed results and outstanding risks after each phase, which was especially useful when reviewing the burst test. For the dashboard, I used a concrete failure scenario to judge whether the generated UI made the next action clear.

## Development history

I built the initial implementation before initializing Git. The session exports capture the earlier decisions and iterations that the Git history cannot show.

## Paxel report

I attempted to generate a project-specific Paxel report using
Docker and WSL. Paxel detected all three Codex JSONL files but
reported zero discoverable projects and zero analyzable sessions.

After troubleshooting the session discovery issue, I decided
to use the raw-session submission option permitted by the
assignment.

The original Codex development history, with sensitive
information redacted, is included under `ai/sessions/codex/`.
The sessions preserve my prompts, implementation iterations,
debugging exchanges and decisions throughout development.
