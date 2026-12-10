/**
 * src/utils/validate.js — Centralized validation utility for PelSure forms
 * Provides strict required field validation with custom error messages
 */

/**
 * Validates form data against validation rules
 * @param {Object} rules - Validation rules object { fieldName: { required, label, message, minLength, pattern, patternMessage } }
 * @param {Object} data - Form data to validate
 * @returns {Object} - Errors object { fieldName: "error message" } or {} if valid
 */
export function validateFields(rules, data) {
  const errors = {};

  for (const [field, rule] of Object.entries(rules)) {
    const value = data[field];

    // Check if field is empty
    const isEmpty =
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0);

    // Required field validation
    if (rule.required && isEmpty) {
      errors[field] = rule.message ?? `${rule.label ?? field} is required`;
      continue;
    }

    // Skip further validation if field is empty and not required
    if (isEmpty) {
      continue;
    }

    // Minimum length validation
    if (rule.minLength && String(value).length < rule.minLength) {
      errors[field] = `${rule.label} must be at least ${rule.minLength} characters`;
    }

    // Pattern validation (regex)
    if (rule.pattern && !rule.pattern.test(String(value))) {
      errors[field] = rule.patternMessage ?? `${rule.label} format is invalid`;
    }

    // Custom validator function
    if (rule.validate) {
      const customError = rule.validate(value, data);
      if (customError) {
        errors[field] = customError;
      }
    }
  }

  return errors;
}

/**
 * Checks if validation errors object is empty (all fields valid)
 * @param {Object} errors - Errors object from validateFields()
 * @returns {boolean} - True if no errors, false otherwise
 */
export function isValid(errors) {
  return Object.keys(errors).length === 0;
}

/**
 * Gets the first field with an error
 * @param {Object} errors - Errors object from validateFields()
 * @returns {string|null} - First field name with error, or null
 */
export function getFirstErrorField(errors) {
  const fields = Object.keys(errors);
  return fields.length > 0 ? fields[0] : null;
}

/**
 * Scrolls to the first field with an error
 * @param {string} fieldName - Field name to scroll to
 * @param {Object} options - Scroll options (behavior, block)
 */
export function scrollToFirstError(fieldName, options = { behavior: "smooth", block: "center" }) {
  if (!fieldName) return;
  const element = document.querySelector(`[data-field="${fieldName}"]`);
  if (element) {
    element.scrollIntoView(options);
    element.focus?.();
  }
}
