import type { FastifyInstance } from "fastify";
import { withDocs } from "../../shared/openapi-schemas.js";
import { config } from "@fluxcore/config";
import {
  buildCallbackUrl,
  getAuthorizationUrl,
  exchangeCode,
  fetchUser,
  fetchGuilds,
} from "../../shared/auth.js";
import { createSession, deleteSession, getSession } from "../../shared/session.js";
import { generateCsrfToken } from "../../shared/csrf.js";
import { invalidRequest, problem } from "../../shared/problem.js";
import { signOAuthState, verifyOAuthState } from "./oauthState.js";
import { logger } from "@fluxcore/utils";

const isProduction = process.env.NODE_ENV === "production";

const authRateLimit = {
  config: {
    rateLimit: { max: 10, timeWindow: "1 minute" },
  },
};

export function registerAuthRoutes(app: FastifyInstance): void {
  app.get("/auth/login", { ...authRateLimit, schema: withDocs(undefined, { tag: "Auth", secure: false }) }, async (_request, reply) => {
    const callbackUrl = buildCallbackUrl(config.dashboardPublicUrl);
    const { url, state } = getAuthorizationUrl(callbackUrl);
    reply
      // Signed with its own key (see oauthState.ts), NOT `signed: true`. This
      // endpoint is public, so a cookie signed with the session secret here is
      // a free, unauthenticated mint of "validly signed" values.
      .setCookie("oauth_state", signOAuthState(state), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        maxAge: 300, // 5 minutes
      })
      .redirect(url);
  });

  app.get("/auth/callback", { ...authRateLimit, schema: withDocs(undefined, { tag: "Auth", secure: false }) }, async (request, reply) => {
    const { code, state } = request.query as {
      code?: string;
      state?: string;
    };
    if (!code) {
      reply.code(400).send(invalidRequest("Missing code parameter"));
      return;
    }

    // Validate CSRF state parameter
    const stateCookie = request.cookies?.oauth_state;
    if (!stateCookie || !state) {
      reply.code(403).send(invalidRequest("Missing state parameter"));
      return;
    }

    // Verifies the state-specific signature and constant-time compares the
    // cookie's state against the one Discord echoed back.
    if (!verifyOAuthState(stateCookie, state)) {
      reply
        .clearCookie("oauth_state", { path: "/" })
        .code(403)
        .send(invalidRequest("Invalid state parameter"));
      return;
    }

    // State is valid — burn it immediately so it cannot be replayed
    // regardless of whether the rest of the flow succeeds.
    reply.clearCookie("oauth_state", { path: "/" });

    try {
      const callbackUrl = buildCallbackUrl(config.dashboardPublicUrl);
      const token = await exchangeCode(code, callbackUrl);
      const [user, guilds] = await Promise.all([
        fetchUser(token.access_token),
        fetchGuilds(token.access_token),
      ]);

      const sessionId = await createSession({
        userId: user.id,
        username: user.username,
        avatar: user.avatar,
        accessToken: token.access_token,
        guilds,
      });

      reply
        .setCookie("session", sessionId, {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: isProduction,
          signed: true,
          maxAge: 86400, // 24 hours
        })
        .redirect("/");
    } catch (error) {
      logger.error(
        "OAuth callback failed",
        error instanceof Error ? error : new Error(String(error)),
      );
      reply.code(500).send(problem("errors:server.internal", "Authentication failed"));
    }
  });

  app.get("/auth/csrf", { schema: withDocs(undefined, { tag: "Auth", secure: false, response: { 200: { type: "object", properties: { token: { type: "string" } } } } }) }, async (_request, reply) => {
    const token = generateCsrfToken();
    reply
      .setCookie("csrf_token", token, {
        path: "/",
        httpOnly: false, // double-submit: JS must read it
        sameSite: "lax",
        secure: isProduction,
        maxAge: 604800,
      })
      .send({ token });
  });

  app.get("/auth/logout", { schema: withDocs(undefined, { tag: "Auth", secure: false }) }, async (request, reply) => {
    const sessionCookie = request.cookies?.session;
    if (sessionCookie) {
      const unsigned = request.unsignCookie(sessionCookie);
      if (unsigned.valid && unsigned.value) {
        await deleteSession(unsigned.value);
      }
    }
    reply.clearCookie("session", { path: "/" }).redirect("/");
  });

  app.get("/auth/me", { schema: withDocs(undefined, { tag: "Auth", secure: false, response: { 200: { type: "object", properties: { userId: { type: "string" }, username: { type: "string" }, avatar: { type: ["string", "null"] } } } } }) }, async (request, reply) => {
    const sessionCookie = request.cookies?.session;
    if (!sessionCookie) {
      reply.code(401).send(problem("errors:auth.notAuthenticated", "Not authenticated"));
      return;
    }

    const unsigned = request.unsignCookie(sessionCookie);
    if (!unsigned.valid || !unsigned.value) {
      reply.code(401).send(problem("errors:auth.notAuthenticated", "Not authenticated"));
      return;
    }

    const session = await getSession(unsigned.value);
    if (!session) {
      reply.code(401).send(problem("errors:auth.sessionExpired", "Session expired"));
      return;
    }

    reply.send({
      userId: session.userId,
      username: session.username,
      avatar: session.avatar,
    });
  });
}
