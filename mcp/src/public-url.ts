import { BlockList, isIP } from 'node:net';
import { buildConnector } from 'undici';
import { ApikoError } from './http.js';

const privateAddresses = new BlockList();
privateAddresses.addSubnet('0.0.0.0', 8);
privateAddresses.addSubnet('10.0.0.0', 8);
privateAddresses.addSubnet('100.64.0.0', 10);
privateAddresses.addSubnet('127.0.0.0', 8);
privateAddresses.addSubnet('169.254.0.0', 16);
privateAddresses.addSubnet('172.16.0.0', 12);
privateAddresses.addSubnet('192.168.0.0', 16);
privateAddresses.addSubnet('198.18.0.0', 15);
privateAddresses.addSubnet('224.0.0.0', 3);
privateAddresses.addSubnet('2001:db8::', 32, 'ipv6');
privateAddresses.addSubnet('2002::', 16, 'ipv6');
privateAddresses.addSubnet('3fff::', 20, 'ipv6');

const publicV6Ranges = new BlockList();
publicV6Ranges.addSubnet('2000::', 3, 'ipv6');
publicV6Ranges.addSubnet('::ffff:0:0', 96, 'ipv6');

function unbracket(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '');
}

/** Refuse local hostnames and IP addresses outside public unicast space. */
export function isPrivateHost(hostname: string): boolean {
  const host = unbracket(hostname.toLowerCase().replace(/\.$/, ''));
  const family = isIP(host);
  if (family === 4) return privateAddresses.check(host, 'ipv4');
  // BlockList also checks IPv4 subnets against IPv4-mapped IPv6 addresses.
  if (family === 6) return !publicV6Ranges.check(host, 'ipv6') || privateAddresses.check(host, 'ipv6');
  return host === 'localhost' || host === 'metadata' || host === 'instance-data'
    || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal');
}

export function parsePublicUrl(url: string, base?: URL): URL {
  let parsed: URL;
  try {
    parsed = new URL(url, base);
  } catch {
    throw new ApikoError('url is not a valid URL.', null);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ApikoError('Only http(s) URLs can be copied.', null);
  }
  if (parsed.username || parsed.password) {
    throw new ApikoError('URLs with embedded credentials are refused.', null);
  }
  if (isPrivateHost(parsed.hostname)) throw privateHostError();
  return parsed;
}

export type LookupAll = (hostname: string, options: { all: true }) => Promise<Array<{ address: string; family: number }>>;

export async function verifyPublicDns(url: URL, lookup: LookupAll) {
  const hostname = unbracket(url.hostname);
  const family = isIP(hostname);
  if (family) {
    if (isPrivateHost(hostname)) throw privateHostError();
    return [{ address: hostname, family }];
  }
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some(({ address }) => !isIP(address) || isPrivateHost(address))) {
    throw privateHostError();
  }
  return addresses;
}

export function publicDownloadConnector(lookup: LookupAll, connect = buildConnector({})): buildConnector.connector {
  return (options, callback) => {
    const host = options.hostname.includes(':') ? `[${unbracket(options.hostname)}]` : options.hostname;
    void verifyPublicDns(new URL(`${options.protocol}//${host}`), lookup).then((addresses) => {
      connect({ ...options, hostname: addresses[0].address, servername: options.servername || options.hostname }, callback);
    }).catch((error: Error) => callback(error, null));
  };
}

function privateHostError(): ApikoError {
  return new ApikoError('Private, loopback and local-network hosts are refused; give a public URL or a local file path.', null);
}
