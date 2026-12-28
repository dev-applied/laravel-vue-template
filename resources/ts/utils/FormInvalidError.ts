/**
 * Thrown by AppServerValidationForm's submit() when a rule in the browser
 * fails. By then the form has already shown every error and moved focus to the
 * first invalid field, so nothing else needs to tell the user.
 *
 * Its own class so AppErrorBoundary can let it pass. A Save button wired as
 * `@click="submit"` hands this rejection to Vue's error chain, and the
 * boundary used to treat it as a crash: it replaced the whole page with
 * "Something went wrong", lost what the user had typed, and reported it to
 * Sentry.
 */
export class FormInvalidError extends Error {
  constructor(message = 'Form is invalid') {
    super(message)
    this.name = 'FormInvalidError'
  }
}

/** True for a FormInvalidError, including one from a second copy of this module. */
export const isFormInvalidError = (error: unknown): boolean =>
  error instanceof FormInvalidError || (error instanceof Error && error.name === 'FormInvalidError')

export default FormInvalidError
