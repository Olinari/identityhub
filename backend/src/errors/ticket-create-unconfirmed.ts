/** The create was sent but its answer was lost, so the ticket may exist. The cause is the worded failure. */
export class TicketCreateUnconfirmed extends Error {
  constructor(cause: unknown) {
    super('Ticket create unconfirmed', { cause });
    this.name = 'TicketCreateUnconfirmed';
  }
}
