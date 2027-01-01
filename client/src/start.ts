import { createCsrfMiddleware, createStart } from "@tanstack/react-start";
import {
  authProxyMiddleware,
  seoRedirectMiddleware,
} from "./server/middleware";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [
    csrfMiddleware,
    seoRedirectMiddleware,
    authProxyMiddleware,
  ],
}));
