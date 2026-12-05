/** No space, `@`, `?`, `#` or `%` around a single `@`: they would break a `mailto:` link. */
const SHAPE = /^[^\s@?#%]+@[^\s@?#%]+$/;

/** Loose check of an e-mail address (the form `x@y`): the mail client has the last word. */
export const EmailAddress = {
  isValid(address: string): boolean {
    return SHAPE.test(address);
  },
};
