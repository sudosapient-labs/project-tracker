// @ts-check
/* What an email address and a password must look like, for the forms and the server alike. */
export const EMAIL_RE = /^\S+@\S+\.\S+$/;
/** @param {string} p */
export const strongPassword = p => p.length >= 10 && /[0-9\W]/.test(p);
export const PASSWORD_HINT = 'Use at least 10 characters, including a number or symbol';
