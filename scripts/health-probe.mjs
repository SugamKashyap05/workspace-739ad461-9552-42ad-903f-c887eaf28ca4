const baseUrl = process.env.HEALTH_PROBE_BASE_URL || 'http://localhost:1919';
const secret = process.env.HEALTH_PROBE_SECRET;

if (!secret || secret.length < 32) {
  console.error('HEALTH_PROBE_SECRET must be set and at least 32 characters long.');
  process.exit(1);
}

const response = await fetch(`${baseUrl}/api/internal/health-probe`, {
  headers: {
    'x-health-probe-secret': secret,
  },
});

const body = await response.text();
console.log(body);

if (!response.ok) {
  process.exit(1);
}
