const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, '..', 'public');
const downloadsDir = path.join(__dirname, '..', 'downloads');
const configDir = path.join(__dirname, '..', 'config');
fs.mkdirSync(downloadsDir, { recursive: true });
fs.mkdirSync(configDir, { recursive: true });
const ytDlpConfig = path.join(configDir, 'yt-dlp.conf');
const ytDlpConfigMp3 = path.join(configDir, 'yt-dlp-mp3.conf');

const contentTypeByExt = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function getContentType(filePath) {
  return contentTypeByExt[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function handleDownload(req, res) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 1e6) req.destroy(); // 防止过大请求
  });

  req.on('end', () => {
    let url = '';
    let format = 'mp4';
    try {
      const parsed = JSON.parse(body || '{}');
      url = (parsed.url || '').trim();
      format = (parsed.format || 'mp4').toLowerCase() === 'mp3' ? 'mp3' : 'mp4';
    } catch (e) {
      return sendJson(res, 400, { error: 'JSON 格式不正确' });
    }

    if (!url) return sendJson(res, 400, { error: '缺少 url' });
    if (!/^https?:\/\//i.test(url)) return sendJson(res, 400, { error: '仅支持 http/https 链接' });

    const configLocation = format === 'mp3' ? ytDlpConfigMp3 : ytDlpConfig;
    const outputTemplate = path.join(downloadsDir, '%(title)s.%(ext)s');
    // 立即返回流式输出
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
    });
    res.write(`开始下载 (${format.toUpperCase()})...\n`);

    const yt = spawn('yt-dlp', ['--config-location', configLocation, '-o', outputTemplate, url], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const writeSafe = (chunk) => {
      if (!res.writableEnded) res.write(chunk);
    };

    yt.stdout.on('data', (d) => {
      writeSafe(d);
    });

    yt.stderr.on('data', (d) => {
      writeSafe(d);
    });

    yt.on('error', (err) => {
      writeSafe(`启动 yt-dlp 失败: ${err.message}\nSTATUS:FAIL\n`);
      if (!res.writableEnded) res.end();
    });

    yt.on('close', (code) => {
      const statusLine = code === 0 ? 'STATUS:OK\n' : `STATUS:FAIL CODE ${code}\n`;
      writeSafe(`\n${statusLine}`);
      if (!res.writableEnded) res.end();
    });
  });
}

const server = http.createServer((req, res) => {
  const cleanedPath = req.url.split('?')[0];

  if (req.method === 'POST' && cleanedPath === '/api/download') {
    return handleDownload(req, res);
  }

  let filePath = path.join(publicDir, cleanedPath === '/' ? 'index.html' : cleanedPath);

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }

    if (stats.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(500);
        return res.end('Server error');
      }

      res.writeHead(200, { 'Content-Type': getContentType(filePath) });
      res.end(data);
    });
  });
});

server.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
