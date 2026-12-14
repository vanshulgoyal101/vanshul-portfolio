import { useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toast';
import { parseRuntimeConfig } from '../lib/runtimeConfig';

// Formspree endpoint for the contact form. Override with VITE_CONTACT_ENDPOINT.
const { contactEndpoint: CONTACT_ENDPOINT } = parseRuntimeConfig(import.meta.env);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUBMISSION_TIMEOUT_MS = 15000;

// Submit-time validation: every field is required (whitespace does not count),
// and the email must look like an address. Empty-required errors surface on
// submit; handleChange only live-checks email format so we don't nag mid-typing.
const fieldError = (name, value) => {
  const v = value.trim();
  if (name === 'name') return v ? '' : 'Please enter your name.';
  if (name === 'email')
    return !v
      ? 'Please enter your email address.'
      : EMAIL_RE.test(v) ? '' : 'Please enter a valid email address.';
  if (name === 'message') return v ? '' : 'Please enter a message.';
  return '';
};

export const useContactForm = (initialState = { name: '', email: '', message: '' }) => {
  const { showSuccess, showError } = useToast();
  const [formState, setFormState] = useState(initialState);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const requestRef = useRef(null);

  useEffect(() => () => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
    setFeedback((prev) => prev?.type === 'success' ? null : prev);
    if (name === 'email') {
      const valid = !value.trim() || EMAIL_RE.test(value.trim());
      setErrors((prev) => ({ ...prev, email: valid ? '' : 'Please enter a valid email address.' }));
    } else {
      setErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (requestRef.current) return;
    setFeedback(null);

    const next = {
      name: fieldError('name', formState.name),
      email: fieldError('email', formState.email),
      message: fieldError('message', formState.message),
    };
    setErrors(next);
    const firstInvalid = ['name', 'email', 'message'].find((field) => next[field]);
    if (firstInvalid) {
      // Take keyboard and screen-reader users straight to the first problem.
      e.currentTarget?.elements?.namedItem(firstInvalid)?.focus();
      showError('Not quite ready for launch', 'Please add your name, a valid email, and a message.');
      return;
    }

    const request = new AbortController();
    requestRef.current = request;
    setIsSubmitting(true);
    const submission = Object.fromEntries(Object.entries(formState).map(([key, value]) => [key, value.trim()]));
    const report = (type, title, message) => {
      setFeedback({ type, title, message });
      (type === 'success' ? showSuccess : showError)(title, message);
    };
    const timeout = setTimeout(() => {
      if (requestRef.current !== request) return;
      request.abort();
      requestRef.current = null;
      setIsSubmitting(false);
      report(
        'error',
        'Still waiting for a signal',
        "We couldn't confirm delivery. Your message is still here. Please wait before retrying; it may already have reached my inbox."
      );
    }, SUBMISSION_TIMEOUT_MS);
    request.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });

    try {
      const response = await fetch(CONTACT_ENDPOINT, {
        method: 'POST',
        signal: request.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...submission,
          _replyto: submission.email,
          _subject: `Portfolio Contact: ${submission.name}`,
        }),
      });

      if (request.signal.aborted) return;
      if (response.ok) {
        report(
          'success',
          'Message launched 🚀',
          "It's in orbit and headed for my inbox. I'll get back to you soon!"
        );
        setFormState(initialState);
        setErrors({});
      } else {
        report(
          'error',
          'Houston, we have a problem',
          'Failed to send your message. Your message is still here; please try again later.'
        );
      }
    } catch {
      if (request.signal.aborted) return;
      report(
        'error',
        'Lost signal',
        "We couldn't confirm delivery. Your message is still here. Check your connection before retrying; it may already have been sent."
      );
    } finally {
      clearTimeout(timeout);
      if (requestRef.current === request) {
        requestRef.current = null;
        setIsSubmitting(false);
      }
    }
  };

  return {
    formState,
    isSubmitting,
    errors,
    feedback,
    emailError: errors.email || '',
    handleChange,
    handleSubmit,
  };
};
