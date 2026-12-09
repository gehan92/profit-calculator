/** What the panel says when a user, plan or team action is refused or fails (one place, so every screen says the same). */
export const ADMIN_ACTION_ERRORS: Record<string, string> = {
  notFound: "No user was found. They may have been deleted, or they must create an account first.",
  self: "You cannot do this to your own account.",
  admin: "You cannot do this to another Admin.",
  emailMismatch: "The email you typed does not match.",
  noEmail: "This user has no email address.",
  alreadyPro: "This user already has Pro (paid, or with no end date), so nothing was added.",
  notGiven: "This user has no Pro given by hand to remove.",
  same: "They already have this role.",
  blocked: "A blocked account cannot be given a team role. Unblock them first.",
  lastAdmin: "This is the last active Admin. Make someone else an Admin first.",
  notAllowed: "You are not allowed to do this.",
  invalid: "Something is wrong with this request.",
  failed: "It did not work. Please try again.",
};

export function adminActionError(code: string): string {
  return ADMIN_ACTION_ERRORS[code] ?? ADMIN_ACTION_ERRORS.failed;
}
