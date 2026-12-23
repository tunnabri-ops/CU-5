'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { review } = require('./index');

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function createServer() {
  return http.createServer((req, res) => {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      const file = path.join(__dirname, '..', 'public', 'index.html');
      return send(res, 200, fs.readFileSync(file, 'utf8'), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && req.url === '/health') {
      return send(res, 200, JSON.stringify({ ok: true, service: 'cu5' }));
    }
    if (req.method === 'POST' && req.url === '/api/review') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        let input;
        try { input = JSON.parse(body); } catch {
          return send(res, 400, JSON.stringify({ ok: false, error: 'body must be JSON' }));
        }
        const plan = input.plan || input;
        const result = review(plan, { snapshot: input.snapshot, vars: input.vars });
        return send(res, result.ok ? 200 : 422, JSON.stringify(result));
      });
      return;
    }
    return send(res, 404, JSON.stringify({ ok: false, error: 'not found' }));
  });
}

function startServer(port = 4175) {
  const server = createServer();
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

module.exports = { createServer, startServer };
