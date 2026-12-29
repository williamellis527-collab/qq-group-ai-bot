import { PostHog } from 'posthog-node';

const { POSTHOG_PROJECT_TOKEN, POSTHOG_HOST } = process.env;

if (process.env.NODE_ENV !== 'production') {
  for (const name of ['POSTHOG_PROJECT_TOKEN', 'POSTHOG_HOST']) {
    if (!process.env[name]) {
      console.warn(`${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`);
    }
  }
}

// null when PostHog is not configured, so call sites use posthog?.capture(...)
// posthog.logger sends only the lines written for PostHog Logs; pino and console output stay local.
export const posthog = POSTHOG_PROJECT_TOKEN && POSTHOG_HOST
  ? new PostHog(POSTHOG_PROJECT_TOKEN, {
      host: POSTHOG_HOST,
      enableExceptionAutocapture: true,
      logs: { serviceName: 'qq-group-ai-bot' }
    })
  : null;

// Runs fn so that everything PostHog captures inside it, exceptions included,
// is attributed to this user. The name is set on the person, not the event.
export function withUserContext({ userId, senderIsBot, displayName }, fn) {
  if (!posthog || !userId || senderIsBot) return fn();
  return posthog.withContext({
    distinctId: String(userId),
    properties: displayName ? { $set: { name: String(displayName) } } : {}
  }, fn);
}
