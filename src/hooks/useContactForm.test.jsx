import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useContactForm } from './useContactForm';
import { ToastProvider } from '../components/Toast';
import * as toast from '../components/Toast';

const wrapper = ({ children }) => <ToastProvider>{children}</ToastProvider>;

const renderContactForm = (initial) =>
  renderHook(() => useContactForm(initial), { wrapper });

const changeEvent = (name, value) => ({
  preventDefault: vi.fn(),
  target: { name, value },
});

describe('useContactForm', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('unlocks a timed-out form at 15 seconds, preserves the draft and ignores its late response during a retry', async () => {
    vi.useFakeTimers();
    const notices = { showSuccess: vi.fn(), showError: vi.fn() };
    vi.spyOn(toast, 'useToast').mockReturnValue(notices);
    const responses = [];
    global.fetch.mockImplementation(() => new Promise(resolve => responses.push(resolve)));
    const initial = { name: 'Grace', email: 'grace@example.com', message: 'Hi' };
    const { result } = renderContactForm(initial);
    let first;
    act(() => { first = result.current.handleSubmit({ preventDefault: vi.fn() }); });
    const signal = global.fetch.mock.calls[0][1].signal;

    act(() => vi.advanceTimersByTime(14999));
    expect(result.current.isSubmitting).toBe(true);
    expect(notices.showError).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(signal.aborted).toBe(true);
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.formState).toEqual(initial);
    expect(result.current.feedback).toMatchObject({ type: 'error', title: 'Still waiting for a signal' });
    expect(result.current.feedback.message).toContain('may already have reached my inbox');
    expect(global.fetch).toHaveBeenCalledTimes(1);

    let retry;
    act(() => { retry = result.current.handleSubmit({ preventDefault: vi.fn() }); });
    expect(result.current.feedback).toBeNull();
    await act(async () => { responses[0]({ ok: true }); await first; });
    expect(result.current.isSubmitting).toBe(true);
    expect(result.current.formState).toEqual(initial);
    expect(notices.showSuccess).not.toHaveBeenCalled();
    await act(async () => { responses[1]({ ok: true }); await retry; });
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.feedback.type).toBe('success');
    expect(notices.showSuccess).toHaveBeenCalledOnce();
    expect(notices.showError).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    act(() => result.current.handleChange(changeEvent('message', 'A new message')));
    expect(result.current.feedback).toBeNull();
  });

  it('cancels the timeout on unmount without notifying or reviving the form', async () => {
    vi.useFakeTimers();
    const notices = { showSuccess: vi.fn(), showError: vi.fn() };
    vi.spyOn(toast, 'useToast').mockReturnValue(notices);
    let finish;
    global.fetch.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { result, unmount } = renderContactForm({ name: 'Grace', email: 'grace@example.com', message: 'Hi' });
    let pending;
    act(() => { pending = result.current.handleSubmit({ preventDefault: vi.fn() }); });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    act(() => vi.advanceTimersByTime(15000));
    await act(async () => { finish({ ok: true }); await pending; });
    expect(notices.showSuccess).not.toHaveBeenCalled();
    expect(notices.showError).not.toHaveBeenCalled();
  });

  it('initializes with the default empty state', () => {
    const { result } = renderContactForm();
    expect(result.current.formState).toEqual({ name: '', email: '', message: '' });
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.emailError).toBe('');
  });

  it('prevents simultaneous submissions before React can disable the form', async () => {
    let finish;
    global.fetch.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { result } = renderContactForm({ name: 'Grace', email: 'grace@example.com', message: 'Hi' });
    let pending;
    act(() => {
      pending = result.current.handleSubmit({ preventDefault: vi.fn() });
      result.current.handleSubmit({ preventDefault: vi.fn() });
    });
    expect(global.fetch).toHaveBeenCalledOnce();
    await act(async () => { finish({ ok: true }); await pending; });
    expect(result.current.isSubmitting).toBe(false);
  });

  it.each([true, false])('aborts on unmount and suppresses late completion (success=%s)', async (succeeds) => {
    const notices = { showSuccess: vi.fn(), showError: vi.fn() };
    vi.spyOn(toast, 'useToast').mockReturnValue(notices);
    let finish;
    global.fetch.mockImplementation(() => new Promise((resolve, reject) => {
      finish = () => succeeds ? resolve({ ok: true }) : reject(new Error('aborted'));
    }));
    const { result, unmount } = renderContactForm({ name: 'Grace', email: 'grace@example.com', message: 'Hi' });
    let pending;
    act(() => { pending = result.current.handleSubmit({ preventDefault: vi.fn() }); });
    const signal = global.fetch.mock.calls[0][1].signal;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => { finish(); await pending; });
    expect(notices.showSuccess).not.toHaveBeenCalled();
    expect(notices.showError).not.toHaveBeenCalled();
  });

  it('submits the same trimmed email that validation accepts', async () => {
    global.fetch.mockResolvedValue({ ok: true });
    const { result } = renderContactForm({ name: ' Grace ', email: '', message: ' Hi ' });
    act(() => result.current.handleChange(changeEvent('email', ' grace@example.com ')));
    expect(result.current.emailError).toBe('');
    await act(async () => result.current.handleSubmit({ preventDefault: vi.fn() }));
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toMatchObject({
      name: 'Grace', email: 'grace@example.com', message: 'Hi', _replyto: 'grace@example.com',
    });
  });

  it('accepts a custom initial state', () => {
    const initial = { name: 'Ada', email: 'ada@example.com', message: 'Hi' };
    const { result } = renderContactForm(initial);
    expect(result.current.formState).toEqual(initial);
  });

  it('updates a field on change', () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('name', 'Grace')));
    expect(result.current.formState.name).toBe('Grace');
  });

  it('flags an invalid email', () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('email', 'not-an-email')));
    expect(result.current.emailError).toBe('Please enter a valid email address.');
  });

  it('clears the email error for a valid email', () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('email', 'bad')));
    expect(result.current.emailError).not.toBe('');
    act(() => result.current.handleChange(changeEvent('email', 'good@example.com')));
    expect(result.current.emailError).toBe('');
  });

  it('does not flag an empty email as invalid', () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('email', '')));
    expect(result.current.emailError).toBe('');
  });

  it('rejects emails without a domain', () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('email', 'user@domain')));
    expect(result.current.emailError).toBe('Please enter a valid email address.');
  });

  it('does not submit when there is an email error', async () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('email', 'invalid')));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('submits successfully and resets the form', async () => {
    global.fetch.mockResolvedValueOnce({ ok: true });
    const { result } = renderContactForm();

    act(() => result.current.handleChange(changeEvent('name', 'Grace')));
    act(() => result.current.handleChange(changeEvent('email', 'grace@example.com')));
    act(() => result.current.handleChange(changeEvent('message', 'Hello there')));

    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });

    expect(global.fetch).toHaveBeenCalledOnce();
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('formspree.io');
    expect(options.method).toBe('POST');
    expect(options.headers.Accept).toBe('application/json');
    const body = JSON.parse(options.body);
    expect(body.email).toBe('grace@example.com');
    expect(body._replyto).toBe('grace@example.com');
    expect(body._subject).toContain('Grace');

    await waitFor(() => {
      expect(result.current.formState).toEqual({ name: '', email: '', message: '' });
    });
  });

  it('does not reset the form on a failed (non-ok) response', async () => {
    global.fetch.mockResolvedValueOnce({ ok: false });
    const { result } = renderContactForm();

    act(() => result.current.handleChange(changeEvent('name', 'Grace')));
    act(() => result.current.handleChange(changeEvent('email', 'grace@example.com')));
    act(() => result.current.handleChange(changeEvent('message', 'Hello there')));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });

    expect(global.fetch).toHaveBeenCalledOnce();
    expect(result.current.formState.name).toBe('Grace');
    expect(result.current.feedback).toMatchObject({ type: 'error', title: 'Houston, we have a problem' });
  });

  it('handles a network error without throwing', async () => {
    global.fetch.mockRejectedValueOnce(new Error('network down'));
    const { result } = renderContactForm();

    act(() => result.current.handleChange(changeEvent('name', 'Grace')));
    act(() => result.current.handleChange(changeEvent('email', 'grace@example.com')));
    act(() => result.current.handleChange(changeEvent('message', 'Hi')));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });

    expect(global.fetch).toHaveBeenCalledOnce();
    expect(result.current.isSubmitting).toBe(false);
  });

  it('calls preventDefault on submit', async () => {
    global.fetch.mockResolvedValueOnce({ ok: true });
    const { result } = renderContactForm();
    const preventDefault = vi.fn();
    await act(async () => {
      await result.current.handleSubmit({ preventDefault });
    });
    expect(preventDefault).toHaveBeenCalled();
  });

  it('resets isSubmitting to false after success', async () => {
    global.fetch.mockResolvedValueOnce({ ok: true });
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('name', 'Grace')));
    act(() => result.current.handleChange(changeEvent('email', 'grace@example.com')));
    act(() => result.current.handleChange(changeEvent('message', 'Hi there')));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });
    expect(result.current.isSubmitting).toBe(false);
  });

  it('blocks submit and flags every empty required field', async () => {
    const { result } = renderContactForm();
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.current.errors.name).toBeTruthy();
    expect(result.current.errors.email).toBeTruthy();
    expect(result.current.errors.message).toBeTruthy();
  });

  it('treats whitespace-only fields as empty', async () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('name', '   ')));
    act(() => result.current.handleChange(changeEvent('email', 'grace@example.com')));
    act(() => result.current.handleChange(changeEvent('message', '   ')));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.current.errors.name).toBeTruthy();
    expect(result.current.errors.message).toBeTruthy();
  });

  it('clears a required-field error as soon as that field is edited', async () => {
    const { result } = renderContactForm();
    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() });
    });
    act(() => result.current.handleChange(changeEvent('name', 'G')));
    expect(result.current.errors.name).toBe('');
    expect(result.current.errors.message).toBe('Please enter a message.');
  });

  it('exposes emailError as an alias of errors.email', () => {
    const { result } = renderContactForm();
    act(() => result.current.handleChange(changeEvent('email', 'bad')));
    expect(result.current.emailError).toBe(result.current.errors.email);
    expect(result.current.emailError).toBe('Please enter a valid email address.');
  });
});
