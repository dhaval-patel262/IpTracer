/**
 * Extract client IP address from request
 * Handles proxies, load balancers, and CDNs
 */
export function extractClientIP(req) {
  // Priority order for IP extraction
  const ipSources = [
    // Cloudflare
    req.headers['cf-connecting-ip'],

    // Standard proxy headers
    req.headers['x-forwarded-for']?.split(',')[0]?.trim(),
    req.headers['x-real-ip'],

    // AWS/Azure load balancers
    req.headers['x-client-ip'],
    req.headers['x-cluster-client-ip'],

    // Fastly CDN
    req.headers['fastly-client-ip'],

    // Akamai
    req.headers['true-client-ip'],

    // Direct connection
    req.socket?.remoteAddress,
    req.connection?.remoteAddress,
    req.info?.remoteAddress,
  ];

  // Find first valid IP
  for (const ip of ipSources) {
    if (ip && isValidIP(ip)) {
      // Remove IPv6 prefix if present
      return ip.replace(/^::ffff:/, '');
    }
  }

  return null;
}

/**
 * Validate IP address format (IPv4 or IPv6)
 */
export function isValidIP(ip) {
  if (!ip || typeof ip !== 'string') return false;

  // Remove IPv6 prefix
  const cleanIP = ip.replace(/^::ffff:/, '');

  // IPv4 regex
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;

  // IPv6 regex (simplified)
  const ipv6Regex = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;

  if (ipv4Regex.test(cleanIP)) {
    // Validate IPv4 octets
    const octets = cleanIP.split('.');
    return octets.every(octet => {
      const num = parseInt(octet, 10);
      return num >= 0 && num <= 255;
    });
  }

  return ipv6Regex.test(cleanIP);
}

/**
 * Check if IP is localhost/private
 */
export function isPrivateIP(ip) {
  if (!ip) return false;

  const cleanIP = ip.replace(/^::ffff:/, '');

  // Localhost
  if (cleanIP === '127.0.0.1' || cleanIP === '::1' || cleanIP === 'localhost') {
    return true;
  }

  // Private IPv4 ranges
  const privateRanges = [
    /^10\./,                    // 10.0.0.0/8
    /^172\.(1[6-9]|2\d|3[01])\./, // 172.16.0.0/12
    /^192\.168\./,               // 192.168.0.0/16
    /^169\.254\./,               // Link-local
  ];

  return privateRanges.some(range => range.test(cleanIP));
}
