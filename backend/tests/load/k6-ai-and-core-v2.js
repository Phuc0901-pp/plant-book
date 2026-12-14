import http from 'k6/http';
import { check, group, sleep } from 'k6';

const BASE_URL = (__ENV.K6_BASE_URL || 'http://127.0.0.1:3100').replace(/\/+$/, '');
const JWT_TOKEN = __ENV.K6_JWT_TOKEN || '';
const ALLOW_STAGING_LOAD = __ENV.ALLOW_STAGING_LOAD === '1';

const isLocalTarget = /^https?:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal)(:\d+)?(\/|$)/i.test(BASE_URL);
if (!isLocalTarget && !ALLOW_STAGING_LOAD) {
  throw new Error(`Blocked non-local target URL: ${BASE_URL}`);
}

export const options = {
  stages: [
    { duration: '4s', target: 6 },
    { duration: '12s', target: 10 },
    { duration: '4s', target: 0 }
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{kind:core}': ['p(95)<500'],
    'http_req_duration{kind:ai_stream}': ['p(95)<1500']
  }
};

export default function runV21LoadSuite() {
  group('core_api', () => {
    const healthRes = http.get(`${BASE_URL}/api/health`, { tags: { kind: 'core' } });
    check(healthRes, {
      'health 200': (r) => r.status === 200
    });

    if (JWT_TOKEN) {
      const headers = {
        Authorization: `Bearer ${JWT_TOKEN}`,
        'Content-Type': 'application/json'
      };

      const farmsRes = http.get(`${BASE_URL}/api/farms`, { headers, tags: { kind: 'core' } });
      check(farmsRes, {
        'farms 200': (r) => r.status === 200
      });

      const plantsRes = http.get(`${BASE_URL}/api/plants?pagination=cursor&limit=20&fields=summary`, { headers, tags: { kind: 'core' } });
      check(plantsRes, {
        'plants 200': (r) => r.status === 200
      });
    }
  });

  if (JWT_TOKEN && __ITER === 0 && __VU <= 8) {
    group('ai_stream_api', () => {
      const headers = {
        Authorization: `Bearer ${JWT_TOKEN}`,
        'Content-Type': 'application/json'
      };
      const aiRes = http.post(
        `${BASE_URL}/api/ai/chat/stream`,
        JSON.stringify({ message: '1+1 = mấy?' }),
        { headers, tags: { kind: 'ai_stream' } }
      );
      check(aiRes, {
        'ai stream 200': (r) => r.status === 200,
        'ai stream sse done': (r) => String(r.body || '').includes('event: done')
      });
    });
  }

  sleep(0.35);
}
