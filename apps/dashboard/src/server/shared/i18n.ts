import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { localesPath } from "@fluxcore/i18n/server";
import { supportedLanguageCodes } from "@fluxcore/i18n";
import { withDocs } from "./openapi-schemas.js";
import { rateLimits } from "./rateLimit.js";
import { gone } from "./problem.js";

/** Serves the translations to the dashboard, which does all the translating. */
export function registerI18n(app: FastifyInstance): void {
  // Serve translation files for the client
  app.get<{
    Params: { lng: string; ns: string };
    Querystring: { v?: string };
  }>(
    "/api/i18n/:lng/:ns",
    {
      config: rateLimits.translations,
      schema: withDocs(
        {
          params: {
            type: "object",
            properties: {
              lng: { type: "string" },
              ns: { type: "string" },
            },
            required: ["lng", "ns"],
          },
        },
        {
          tag: "Meta",
          secure: false,
          response: {
            200: { type: "object", additionalProperties: true },
          },
        },
      ),
    },
    async (request, reply) => {
    const { lng, ns } = request.params;

    // Validate language and namespace
    if (!supportedLanguageCodes.includes(lng)) {
      reply.code(404).send(gone("Unsupported language"));
      return;
    }

    const allowedNamespaces = [
      "common", "errors", "guilds", "overview", "logs", "settings",
      "tempvoice", "moderation", "warnings", "rules", "welcome", "scheduled",
      "commands", "leveling", "roles", "security", "permissions", "tickets",
      "suggestions", "starboard", "giveaways", "landing",
    ];
    if (!allowedNamespaces.includes(ns)) {
      reply.code(404).send(gone("Unknown namespace"));
      return;
    }

    const filePath = join(localesPath, lng, `${ns}.json`);
    // A versioned URL changes whenever the wording does, so its copy can never
    // go stale. An unversioned one could: a cached file that is missing new
    // keys shows them raw, such as "filter.anyMember".
    const cacheControl = request.query.v
      ? "public, max-age=31536000, immutable"
      : "no-cache";

    try {
      const content = await readFile(filePath, "utf-8");
      reply
        .header("Content-Type", "application/json")
        .header("Cache-Control", cacheControl)
        .send(content);
    } catch {
      // Fall back to English if the requested language file doesn't exist
      try {
        const fallback = await readFile(
          join(localesPath, "en", `${ns}.json`),
          "utf-8",
        );
        reply
          .header("Content-Type", "application/json")
          .header("Cache-Control", cacheControl)
          .send(fallback);
      } catch {
        reply.code(404).send(gone("Translation not found"));
      }
    }
  });
}
