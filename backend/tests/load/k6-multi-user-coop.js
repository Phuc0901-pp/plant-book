import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.K6_BASE_URL || 'http://127.0.0.1:10000').replace(/\/+$/, '');
const ALLOW_STAGING_LOAD = __ENV.ALLOW_STAGING_LOAD === '1';
const isLocalTarget = /^https?:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal)(:\d+)?(\/|$)/i.test(BASE_URL);
if (!isLocalTarget && !ALLOW_STAGING_LOAD) {
  throw new Error(`Blocked non-local target URL: ${BASE_URL}. Only localhost/127.0.0.1/host.docker.internal allowed unless ALLOW_STAGING_LOAD=1.`);
}

let USER_TOKENS = [];
let FARM_IDS = [];
try { USER_TOKENS = JSON.parse(__ENV.K6_USER_TOKENS_JSON || '[]'); } catch (_) { USER_TOKENS = []; }
try { FARM_IDS = JSON.parse(__ENV.K6_FARM_IDS_JSON || '[]'); } catch (_) { FARM_IDS = []; }

const TARGET_VUS = Math.max(1, parseInt(__ENV.K6_TARGET_VUS || '50', 10) || 50);

export const options = {
  stages: [
    { duration: '15s', target: Math.max(5, Math.ceil(TARGET_VUS / 4)) },
    { duration: '45s', target: TARGET_VUS },
    { duration: '15s', target: 0 }
  ],
  thresholds: {
    http_req_failed: ['rate<0.005'],
    http_req_duration: ['p(95)<250']
  }
};

export default function runCoopMultiUserLoad() {
  const healthRes = http.get(`${BASE_URL}/api/health`);
  check(healthRes, { 'health 200': (r) => r.status === 200 });

  if (Array.isArray(USER_TOKENS) && USER_TOKENS.length > 0) {
    const idx = __VU % USER_TOKENS.length;
    const token = USER_TOKENS[idx];
    const farmId = (Array.isArray(FARM_IDS) && FARM_IDS.length > 0) ? FARM_IDS[idx % FARM_IDS.length] : 1;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const farmsRes = http.get(`${BASE_URL}/api/farms`, { headers });
    check(farmsRes, { 'coop farms 200': (r) => r.status === 200 });

    const plantsRes = http.get(`${BASE_URL}/api/plants?farm_id=${farmId}`, { headers });
    check(plantsRes, { 'coop plants 200': (r) => r.status === 200 });

    const iotRes = http.get(`${BASE_URL}/api/farms/${farmId}/iot-data`, { headers });
    check(iotRes, { 'coop iot ok': (r) => r.status === 200 || r.status === 404 });

    const notifRes = http.get(`${BASE_URL}/api/notifications?limit=10`, { headers });
    check(notifRes, { 'coop alerts 200': (r) => r.status === 200 });
  }

  sleep(0.25);
}
