import '@testing-library/jest-dom/vitest';

// jsdom does not implement scrolling; the router scrolls to the top after each navigation.
if (typeof window !== 'undefined') {
  window.scrollTo = (): void => undefined;
}
