import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.K6_BASE_URL || 'http://127.0.0.1:10000').replace(/\/+$/, '');
const JWT_TOKEN = __ENV.K6_JWT_TOKEN || '';
const FARM_ID = __ENV.K6_FARM_ID || '1';
const IOT_DEVICE_TOKEN = __ENV.K6_IOT_DEVICE_TOKEN || '';
const ALLOW_STAGING_LOAD = __ENV.ALLOW_STAGING_LOAD === '1';

const isLocalTarget = /^https?:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal)(:\d+)?(\/|$)/i.test(BASE_URL);
if (!isLocalTarget && !ALLOW_STAGING_LOAD) {
  throw new Error(`Blocked non-local target URL: ${BASE_URL}. Set ALLOW_STAGING_LOAD=1 only for authorized staging.`);
}

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '30s', target: 50 },
    { duration: '15s', target: 0 }
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<250']
  }
};

export default function runCoreAndIotLoad() {
  const healthRes = http.get(`${BASE_URL}/api/health`);
  check(healthRes, {
    'health status 200': (r) => r.status === 200
  });

  if (JWT_TOKEN) {
    const headers = {
      Authorization: `Bearer ${JWT_TOKEN}`,
      'Content-Type': 'application/json'
    };

    const farmsRes = http.get(`${BASE_URL}/api/farms`, { headers });
    check(farmsRes, {
      'farms read 200': (r) => r.status === 200
    });

    const plantsRes = http.get(`${BASE_URL}/api/plants?farm_id=${FARM_ID}`, { headers });
    check(plantsRes, {
      'plants read 200': (r) => r.status === 200
    });

    const iotReadRes = http.get(`${BASE_URL}/api/farms/${FARM_ID}/iot-data`, { headers });
    check(iotReadRes, {
      'iot data read ok': (r) => r.status === 200 || r.status === 404
    });

    const alertsRes = http.get(`${BASE_URL}/api/notifications?limit=10`, { headers });
    check(alertsRes, {
      'alerts read 200': (r) => r.status === 200
    });

    const telemetryStatusRes = http.get(`${BASE_URL}/api/notifications/telemetry-status`, { headers });
    check(telemetryStatusRes, {
      'telemetry status ok': (r) => r.status === 200
    });
  }

  if (IOT_DEVICE_TOKEN) {
    const ingestRes = http.post(
      `${BASE_URL}/api/devices/telemetry-ingest`,
      JSON.stringify({
        farm_id: Number(FARM_ID),
        soil_moisture: 52.4,
        air_temp: 29.8,
        water_ph: 6.5
      }),
      {
        headers: {
          'Content-Type': 'application/json',
          'x-device-token': IOT_DEVICE_TOKEN
        }
      }
    );
    check(ingestRes, {
      'iot ingest ok': (r) => r.status === 200 || r.status === 201 || r.status === 202
    });
  }

  sleep(0.3);
}
