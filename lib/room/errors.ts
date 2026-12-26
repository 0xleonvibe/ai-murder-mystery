// Everything a server route turns away, in both modes: one shape, Chinese text for the player, one HTTP status per code.

import type { ActionError } from '@/types/case';
import type { ClassicCode } from '@/types/game';

type Code = ActionError['code'] | ClassicCode;

const STATUS: Record<Code, number> = {
  bad_request: 400,
  invalid_scenario: 400,
  unauthenticated: 401,
  host_only: 403,
  removed: 403,
  not_found: 404,
  // To its players, a room that can no longer be played is as good as gone: their browsers stop asking for it.
  outdated: 404,
  wrong_stage: 409,
  not_available: 409,
  no_credibility: 409,
  gate_closed: 409,
  wrong_mode: 409,
  stale_phase: 409,
  awaiting_votes: 409,
  deadline_not_reached: 409,
  too_large: 413,
  unsolvable: 422,
  rate_limited: 429,
  internal: 500,
  no_answer: 503,
};

interface Problem {
  code: Code;
  error: string;
  /** One by one, what is wrong with an imported scenario. */
  issues?: { message: string }[];
}

/** Thrown by whoever finds that a request has to be turned away. Inside `changeRoom` it also undoes the change. */
export class Refusal extends Error {
  readonly problem: Problem;

  constructor(code: Code, error: string, issues?: Problem['issues']) {
    super(error);
    this.name = 'Refusal';
    this.problem = { code, error, issues };
  }
}

export const roomNotFound = (): Refusal => new Refusal('not_found', '房间不存在，可能已经过期。');
export const seatLost = (): Refusal => new Refusal('unauthenticated', '你已经不在这个房间里了。');

/** What the player is told when something goes wrong. Whatever we did not expect is for the server log. */
export function problemFor(what: string, cause: unknown): Problem {
  if (cause instanceof Refusal) return cause.problem;
  logFailure(what, cause);
  return { code: 'internal', error: '服务器出错了，请稍后再试。' };
}

/** Enough to find the place in our own code. */
const PLACES_LOGGED = 4;

/**
 * Puts something that went wrong into the server log. Whoever runs the server may be one of its players, so nothing of a
 * case and nothing that somebody has written gets in: error objects can carry whole requests and documents along.
 */
export function logFailure(what: string, cause: unknown): void {
  console.error(`${what} failed: ${describe(cause)}`);
}

function describe(cause: unknown): string {
  if (!(cause instanceof Error)) return typeof cause;
  const { name, message, stack = '' } = cause;
  const places = stack.split('\n').filter(line => /^ +at .*[/\\]/.test(line) && !/node_modules|node:/.test(line));
  // A parser quotes what it could not read.
  const reason = cause instanceof SyntaxError ? message.replace(/(, )?(\.{3})?"[^]*$/, '') : message;
  return [`${name}: ${reason}`, ...places.slice(0, PLACES_LOGGED)].join('\n');
}

/** For work that goes on after the answer to a request, which nobody waits for. */
export function inBackground(what: string, work: Promise<unknown>): void {
  work.catch((cause: unknown) => logFailure(what, cause));
}

/** Makes a route out of `handle`, which only has to deal with requests that are in order. `what` is for the server log. */
export function route<Params>(what: string, handle: (req: Request, params: Params) => Response | Promise<Response>) {
  return async (req: Request, context: { params: Promise<Params> }): Promise<Response> => {
    try {
      return await handle(req, await context.params);
    } catch (cause) {
      const problem = problemFor(what, cause);
      return Response.json(problem, { status: STATUS[problem.code] });
    }
  };
}
