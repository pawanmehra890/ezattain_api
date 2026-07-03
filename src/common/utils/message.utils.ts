const MESSAGE_KEYS = new Set(["message", "msg", "error"]);

const VALIDATION_MESSAGE_PATTERN =
  /^role must be\b|\bis required\b|\bmust be a\b|\bmust be either\b|\beach .+ must be\b|\bminimum\b|\bmaximum\b/i;

/**
 * Replaces user-facing "shelter" wording with "Facility" in API messages.
 * Skips validation messages where "shelter" is a role slug.
 */
export function replaceShelterWithFacility(text: string): string {
  if (!text) return text;
  if (
    VALIDATION_MESSAGE_PATTERN.test(text) &&
    /\bshelter\b/i.test(text) &&
    /role must be/i.test(text)
  ) {
    return text;
  }

  return text
    .replace(/\bshelters\b/gi, "Facilities")
    .replace(/\bshelter's\b/gi, "Facility's")
    .replace(/\bshelter id\b/gi, "Facility ID")
    .replace(/\bshelter\b/gi, "Facility");
}

function finalizeMessage(msg: string): string {
  if (/[.!?]$/.test(msg)) return msg;
  if (VALIDATION_MESSAGE_PATTERN.test(msg)) return msg;
  if (/^(please wait|you can proceed|cannot |this |an |a )/i.test(msg))
    return msg;
  return `${msg}.`;
}

function polishSingleMessage(text: string): string {
  let msg = replaceShelterWithFacility(text.trim());
  if (!msg) return msg;

  if (/\bhas been\b/i.test(msg) || /\bhave been\b/i.test(msg)) {
    return finalizeMessage(msg);
  }

  const rules: Array<[RegExp, string]> = [
    [/^(.+?)\s+sync completed\.?$/i, "$1 have been synced successfully"],
    [
      /^(\d+\s+department\(s\))\s+created successfully\.?$/i,
      "$1 have been created successfully",
    ],
    [/^(.+?)\s+updated successfully\.?$/i, "$1 has been updated successfully"],
    [/^(.+?)\s+created successfully\.?$/i, "$1 has been created successfully"],
    [
      /^(.+?)\s+deleted successfully(?:\s*\([^)]+\))?\.?$/i,
      "$1 has been deleted successfully",
    ],
    [
      /^(.+?)\s+fetched successfully\.?$/i,
      "$1 have been retrieved successfully",
    ],
    [
      /^(.+?)\s+retrieved successfully\.?$/i,
      "$1 has been retrieved successfully",
    ],
    [
      /^(.+?)\s+uploaded successfully\.?$/i,
      "$1 has been uploaded successfully",
    ],
    [
      /^(.+?)\s+processed successfully\.?$/i,
      "$1 have been processed successfully",
    ],
    [
      /^(.+?)\s+verified successfully\.?$/i,
      "$1 has been verified successfully",
    ],
    [
      /^(.+?)\s+submitted successfully\.?$/i,
      "$1 has been submitted successfully",
    ],
    [
      /^(.+?)\s+recorded successfully\.?$/i,
      "$1 has been recorded successfully",
    ],
    [
      /^(.+?)\s+permanently deleted\.?$/i,
      "$1 has been permanently deleted successfully",
    ],
    [
      /^(.+?)\s+queued for sending\.?$/i,
      "$1 have been queued for sending successfully",
    ],
    [
      /^room\s+(.+?)\s+marked as\s+(.+?)\s+successfully\.?$/i,
      "Room $1 has been marked as $2 successfully",
    ],
    [
      /^room\s+(.+?)\s+deleted successfully\.?$/i,
      "Room $1 has been deleted successfully",
    ],
    [
      /^bed\s+(.+?)\s+deleted successfully\.?$/i,
      "Bed $1 has been deleted successfully",
    ],
    [
      /^(.+?)\s+subscribed successfully\.?$/i,
      "$1 has been subscribed successfully",
    ],
    [/^plan already selected\.?$/i, "Plan has already been selected"],
    [
      /^delete request rejected\.?$/i,
      "Delete request has been rejected successfully",
    ],
    [/^(.+?)\s+rejected\.?$/i, "$1 has been rejected successfully"],
    [/^(.+?)\s+deleted\.?$/i, "$1 has been deleted successfully"],
    [
      /^bulk upload completed\.?$/i,
      "Bulk upload has been completed successfully",
    ],
    [/^backfill completed\.?$/i, "Backfill has been completed successfully"],
    [/^no records to process\.?$/i, "No records were found to process"],
    [/^success\.?$/i, "Request has been completed successfully"],
    [/^invalid data format\.?$/i, "Invalid data format was provided"],
    [/^validation passed\.?$/i, "Validation has been completed successfully"],
    [
      /^company approved\.?\s*activation email sent\.?$/i,
      "Company has been approved successfully. Activation email has been sent",
    ],
    [
      /^account activated successfully\.?\s*you can now log in\.?$/i,
      "Account has been activated successfully. You can now log in",
    ],
    [
      /^registration submitted successfully\.?$/i,
      "Registration has been submitted successfully",
    ],
    [
      /^profile updated successfully\.?$/i,
      "Profile has been updated successfully",
    ],
    [
      /^password updated successfully\.?$/i,
      "Password has been updated successfully",
    ],
    [/^otp verified successfully\.?$/i, "OTP has been verified successfully"],
    [
      /^email verified successfully\.?$/i,
      "Email has been verified successfully",
    ],
    [
      /^team member deleted successfully\.?$/i,
      "Team member has been deleted successfully",
    ],
    [
      /^announcement deleted successfully\.?$/i,
      "Announcement has been deleted successfully",
    ],
    [/^user added successfully\.?$/i, "User has been added successfully"],
    [
      /^client inactivated successfully\.?$/i,
      "Client has been inactivated successfully",
    ],
    [
      /^excel file processed successfully\.?$/i,
      "Excel file has been processed successfully",
    ],
    [
      /^arrival recorded successfully\.?$/i,
      "Arrival has been recorded successfully",
    ],
    [
      /^departure recorded successfully\.?$/i,
      "Departure has been recorded successfully",
    ],
    [
      /^device status retrieved successfully\.?$/i,
      "Device status has been retrieved successfully",
    ],
    [
      /^device updated successfully\.?$/i,
      "Device has been updated successfully",
    ],
    [
      /^device deletion request submitted successfully\.?$/i,
      "Device deletion request has been submitted successfully",
    ],
    [
      /^delete requests fetched successfully\.?$/i,
      "Delete requests have been retrieved successfully",
    ],
    [
      /^deleted devices fetched successfully\.?$/i,
      "Deleted devices have been retrieved successfully",
    ],
    [
      /^devices fetched successfully\.?$/i,
      "Devices have been retrieved successfully",
    ],
    [
      /^department names fetched successfully\.?$/i,
      "Department names have been retrieved successfully",
    ],
    [
      /^department name created successfully\.?$/i,
      "Department name has been created successfully",
    ],
    [
      /^device model names fetched successfully\.?$/i,
      "Device model names have been retrieved successfully",
    ],
    [
      /^device model name created successfully\.?$/i,
      "Device model name has been created successfully",
    ],
    [
      /^pending facilities fetched successfully\.?$/i,
      "Pending facilities have been retrieved successfully",
    ],
    [
      /^pending departments fetched successfully\.?$/i,
      "Pending departments have been retrieved successfully",
    ],
    [
      /^department updated successfully\.?$/i,
      "Department has been updated successfully",
    ],
    [
      /^department deleted successfully\.?$/i,
      "Department has been deleted successfully",
    ],
    [
      /^employee created successfully\.?$/i,
      "Employee has been created successfully",
    ],
    [
      /^employee updated successfully\.?$/i,
      "Employee has been updated successfully",
    ],
    [
      /^employee profile updated successfully\.?$/i,
      "Employee profile has been updated successfully",
    ],
    [
      /^employee deleted successfully(?:\s*\([^)]+\))?\.?$/i,
      "Employee has been deleted successfully",
    ],
    [
      /^work order deleted successfully\.?$/i,
      "Work order has been deleted successfully",
    ],
    [
      /^category deleted successfully\.?$/i,
      "Category has been deleted successfully",
    ],
    [/^email deleted successfully\.?$/i, "Email has been deleted successfully"],
    [
      /^organisation deleted successfully\.?$/i,
      "Organisation has been deleted successfully",
    ],
    [
      /^admin logo uploaded successfully\.?$/i,
      "Admin logo has been uploaded successfully",
    ],
    [
      /^facility logo uploaded successfully\.?$/i,
      "Facility logo has been uploaded successfully",
    ],
    [
      /^organisation logo uploaded successfully\.?$/i,
      "Organisation logo has been uploaded successfully",
    ],
    [
      /^facility updated successfully\.?$/i,
      "Facility has been updated successfully",
    ],
    [
      /^facility created successfully(?:\.|\s)(.*)$/i,
      "Facility has been created successfully. $1",
    ],
    [
      /^facility credentials updated successfully\.?$/i,
      "Facility credentials have been updated successfully",
    ],
    [
      /^facility profile updated successfully\.?$/i,
      "Facility profile has been updated successfully",
    ],
    [
      /^facility deleted successfully(?:\s*\([^)]+\))?\.?$/i,
      "Facility has been deleted successfully",
    ],
    [
      /^phone number verified successfully\.?$/i,
      "Phone number has been verified successfully",
    ],
    [
      /^whatsapp number verified successfully\.?$/i,
      "WhatsApp number has been verified successfully",
    ],
  ];

  for (const [pattern, replacement] of rules) {
    if (pattern.test(msg)) {
      msg = msg.replace(pattern, replacement);
      break;
    }
  }

  return finalizeMessage(msg);
}

/**
 * Polishes API response message text for consistent, user-friendly wording.
 */
export function polishApiMessage(text: string): string {
  if (!text?.trim()) return text;

  const segments = text.split(/(?<=\.)\s+/);
  if (segments.length > 1) {
    return segments
      .map((segment, index) =>
        index === 0 ? polishSingleMessage(segment) : segment,
      )
      .join(" ");
  }

  return polishSingleMessage(text);
}

/**
 * Walks API response payloads and normalizes message-like fields only.
 */
export function sanitizeApiResponseMessages<T>(value: T): T {
  if (typeof value === "string") {
    return polishApiMessage(value) as T;
  }

  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeApiResponseMessages(item)) as T;
  }

  if (value && typeof value === "object") {
    const input = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};

    for (const [key, val] of Object.entries(input)) {
      if (MESSAGE_KEYS.has(key)) {
        output[key] = sanitizeApiResponseMessages(val);
      } else if (val && typeof val === "object") {
        output[key] = sanitizeApiResponseMessages(val);
      } else {
        output[key] = val;
      }
    }

    return output as T;
  }

  return value;
}
