import { z } from "zod";
import { Context } from "../../context.js";
import { buildErrorTelemetryPayload, forwardErrorTelemetry } from "../../error-telemetry.js";
import { logger } from "../../logger.js";
import { ClientErrorInputSchema } from "../inputs.js";

type ClientErrorInput = z.infer<typeof ClientErrorInputSchema>;

export const telemetryResolvers = {
  Mutation: {
    reportClientError: async (
      _parent: unknown,
      { input }: { input: ClientErrorInput },
      ctx: Context,
    ): Promise<boolean> => {
      const data = ClientErrorInputSchema.parse(input);
      const payload = buildErrorTelemetryPayload(ctx.env, {
        event: "client_error",
        message: data.message,
        userId: ctx.user?.id ?? null,
        userEmail: ctx.user?.email ?? null,
        source: data.source ?? "react",
        url: data.url,
        userAgent: data.userAgent,
        stack: data.stack,
        componentStack: data.componentStack,
      });

      logger.error(
        payload,
        data.message,
      );
      void forwardErrorTelemetry(ctx.env, payload);

      return true;
    },
  },
};
