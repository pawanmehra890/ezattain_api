const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/;

export function validateActivationPassword(password: string): string | null {
  if (!password) return "Password is required";
  if (password.length < 8) return "Password must be at least 8 characters long";
  if (!/[A-Z]/.test(password))
    return "Password must contain at least one uppercase letter (A-Z)";
  if (!/[a-z]/.test(password))
    return "Password must contain at least one lowercase letter (a-z)";
  if (!SPECIAL_CHAR_REGEX.test(password)) {
    return "Password must contain at least one special character (!@#$%^&*()_+-=[]{}|;:,.<>?)";
  }
  return null;
}

export const ACTIVATION_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]).{8,}$/;

export const ACTIVATION_PASSWORD_VALIDATION_MESSAGE =
  "Password must be at least 8 characters long and contain at least one uppercase letter (A-Z), one lowercase letter (a-z), and one special character (!@#$%^&*()_+-=[]{}|;:,.<>?)";
