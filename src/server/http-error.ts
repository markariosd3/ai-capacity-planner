import type {FieldError} from '../core/inputs';

/** Machine-readable error codes; documented in docs/openapi.json. */
export type ErrorCode =
  | 'invalid_input'
  | 'invalid_json'
  | 'not_found'
  | 'method_not_allowed'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'no_usable_rows'
  | 'internal_error';

/** An error the API turns into a JSON response with a status code. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details: readonly FieldError[] = [],
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'HttpError';
  }

  toBody(): {
    error: {code: ErrorCode; message: string; details: readonly FieldError[]};
  } {
    return {
      error: {code: this.code, message: this.message, details: this.details},
    };
  }
}
