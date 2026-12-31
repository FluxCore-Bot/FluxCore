import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { logger } from "@fluxcore/utils";
import { invalidRequest, problem, type Problem } from "./problem.js";

/** Replies to whatever a route did not handle itself, including input its schema refuses. */
export function handleError(
  error: FastifyError | (Problem & { statusCode: number }),
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const status = error.statusCode ?? 500;
  if ("errorKey" in error) {
    // The rate limiter throws its reply, ready to send.
    reply.code(status).send(error);
  } else if (status < 500) {
    reply.code(status).send(invalidRequest(error.message));
  } else {
    logger.error(`${request.method} ${request.routeOptions.url ?? request.url} failed`, error);
    reply.code(status).send(problem("errors:server.internal", "Internal Server Error"));
  }
}
