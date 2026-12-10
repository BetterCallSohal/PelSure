/**
 * src/components/FieldError.jsx — Inline error display component
 * Shows validation error messages below form fields
 */

export function FieldError({ error }) {
  if (!error) return null;
  return (
    <p className="text-xs mt-1 text-destructive">
      {error}
    </p>
  );
}
