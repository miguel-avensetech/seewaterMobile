import { useState } from 'react';
import { ApiError } from '../api/client';

/**
 * Small form helper: values, field errors (client validation + server field
 * errors), a form-level error and a submitting flag.
 */
export function useForm(initial, { validate, onSubmit }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (name) => (text) => {
    setValues((v) => ({ ...v, [name]: text }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };

  async function submit() {
    setFormError(null);
    const found = Object.fromEntries(Object.entries(validate?.(values) ?? {}).filter(([, v]) => v));
    setErrors(found);
    if (Object.keys(found).length) return false;
    setSubmitting(true);
    try {
      await onSubmit(values);
      return true;
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      else setFormError(err.message || 'Something went wrong.');
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { values, setValues, set, errors, setErrors, formError, setFormError, submitting, submit };
}

export const rules = {
  required: (v, label) => (!v || !String(v).trim() ? `${label} is required` : null),
  email: (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? 'Enter a valid email address' : null),
  password: (v) => (!v ? 'Password is required' : v.length < 8 ? 'Use at least 8 characters' : !/[A-Za-z]/.test(v) || !/\d/.test(v) ? 'Include letters and numbers' : null),
  phone: (v) => (v && !/^[+\d][\d\s-]{6,19}$/.test(v.trim()) ? 'Enter a valid phone number' : null),
};
