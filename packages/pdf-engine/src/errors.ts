export type PdfErrorCode =
  | "INVALID_PDF"
  | "INVALID_IMAGE"
  | "INVALID_RANGE"
  | "INVALID_OPTIONS"
  | "TOO_MANY_PAGES"
  | "NOT_IMPLEMENTED"
  | "PROCESSING_FAILED";

export class PdfEngineError extends Error {
  constructor(
    public readonly code: PdfErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PdfEngineError";
  }
}
