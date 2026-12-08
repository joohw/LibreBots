export function configuredMagpieGateway(): string {
  return (process.env.MAGPIE_GATEWAY_URL || 'http://magpie:3425').replace(/\/+$/, '');
}

export function trustedMagpieGateway(bindingUrl: string): string {
  const gateway = new URL(bindingUrl);
  const configured = new URL(configuredMagpieGateway());
  if (gateway.origin !== configured.origin || gateway.username || gateway.password) {
    throw new Error('Model binding must use the configured Magpie gateway');
  }
  return `${gateway.origin}${gateway.pathname.replace(/\/+$/, '')}`;
}
