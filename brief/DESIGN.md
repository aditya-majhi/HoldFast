# Visual direction • A calm incident desk

In five seconds Riya should identify the affected destination, count the deliveries that need intervention and see the next action. Start with a real outage, then design the quiet state.

## First concept to render

At desktop width use the Holdfast wordmark and four horizontal navigation links. Put “Try a failure” in easy reach. Use a centered content area around 1120px. Begin with a small timestamp and live status text, then a plain sentence such as “Order API is unavailable”. Below it put “148 deliveries stored · Next retry in 12 seconds”. Align “View incident” on the right. Use one narrow amber edge to signal automatic recovery. Reserve red for intervention. Use divisions and aligned columns to organize data.

Follow with a destination table showing endpoint name, backlog, last result and last attempt. Then show recent activity with event type, short ID, source, delivery rollup and time. Avoid four KPI tiles, decorative charts, noisy colors and empty panels. If an element does not change an operational decision, remove it. Incident detail uses the same summary with a recovery breakdown and timeline.

On mobile, show cause, count and primary action before secondary details. Stack rows with event name and status first. Use full-screen inspectors with Back, reachable actions, comfortable touch targets and no page-wide horizontal scroll. Keep long JSON inside its own scrollable region.

## Initial tokens to refine after rendering

- Canvas #F8F9FA, surface #FFFFFF, text #18181B, secondary #52525B, rules #E4E4E7, action #1D4ED8. Use accessible stronger boundaries for interactive fields.
- Success #15803D, retry #B45309, attention #B91C1C. Pair with labels or icons. Never rely on color alone.
- Geist Sans or a well-tuned system stack for UI, monospace for IDs, HTTP and payloads. Tabular numbers. 26/32 heading, 16/24 sections, 14/20 body. Preserve legibility.
- 4px spacing units, 32px desktop and 16px phone gutters, 44–48px desktop rows, 6–8px radii. Use Lucide icons where they clarify actions.
- Subtle focus, hover and selected states. Honor reduced motion. Keep focus stable during polling and announce important changes without reading every update.

## Copy and states

- Empty: “Waiting for your first event” with Copy URL and Send sample.
- Healthy: “All destinations are responding.” Show only when supported by recent results. Otherwise say “No deliveries yet” or show the last observed time.
- Retry: “Orders returned 503. We'll try again in 12 seconds.”
- Needs attention: “12 deliveries exhausted retries. Review the response before replaying.”
- Unknown: “No response within 5 seconds. The app may have processed this event.”
- Stale data: preserve results with the last updated time, an error and Retry.
- Confirm replay with eligible count, successful exclusions, destination and duplicate risk. Explain empty selections.

Prototype with clearly marked local fixtures only. Capture first and revised screenshots at 1440×900 and 390×844. Explain specific changes and their effects. No fake production controls or data. Do not copy competitor branding.
