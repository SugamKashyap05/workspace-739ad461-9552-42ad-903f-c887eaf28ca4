/**
 * Validate that a URL is safe for FFmpeg to fetch.
 * Blocks: file://, data:, javascript:, and private/internal IP addresses.
 * Uses the same private-IP detection logic as the stream proxy route.
 */
export function validateStreamUrl(url: string): { valid: boolean; reason?: string } {
  try {
    const parsed = new URL(url);

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, reason: `Unsupported protocol: ${parsed.protocol}` };
    }

    const hostname = parsed.hostname;
    const privateRanges = [
      /^127\./,
      /^10\./,
      /^172\.(1[6-9]|2\d|3[01])\./,
      /^192\.168\./,
      /^169\.254\./,
      /^0\./,
      /^::1$/,
      /^fe80:/,
    ];

    if (hostname === 'localhost' || privateRanges.some((re) => re.test(hostname))) {
      return { valid: false, reason: `Private/internal address blocked: ${hostname}` };
    }

    return { valid: true };
  } catch {
    return { valid: false, reason: 'Invalid URL' };
  }
}
