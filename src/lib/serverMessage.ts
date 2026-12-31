// The server answers in English. These are the sentences a shopper can meet
// in their account, and the key under `serverMessages` that says the same in
// their language. serverMessage.test.ts fails when the server's wording changes.
export const SERVER_MESSAGES: Record<string, string> = {
  'Too many attempts. Please wait a few minutes and try again.': 'tooMany',
  'Too many attempts. Please wait a while and try again.': 'tooMany',
  'Accounts are not available yet.': 'accountsClosed',
  'Email and a password of at least 8 characters are required.': 'passwordShort',
  'An account with that email already exists — try logging in instead.': 'accountExists',
  'Could not send a verification email. Please try again.': 'emailNotSent',
  'No account found for that email.': 'noAccount',
  'This code has expired. Request a new one.': 'codeExpired',
  'Too many incorrect attempts. Request a new code.': 'codeLocked',
  'That code is incorrect.': 'codeWrong',
  'This account is already verified.': 'alreadyVerified',
  'Please wait a moment before requesting another code.': 'waitForCode',
  'Invalid email or password.': 'loginWrong',
  'Age must be a whole number between 1 and 120.': 'ageWrong',
  'This order has already been paid or is no longer payable.': 'orderClosed',
  'This order is outdated — please add these items to your cart again to check out.': 'orderOutdated',
  'This order has already been paid — refresh your order history in a moment.': 'orderPaid',
}

export function serverMessage(t: (key: string) => string, text: unknown): string {
  const key = (typeof text === 'string' && new Map(Object.entries(SERVER_MESSAGES)).get(text)) || 'unknown'
  return t(`serverMessages.${key}`)
}
