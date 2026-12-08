export function redactSecrets(obj: any): any {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }

  const redacted = { ...obj };
  const sensitiveKeys = ['authorization', 'api_key', 'apikey', 'token', 'secret', 'password'];

  for (const key of Object.keys(redacted)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveKeys.some(k => lowerKey.includes(k))) {
      redacted[key] = '[REDACTED]';
    } else if (typeof redacted[key] === 'string') {
      redacted[key] = redacted[key].replace(/sk-[a-zA-Z0-9_-]+/g, '[REDACTED]');
      redacted[key] = redacted[key].replace(/Bearer\s+[^\s]+/gi, 'Bearer [REDACTED]');
    }
  }

  return redacted;
}
