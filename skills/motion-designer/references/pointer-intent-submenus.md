# Pointer-intent submenus

A pointer moving diagonally from a menu item into its open flyout can cross a neighboring row. Switching immediately causes flicker; delaying every switch makes ordinary navigation needlessly slow. This recipe defers only an ambiguous mouse hover.

## Run the comparison

From the pinned Phenotype checkout, run `npm ci` and `npm run demo:pointer-intent`. Open http://127.0.0.1:4173. The three local React 18 demos compare immediate hover, a fixed 250 ms switch delay, and pointer intent. No CDN, external request, or extra MCP tool is required. Select either opening direction. On each card, open Commands, hover Design, and move diagonally down toward Spacing, crossing Build. Then pause on Build, turn away from the flyout, or enter with a deliberate vertical movement.

The reusable geometry and lifecycle controller are in [intent.ts](../../../examples/pointer-intent/intent.ts). [demo.tsx](../../../examples/pointer-intent/demo.tsx) demonstrates integration; it is an educational example, not a replacement for a maintained menu primitive.

## Algorithm and defaults

- Keep up to five distinct, recent mouse samples (120 ms window); duplicate stationary coordinates are not new movement.
- Derive the facing edge from the actual parent/flyout rectangles. Project movement onto that edge; defer only if the pointer is moving toward it and the projected crossing is within the flyout's vertical bounds (8 px tolerance). Stacked/overlapping panels receive no deferral.
- On an ambiguous sibling entry, recheck every 50 ms. A pause, reversal, expired sample, or 250 ms safety cap commits the pending sibling. A new row supersedes the old candidate.
- Cancel on leaving the candidate, entering the open flyout, leaving the cluster, dismissal, switching input modality, or unmount. Do not delay ordinary click/tap, keyboard navigation, focus, or Escape.
- Measure actual layout, including flipped placement; do not assume left-to-right geometry. Tune sample window and thresholds with real device testing. The defaults are illustrative, not universal.

## Accessibility boundary

Use pointer intent only for an existing menu's mouse-hover opening behavior. Keep the menu primitive in charge of ARIA, keyboard navigation, focus return, selection, dismissal, and collision/placement. The comparison uses a menu button with nested command menus, semantic roles, visible focus, arrow keys, Home/End, Enter/Space, and Escape; keyboard open/close follows the WAI-ARIA APG irrespective of visual placement. Touch uses direct activation, never hover. Navigation links may be better served by disclosure controls; do not add menu roles merely to obtain this visual effect. The recipe adds no animation, no invisible pointer-blocking overlay, and no keyboard delay. Validate with the actual supported assistive technologies before adopting a production primitive.

## Verification

`npm test` includes deterministic geometry, pause/recheck and cancellation tests. Run `npm run test:pointer-intent:browser` with locally installed sandbox-capable Google Chrome/Chromium (`CHROME_PATH` can select its executable). CI runs the real browser suite: both opening directions, diagonal crossing, pause, cancellation, keyboard navigation/focus return, touch, and the comparison modes. A browser sandbox failure is a test environment failure, not a reason to disable isolation.

References: [Ariakit pointer-intent example](https://www.instagram.com/reel/DgdtYwuCZlV/) (inspiration; not a source code dependency), [WAI-ARIA APG Menu and Menubar Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/).
