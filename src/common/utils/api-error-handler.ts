import {
  BadRequestException,
  ConflictException,
  HttpException,
} from "@nestjs/common";

export class ApiErrorHandler {
  private static mapDuplicateKeyError(error: any): ConflictException | null {
    const detail = String(error?.detail || error?.message || "");
    const constraint = String(error?.constraint || "");

    if (
      !detail.includes("duplicate key") &&
      !error?.code?.includes("23505") &&
      error?.name !== "QueryFailedError"
    ) {
      if (!String(error?.message || "").includes("duplicate key")) return null;
    }

    const combined =
      `${detail} ${constraint} ${error?.message || ""}`.toLowerCase();

    if (combined.includes("email") || constraint.includes("email")) {
      return new ConflictException(
        "An active client with this email already exists in this facility",
      );
    }
    if (combined.includes("phone") || combined.includes("country_code")) {
      return new ConflictException(
        "An active client with this phone number already exists in this facility",
      );
    }
    if (combined.includes("iccard") || combined.includes("cares")) {
      return new ConflictException(
        "An active client with this CARES ID already exists",
      );
    }

    return new ConflictException("A client with these details already exists");
  }

  static handleSyncError(error: any): HttpException {
    const duplicate = ApiErrorHandler.mapDuplicateKeyError(error);
    if (duplicate) return duplicate;

    const errorMessage = error.message || "Unknown error occurred during sync";

    // Check if it's a rate limit error (errCode 400005 or "too many requests")
    if (
      errorMessage.includes("errCode: 400005") ||
      errorMessage.includes("errCode:400005") ||
      errorMessage.includes("Rate limit") ||
      errorMessage.includes("too many requests") ||
      errorMessage.toLowerCase().includes("too many")
    ) {
      return new BadRequestException({
        message: "Too many requests",
        error:
          "The API server is rate limiting requests. Please try again later.",
      });
    }

    // Check if it's a timeout error
    if (errorMessage.includes("timeout") || errorMessage.includes("Timeout")) {
      return new BadRequestException({
        message: "Request timeout",
        error:
          "The API server took too long to respond. Please try again later.",
      });
    }

    // Check if it's a network error
    if (
      errorMessage.includes("Network error") ||
      errorMessage.includes("Failed to connect")
    ) {
      return new BadRequestException({
        message: "Network error",
        error:
          "Failed to connect to the API server. Please check your connection and try again.",
      });
    }

    // Check if it's an External API error or API error from live server
    if (
      errorMessage.includes("External API error") ||
      errorMessage.includes("API error")
    ) {
      // Extract the actual error message
      let apiErrorMsg = errorMessage;
      if (errorMessage.includes("External API error:")) {
        apiErrorMsg = errorMessage.replace("External API error: ", "");
      } else if (errorMessage.includes("API error:")) {
        apiErrorMsg = errorMessage.replace("API error: ", "");
      }
      return new BadRequestException({
        message: "API error",
        error: apiErrorMsg,
      });
    }

    // Default error
    return new BadRequestException({
      message: "Request failed",
      error: errorMessage,
    });
  }
}
