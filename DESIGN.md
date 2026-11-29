# Tablio

**Split bills. Stay for dessert.**

Tablio helps people split real shared expenses by item and understand exactly who owes whom. The public site feels like a dinner invitation. The workspace uses the plain language and aligned amounts of an itemized receipt.

## Visual system

- The semantic palette lives in `apps/web/src/styles/tokens.css`. Use warm paper and cream surfaces, espresso ink, and warm 1 px dividers. Vermilion belongs to primary actions, focus rings, and the selected navigation item. Use muted, labeled success, warning, and error states.
- Instrument Serif sets the wordmark and headings. DM Sans sets body copy and controls. JetBrains Mono is reserved for amounts and other numeric values that need alignment. Self-host all three and use tabular numerals.
- Use a 4/8 px spacing scale, left-aligned sections, restrained corners, and one clear primary action per work area. Floating layers may use a shallow shadow.
- Use regular Phosphor icons at 16 px in controls and 20 px in navigation. Use fill for the current destination and text labels where an icon alone could be ambiguous.

## Product patterns

- The landing page pairs one generated dinner photograph with a legible HTML receipt for the seeded Dinner at Juniper bill. Keep the action and the sample total ahead of the photo on mobile.
- Use ruled bill, member, and transfer rows. Keep amounts aligned in their own columns and provide room for names to wrap.
- In receipt review, show printed total, calculated total, and difference beside the editable amount. In settlement, put transfers before reconciliation and totals.
- Keep native controls where appropriate and use Radix for custom dialogs. Provide a 2 px focus-visible outline with 2 px offset, layout-matched loading states, actionable empty states, specific inline errors, and reduced-motion support.
