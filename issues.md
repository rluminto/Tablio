# Remaining Work

The local MVP is usable and covered by unit, build, and browser E2E checks. These items are not blockers for running the app locally, but they are the next meaningful improvements before calling it production-ready.

## Product and UX

- Add stronger conflict handling for collaborative edits, such as optimistic locking or clearer presence states when two people edit the same bill at once.
- Add pagination or cursor-based loading on the dashboard before storing a large history of bills.
- Add more inline validation on bill item forms so invalid prices, quantities, and share weights explain the issue next to the field.
- Add richer empty states for filtered dashboard views.

## Receipt OCR

- Show more detailed receipt-processing states, especially when OCR fails or finds no useful line items.
- Add a retry path for failed receipt jobs.
- Add E2E coverage for uploading a real receipt image through LocalStack and verifying OCR suggestions.

## Accessibility

- Audit keyboard navigation across modals, command palette, and bill editing controls.
- Add `aria-current` to active navigation links if missing in the current layout.
- Add field-level `aria-invalid` and helper text for auth and bill forms.

## Production Hardening

- Replace development secrets with production secrets and managed environment variables.
- Add password reset and email verification if this will be used beyond a trusted friend group.
- Decide on a real object storage provider and queue provider for production receipt processing.
- Add deployment-specific monitoring for API errors, worker failures, and slow OCR jobs.
