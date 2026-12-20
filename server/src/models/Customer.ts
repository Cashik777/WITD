// Resend's own delivery lifecycle for the most recent verification code we
// sent this customer. 'sent' is set the moment our server hands the email to
// Resend's API — everything past that comes from Resend's webhook (see
// routes/webhooks.ts), so it reflects what actually happened to the message,
// not just that we attempted to send it. 'failed' covers the API call itself
// erroring (network/Resend-side failure), before Resend ever has the email.
export type VerificationEmailStatus = 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed'

export interface Customer {
  id: string
  email: string
  passwordHash: string
  emailVerified: boolean
  // Entirely optional — collected from the account page after registration,
  // never required at signup. Lets us understand the customer base (e.g.
  // age distribution) without adding friction to an already-optional flow.
  firstName: string | null
  lastName: string | null
  age: number | null
  createdAt: string
  // Set each time a session cookie is issued (register's auto-verify path,
  // a plain login, or re-verifying later) — not updated on every request,
  // just on actual sign-in, so it reads as "last time they came back."
  lastLoginAt: string | null
  // Resend's id for the most recent verification email we sent — the only
  // identifier its webhook events carry back, so this is how a later
  // delivered/bounced/complained event gets matched to this customer.
  verificationEmailId: string | null
  verificationEmailStatus: VerificationEmailStatus | null
  verificationEmailStatusAt: string | null
}

export interface CustomerProfile {
  firstName: string | null
  lastName: string | null
  age: number | null
}

// A pending 6-digit code sent to a customer's email at registration (or
// re-sent at an unverified login attempt). Stored hashed, never in plaintext.
export interface EmailVerification {
  codeHash: string
  expiresAt: string
  attempts: number
}
