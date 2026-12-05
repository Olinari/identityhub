/** The model answered but not with a usable summary. A failed call is an AnthropicError instead. */
export class SummaryError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SummaryError';
  }
}
