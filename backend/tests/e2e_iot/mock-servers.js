const http = require('http');

function readRequestBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

function listenServer(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve(addr.port);
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
  });
}

async function startMockServers() {
  const captured = [];

  function recordRequest(serverName, req, rawBody) {
    let parsedBody = null;
    if (rawBody) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch (_) {
        parsedBody = null;
      }
    }
    captured.push({
      serverName,
      method: req.method,
      url: req.url,
      headers: { ...req.headers },
      rawBody,
      body: parsedBody,
      timestamp: new Date().toISOString()
    });
  }

  const axistechHtmlServer = http.createServer(async (req, res) => {
    const rawBody = await readRequestBody(req);
    recordRequest('axistechHtml', req, rawBody);
    const reqPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && reqPath === '/axistech/embed/dev_ok') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><html><head><title>AxisTech Embed Device</title></head><body><h1>AxisTech Live Page</h1><div id="device-status">ONLINE</div></body></html>');
    }

    if (req.method === 'POST' && reqPath === '/axistech/embed/post_ok') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><html><head><title>AxisTech POST Page</title></head><body><h1>AxisTech POST Embed</h1></body></html>');
    }

    if (reqPath === '/axistech/embed/error401') {
      res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><html><body><h1>401 Unauthorized</h1></body></html>');
    }

    if (reqPath === '/axistech/embed/error500') {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><html><body><h1>500 Internal Server Error</h1></body></html>');
    }

    if (reqPath === '/axistech/embed/redirect-private') {
      res.writeHead(302, { Location: 'http://10.0.0.1/secret' });
      return res.end();
    }

    if (reqPath === '/axistech/embed/redirect-loopback') {
      res.writeHead(302, { Location: 'http://127.0.0.1:1/secret' });
      return res.end();
    }

    if (reqPath === '/axistech/embed/redirect-192') {
      res.writeHead(302, { Location: 'http://192.168.1.1/admin' });
      return res.end();
    }

    if (reqPath === '/axistech/embed/redirect-self') {
      res.writeHead(302, { Location: '/axistech/embed/dev_ok' });
      return res.end();
    }

    if (req.method === 'GET' && reqPath === '/axistech/embed/slow') {
      const parsedSlowUrl = new URL(req.url, 'http://127.0.0.1');
      const delayMs = Math.min(10000, Math.max(50, Number(parsedSlowUrl.searchParams.get('delayMs') || 3000)));
      const timer = setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<!DOCTYPE html><html><body><h1>Slow Response</h1></body></html>');
        }
      }, delayMs);
      res.on('close', () => clearTimeout(timer));
      return;
    }

    if (req.method === 'GET' && reqPath === '/axistech/embed/oversized') {
      const largeBody = '<!DOCTYPE html><html><body>' + 'A'.repeat(2300000) + '</body></html>';
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': String(Buffer.byteLength(largeBody))
      });
      return res.end(largeBody);
    }

    if (req.method === 'GET' && reqPath === '/logo.png') {
      const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': String(pngBytes.length) });
      return res.end(pngBytes);
    }

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<html><body>Not Found</body></html>');
  });

  const tbsgagtechServer = http.createServer(async (req, res) => {
    const rawBody = await readRequestBody(req);
    recordRequest('tbsgagtech', req, rawBody);
    const reqPath = (req.url || '/').split('?')[0];
    const nowIso = new Date().toISOString();

    if (req.method === 'GET' && reqPath === '/tbsgagtech/v1/modules/devices/dev_sample123') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'"
      });
      return res.end('<!DOCTYPE html><html><head><title>TBSG AgTech Device</title></head><body><div id="tbsg-app">dev_sample123</div></body></html>');
    }

    if (req.method === 'GET' && reqPath === '/api/tbsgagtech/v1/modules/devices/dev_sample123') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        namespace: 'tbsgagtech',
        token: 'dev_sample123',
        ui_url: '/tbsgagtech/v1/modules/devices/dev_sample123',
        embed_url: '/tbsgagtech/v1/modules/devices/dev_sample123?embed=1',
        device: {
          id: 'dev-tbsg-01',
          name: 'TanBao Weather Station A23',
          external_id: '79DAAFB4',
          source_code: 'weather',
          comm_type: 'wifi',
          active: true
        },
        metadata: {
          battery_level: 95,
          signal_strength_dbm: -66,
          reading_interval: '17 mins',
          last_reported_utc: nowIso
        },
        power_state: {
          status: 'ON',
          reason: 'Active'
        },
        available_metrics: ['temperature', 'humidity', 'wind_speed', 'rainfall', 'solar_radiation', 'uv_index'],
        geolocation: {
          coordinates: {
            latitude: 11.690077,
            longitude: 106.849446
          }
        },
        table: {
          page: 1,
          page_size: 10,
          total: 6,
          rows: [
            { metric: 'temperature', value: 29.8, unit: '°C', depth_level: 0, timestamp_utc: nowIso },
            { metric: 'humidity', value: 71.5, unit: '%', depth_level: 0, timestamp_utc: nowIso },
            { metric: 'wind_speed', value: 12.4, unit: 'km/h', depth_level: 0, timestamp_utc: nowIso },
            { metric: 'rainfall', value: 0.4, unit: 'mm', depth_level: 0, timestamp_utc: nowIso },
            { metric: 'solar_radiation', value: 645, unit: 'W/m²', depth_level: 0, timestamp_utc: nowIso },
            { metric: 'uv_index', value: 6.1, unit: 'index', depth_level: 0, timestamp_utc: nowIso }
          ]
        },
        chart: {
          metric: 'temperature',
          unit: '°C',
          points: [{ t: nowIso, v: 29.8 }]
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/tbsgagtech/v1/modules/forecast/fcp_sample123') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'"
      });
      return res.end('<!DOCTYPE html><html><head><title>TBSG AgTech Forecast</title></head><body><div id="tbsg-forecast">fcp_sample123</div></body></html>');
    }

    if (req.method === 'GET' && reqPath === '/api/tbsgagtech/v1/modules/forecast/fcp_sample123') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        namespace: 'tbsgagtech',
        token: 'fcp_sample123',
        ui_url: '/tbsgagtech/v1/modules/forecast/fcp_sample123',
        embed_url: '/tbsgagtech/v1/modules/forecast/fcp_sample123?embed=1',
        current: {
          time_utc: nowIso,
          temperature: 30.1,
          humidity: 68.0,
          wind_speed: 11.2,
          precipitation_1h: 0.2,
          pressure: 1011.0,
          uv_index: 5.5,
          dew_point: 23.4,
          symbol: 'partlycloudy_day'
        },
        location: {
          name: 'TanBao Forecast Target',
          latitude: 11.690077,
          longitude: 106.849446,
          elevation: 45,
          time_zone: 'Asia/Ho_Chi_Minh'
        },
        table: {
          page: 1,
          page_size: 10,
          total: 1,
          rows: [
            {
              time_utc: nowIso,
              time_local: '2026-12-02 14:00',
              symbol: 'partlycloudy_day',
              metric: 'temperature',
              value: 30.1,
              unit: '°C',
              precipitation_1h: 0.2,
              wind_speed: 11.2
            }
          ]
        },
        chart: {
          metric: 'temperature',
          unit: '°C',
          chart_type: 'line',
          points: [{ t: nowIso, v: 30.1 }]
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/html-csp-blocked') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "frame-ancestors 'self'"
      });
      return res.end('<!DOCTYPE html><html><body>CSP Blocked</body></html>');
    }

    if (req.method === 'GET' && reqPath === '/html-sameorigin-blocked') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Frame-Options': 'SAMEORIGIN'
      });
      return res.end('<!DOCTYPE html><html><body>SAMEORIGIN Blocked</body></html>');
    }

    if (req.method === 'GET' && reqPath === '/api/tbsgagtech/v1/modules/devices/dev_proto_test') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end('{"namespace":"tbsgagtech","token":"dev_x","extra_untrusted":{"__proto__":{"polluted":true}},"table":{"rows":[{"metric":"temperature","value":25.5,"unit":"°C","timestamp_utc":"2026-12-02T05:00:00.000Z"}]}}');
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'NOT_FOUND' }));
  });

  const axistechCloudServer = http.createServer(async (req, res) => {
    const rawBody = await readRequestBody(req);
    recordRequest('axistechCloud', req, rawBody);
    const reqPath = (req.url || '/').split('?')[0];
    const nowIso = new Date().toISOString();

    if (req.method === 'GET' && reqPath === '/axistech/cloud/weather') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          time: nowIso,
          temperature: '29.80',
          humidity: '71.5',
          rainfall: '0.4',
          atmos_pressure: '1010.2',
          msl_pressure: '1012.4',
          deltaT: '4.2',
          dewPoint: '23.9',
          wind_speed: '12.4',
          windDirection: 'NNE',
          solarRadiation: '645',
          uvIndex: '6.1'
        },
        timeSegments: {
          earliestDate: '2025-12-02T00:00:00.000Z',
          latestDate: nowIso
        },
        metadata: {
          time: nowIso,
          batteryLevel: '95',
          signalStrength: '-66',
          readingInterval: '17 mins'
        },
        uom: {
          'recentData.temperature': '°C',
          'recentData.humidity': '%',
          'recentData.rainfall': 'mm',
          'recentData.wind_speed': 'km/h',
          'recentData.solarRadiation': 'W/m²',
          'recentData.uvIndex': 'index',
          'recentData.dewPoint': '°C',
          'recentData.deltaT': '°C'
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/soilprobe') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          '1': { temperature: '29.50', vic: '1377', moist: '28.30' },
          '2': { temperature: '29.70', vic: '1404', moist: '33.40' },
          '3': { temperature: '30.30', vic: '957', moist: '10.90' },
          time: nowIso
        },
        timeSegments: {
          earliestDate: '2025-12-09T03:27:08.000Z',
          latestDate: nowIso
        },
        metadata: {
          time: nowIso,
          batteryLevel: '35',
          signalStrength: '-92',
          readingInterval: '36 mins'
        },
        uom: {
          'timeSeriesData.temperature': '°C',
          'timeSeriesData.moisture': '%',
          'timeSeriesData.vic': 'VIC'
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/waterflow') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          time: nowIso,
          waterVolume: '14.5',
          cumulativeWater: '81.5',
          battery: '88',
          sensor: 'active'
        },
        timeSegments: {
          earliestDate: '2025-12-09T00:00:00.000Z',
          latestDate: nowIso
        },
        metadata: {
          time: nowIso,
          batteryLevel: '88',
          signalStrength: '-74',
          readingInterval: '15 mins'
        },
        uom: {
          'recentData.waterVolume': 'L/min',
          'recentData.cumulativeWater': 'm³'
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/sentinel1970') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {},
        timeSegments: {
          earliestDate: nowIso,
          latestDate: '1970-01-01T00:00:00.000Z'
        },
        metadata: {
          time: null,
          batteryLevel: null,
          signalStrength: null,
          readingInterval: null
        },
        uom: {
          'recentData.rawDistance': 'm',
          'recentData.fluidLevel': 'm',
          'recentData.full': '%'
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/waterlevel') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          time: nowIso,
          rawDistance: '1.42',
          fluidLevel: '3.58',
          full: '71.6'
        },
        timeSegments: {
          earliestDate: '2025-12-09T00:00:00.000Z',
          latestDate: nowIso
        },
        metadata: {
          time: nowIso,
          batteryLevel: '91',
          signalStrength: '-72',
          readingInterval: '15 mins'
        },
        uom: {
          'recentData.rawDistance': 'm',
          'recentData.fluidLevel': 'm',
          'recentData.full': '%'
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/generic/telemetry') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        temperature: 27.8,
        humidity: 76.2,
        soil_moisture: 54.0,
        water_ph: 6.7,
        timestamp: nowIso
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/malformed-values') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          time: nowIso,
          temperature: 'NaN',
          humidity: '--',
          rainfall: null
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/invalid-wind') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          time: nowIso,
          temperature: '28.0',
          windDirection: 'INVALID_DIR'
        }
      }));
    }

    if (req.method === 'GET' && reqPath === '/axistech/cloud/minimal') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        recentData: {
          temperature: '27.4',
          humidity: '68.0'
        }
      }));
    }

    if (req.method === 'POST' && reqPath === '/axistech/cloud/batch') {
      const apiKey = req.headers['x-api-key'];
      if (!apiKey) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Missing X-API-Key' }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        results: [
          {
            status: 200,
            body: {
              recentData: {
                time: nowIso,
                temperature: '30.20',
                humidity: '69.0',
                windSpeed: '10.5',
                windDirection: 'NNE',
                solarRadiation: '710',
                uvIndex: '7.0',
                dewPoint: '23.4',
                deltaT: '4.6'
              },
              metadata: {
                time: nowIso,
                batteryLevel: '94',
                signalStrength: '-64'
              },
              uom: {
                'recentData.temperature': '°C',
                'recentData.humidity': '%'
              }
            }
          }
        ]
      }));
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'NOT_FOUND' }));
  });

  const xiaomaServer = http.createServer(async (req, res) => {
    const rawBody = await readRequestBody(req);
    recordRequest('xiaoma', req, rawBody);
    const reqPath = (req.url || '/').split('?')[0];
    let bodyObj = {};
    try {
      bodyObj = rawBody ? JSON.parse(rawBody) : {};
    } catch (_) {
      bodyObj = {};
    }

    if (req.method === 'POST' && reqPath === '/v6/device_chunk/end_data/one') {
      const token = req.headers['token'] || '';
      const mac = String(bodyObj.mac || '').trim();

      if (!token || token === 'xm-expired-token') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1005, msg: 'Token expired or missing', data: null }));
      }
      if (mac === 'NO_DATA_MAC') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1001, msg: 'Data does not exist', data: null }));
      }
      if (mac === 'RATE_LIMIT_MAC') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 90003, msg: 'Rate limit exceeded', data: null }));
      }
      if (mac === 'BAD_PARAM_MAC') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1000, msg: 'Parameter verification failed', data: null }));
      }
      if (mac === 'EPOCH_NEG_MAC') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          error_code: 0,
          msg: 'ok',
          data: {
            mac: '868956040789855',
            data: [
              { address: '1', data_class: 'temperature', mac: '868956040789855', number: '-5.25', time: '1970-01-01T00:00:00' }
            ]
          }
        }));
      }

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        error_code: 0,
        msg: 'ok',
        data: {
          mac: ' 868956040789855',
          data: [
            { address: '1', data_class: 'soil_temperature', mac: ' 868956040789855', number: '26.4', time: '2026-11-26T16:09:16' },
            { address: '1', data_class: 'soil_humidity', mac: ' 868956040789855', number: '58.2', time: '2026-11-26T16:09:16' },
            { address: '2', data_class: 'soil_humidity', mac: ' 868956040789855', number: '62.5', time: '2026-11-26T16:09:16' },
            { address: '3', data_class: 'soil_humidity', mac: ' 868956040789855', number: '66.1', time: '2026-11-26T16:09:16' },
            { address: '1', data_class: 'soil_ph', mac: ' 868956040789855', number: '6.4', time: '2026-11-26T16:09:16' },
            { address: '1', data_class: 'soil_ec', mac: ' 868956040789855', number: '1150', time: '2026-11-26T16:09:16' },
            { address: '1', data_class: 'temperature', mac: ' 868956040789855', number: '29.4', time: '2026-11-26T16:09:16' },
            { address: '1', data_class: 'humidity', mac: ' 868956040789855', number: '74.0', time: '2026-11-26T16:09:16' }
          ]
        }
      }));
    }

    if (req.method === 'POST' && reqPath === '/v6/device_chunk/interval_one') {
      const token = req.headers['token'] || '';
      if (!token) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1005, msg: 'Token missing', data: null }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        error_code: 0,
        msg: 'ok',
        data: {
          mac: ' 868956040789855',
          data: [
            { address: '1', data_class: 'temperature', mac: ' 868956040789855', number: '28.9', time: '2026-11-26T15:09:16' },
            { address: '1', data_class: 'temperature', mac: ' 868956040789855', number: '29.4', time: '2026-11-26T16:09:16' }
          ]
        }
      }));
    }

    if (req.method === 'POST' && reqPath === '/v6/device_chunk/interval_one_mean') {
      const token = req.headers['token'] || '';
      if (!token) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1005, msg: 'Token missing', data: null }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        error_code: 0,
        msg: 'ok',
        request: 'POST /v6/device_chunk/interval_one',
        data: [
          { mean_number: 27.1, time: '2026-11-26T14:00:00+08:00' },
          { mean_number: 28.5, time: '2026-11-26T15:00:00+08:00' }
        ]
      }));
    }

    if (req.method === 'POST' && reqPath === '/v6/special_device/insect_kill_all') {
      const token = req.headers['token'] || '';
      if (!token) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1005, msg: 'Token missing', data: null }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        error_code: 0,
        msg: 'ok',
        request: 'POST /v6/special_device/insect_kill_all',
        data: [
          {
            description: '频振式杀虫灯',
            device_data: {
              alarm: 0,
              battery_voltage: 12.6,
              humidity: 65,
              kill_bugs: 69,
              lamp_status: 1,
              mac: '865328069328598',
              signal_number: 24,
              sleet: 0,
              solar_panel_voltage: 18.2,
              temperature: 25,
              update_time: '2026-11-26 15:03:43'
            },
            farm_id: 195,
            mac: '865328069328598',
            type: 9
          }
        ]
      }));
    }

    if (req.method === 'POST' && reqPath === '/v6/special_device/all') {
      const token = req.headers['token'] || '';
      if (!token) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error_code: 1005, msg: 'Token missing', data: null }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        error_code: 0,
        msg: 'ok',
        data: [
          {
            mac: ' 865328069328598',
            device_name: 'Trap Lamp #1',
            kill_bugs: 42,
            lamp_status: 1,
            battery_voltage: 12.6,
            time: '2026-11-26T16:09:16'
          }
        ]
      }));
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error_code: 1001, msg: 'Endpoint not found' }));
  });

  const [axistechHtmlPort, tbsgagtechPort, axistechCloudPort, xiaomaPort] = await Promise.all([
    listenServer(axistechHtmlServer),
    listenServer(tbsgagtechServer),
    listenServer(axistechCloudServer),
    listenServer(xiaomaServer)
  ]);

  return {
    servers: {
      axistechHtml: axistechHtmlServer,
      tbsgagtech: tbsgagtechServer,
      axistechCloud: axistechCloudServer,
      xiaoma: xiaomaServer
    },
    ports: {
      axistechHtml: axistechHtmlPort,
      tbsgagtech: tbsgagtechPort,
      axistechCloud: axistechCloudPort,
      xiaoma: xiaomaPort
    },
    baseUrls: {
      axistechHtml: `http://127.0.0.1:${axistechHtmlPort}`,
      tbsgagtech: `http://127.0.0.1:${tbsgagtechPort}`,
      axistechCloud: `http://127.0.0.1:${axistechCloudPort}`,
      xiaoma: `http://127.0.0.1:${xiaomaPort}`
    },
    getCapturedRequests(serverName) {
      if (!serverName) return captured.slice();
      return captured.filter((item) => item.serverName === serverName);
    },
    clearCapturedRequests() {
      captured.length = 0;
    },
    async stop() {
      await Promise.all([
        closeServer(axistechHtmlServer),
        closeServer(tbsgagtechServer),
        closeServer(axistechCloudServer),
        closeServer(xiaomaServer)
      ]);
    }
  };
}

module.exports = {
  startMockServers
};
