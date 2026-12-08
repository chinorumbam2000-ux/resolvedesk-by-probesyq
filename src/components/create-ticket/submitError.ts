/** A Create Ticket submission failure with a message for the user (the form shows it and keeps the entries). */
export class SubmitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SubmitError';
  }
}
