/** A value, or the reason there is none. Used instead of throwing. */
export type Result<T, E> =
  | {readonly ok: true; readonly value: T}
  | {readonly ok: false; readonly error: E};
