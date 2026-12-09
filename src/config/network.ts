import dns from 'node:dns';
import net from 'node:net';

/**
 * Docker Desktop publishes an IPv6 address for public hosts and then returns
 * ENETUNREACH or ETIMEDOUT on that route. Node tries that address first
 * (happy eyeballs), so Spotify's token request fails even though IPv4 works.
 * Prefer IPv4 for every outbound connection from this process.
 */
export function preferIpv4(): void {
  dns.setDefaultResultOrder('ipv4first');
  net.setDefaultAutoSelectFamily(false);
}
