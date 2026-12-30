export const gatewayCors = {
  credentials: true,
  origin: [
    /^https:\/\/(?:[a-z0-9-]+\.)+vercel\.app$/i,
    /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i,
  ],
};
