import { lookupService } from '../services/lookupService.js';
import { extractClientIP, isValidIP, isPrivateIP } from '../utils/ipExtractor.js';

/**
 * Auto-detect client IP and return geolocation (IPStack-like)
 * GET /
 */
export async function autoDetectIP(req, res) {
  try {
    const clientIP = extractClientIP(req);

    if (!clientIP) {
      return res.status(400).json({
        error: 'Unable to determine client IP address',
      });
    }

    // Check if IP is localhost/private
    if (isPrivateIP(clientIP)) {
      return res.status(400).json({
        error: 'Cannot lookup private/localhost IP address',
        ip: clientIP,
        message: 'You are accessing from localhost. To test: use curl -H "X-Forwarded-For: 8.8.8.8" http://localhost:3000/ or deploy to a server',
        hint: 'Use /lookup?ip=8.8.8.8 to test with a public IP',
      });
    }

    const geoData = await lookupService.lookup(clientIP);

    if (!geoData) {
      return res.status(404).json({
        error: 'IP address not found in database',
        ip: clientIP,
      });
    }

    return res.json(geoData);
  } catch (error) {
    console.error('Lookup error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
}

/**
 * Lookup specific IP address
 * GET /lookup?ip=x.x.x.x
 */
export async function lookupIP(req, res) {
  try {
    const { ip } = req.query;

    if (!ip) {
      return res.status(400).json({
        error: 'IP address is required',
        usage: '/lookup?ip=x.x.x.x',
      });
    }

    if (!isValidIP(ip)) {
      return res.status(400).json({
        error: 'Invalid IP address format',
        ip,
      });
    }

    const geoData = await lookupService.lookup(ip);

    if (!geoData) {
      return res.status(404).json({
        error: 'IP address not found in database',
        ip,
      });
    }

    return res.json(geoData);
  } catch (error) {
    console.error('Lookup error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
}
