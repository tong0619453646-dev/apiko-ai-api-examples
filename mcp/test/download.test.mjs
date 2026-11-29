import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApikoClient } from '../dist/client.js';
import { ApikoError } from '../dist/http.js';
import { publicDownloadConnector } from '../dist/public-url.js';

const START = 'https://public.example.com/image.png';
const PUBLIC_IP = { address: '93.184.216.34', family: 4 };

test('public downloads pin the checked address while retaining the TLS hostname', async () => {
  let lookups = 0;
  const connector = publicDownloadConnector(async () => {
    lookups++;
    return [PUBLIC_IP];
  }, (options, callback) => {
    assert.equal(options.hostname, PUBLIC_IP.address);
    assert.equal(options.servername, 'public.example.com');
    callback(null, {});
  });
  await new Promise((resolve, reject) => connector({ hostname: 'public.example.com', protocol: 'https:', port: '443' },
    (error) => error ? reject(error) : resolve()));
  assert.equal(lookups, 1);
});

test('a private DNS answer at connection time never reaches the socket connector', async () => {
  const connector = publicDownloadConnector(async () => [{ address: '127.0.0.1', family: 4 }],
    () => assert.fail('private address reached socket connector'));
  await assert.rejects(new Promise((resolve, reject) => connector(
    { hostname: 'public.example.com', protocol: 'https:', port: '443' },
    (error) => error ? reject(error) : resolve())), /Private/);
});

function client(fetchImpl, lookupAll = async () => [PUBLIC_IP]) {
  return new ApikoClient({ baseUrl: 'https://api.apiko.app', siteUrl: 'https://apiko.app' }, fetchImpl, lookupAll);
}

function redirect(location, cancel) {
  return new Response(new ReadableStream({ cancel }), { status: 302, headers: { location } });
}

test('downloadPublic refuses invalid, credentialed and local URLs before fetching', async () => {
  const downloader = client(() => assert.fail('unexpected fetch'), () => assert.fail('unexpected DNS lookup'));
  for (const [url, error] of [
    ['file:///etc/hosts', /Only http/],
    ['https://user:password@public.example.com/image.png', /embedded credentials/],
    ['http://metadata./image.png', /Private/],
    ['http://localhost./image.png', /Private/],
    ['http://[febf::1]/image.png', /Private/],
  ]) {
    await assert.rejects(downloader.downloadPublic(url, 10), error);
  }
});

test('downloadPublic cancels redirects to private or loopback addresses', async () => {
  for (const location of ['http://10.0.0.8/image.png', 'http://127.0.0.2/image.png', 'http://[::1]/image.png']) {
    let canceled = false;
    const downloader = client(async (url, init) => {
      assert.equal(url, START);
      assert.equal(init.redirect, 'manual');
      return redirect(location, () => { canceled = true; });
    });
    await assert.rejects(downloader.downloadPublic(START, 10), /Private/);
    assert.equal(canceled, true);
  }
});

test('downloadPublic rejects mixed DNS answers if any address is private', async () => {
  for (const [address, family] of [['100.127.0.1', 4], ['fd00::1', 6], ['0:0:0:0:0:ffff:7f00:1', 6]]) {
    const downloader = client(() => assert.fail('unexpected fetch'), async (hostname, options) => {
      assert.equal(hostname, 'public.example.com');
      assert.deepEqual(options, { all: true });
      return [PUBLIC_IP, { address, family }];
    });
    await assert.rejects(downloader.downloadPublic(START, 10), /Private/);
  }
});

test('downloadPublic validates redirect DNS before fetching the next hop', async () => {
  let canceled = false;
  const resolved = [];
  const downloader = client(async (url) => {
    assert.equal(url, START);
    return redirect('https://redirect.example.com/image.png', () => { canceled = true; });
  }, async (hostname) => {
    resolved.push(hostname);
    if (hostname === 'public.example.com') return [PUBLIC_IP];
    assert.equal(canceled, true);
    return [{ address: '169.254.169.254', family: 4 }];
  });
  await assert.rejects(downloader.downloadPublic(START, 10), /Private/);
  assert.deepEqual(resolved, ['public.example.com', 'redirect.example.com']);
});

test('downloadPublic permits at most three redirects and cancels every redirect body', async () => {
  let requests = 0;
  let canceled = 0;
  const downloader = client(async () => {
    requests++;
    return redirect(`/hop-${requests}`, () => { canceled++; });
  });
  await assert.rejects(downloader.downloadPublic(START, 10), /exceeded 3 redirects/);
  assert.equal(requests, 4);
  assert.equal(canceled, 4);
});

test('downloadPublic enforces the byte cap mid-stream without a reliable Content-Length', async () => {
  for (const headers of [{}, { 'content-length': '4' }]) {
    let pulls = 0;
    let canceled = false;
    const body = new ReadableStream({
      pull(controller) {
        pulls++;
        assert.ok(pulls <= 2, 'the download kept reading after exceeding its limit');
        controller.enqueue(new Uint8Array(3));
      },
      cancel() { canceled = true; },
    }, { highWaterMark: 0 });
    const downloader = client(async () => new Response(body, { headers }));
    await assert.rejects(downloader.downloadPublic(START, 5), (error) => {
      assert.ok(error instanceof ApikoError);
      assert.equal(error.status, 413);
      return true;
    });
    assert.equal(pulls, 2);
    assert.equal(canceled, true);
  }
});

test('downloadPublic follows a relative redirect and returns a public image at the byte limit', async () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const visited = [];
  const downloader = client(async (url, init) => {
    visited.push(url);
    assert.equal(init.redirect, 'manual');
    assert.equal(new Headers(init.headers).has('authorization'), false);
    if (url === START) return redirect('/images/image.png');
    return new Response(bytes, { headers: { 'content-type': 'image/png' } });
  });
  const result = await downloader.downloadPublic(START, bytes.byteLength);
  assert.deepEqual(visited, [START, 'https://public.example.com/images/image.png']);
  assert.deepEqual(result, { bytes, contentType: 'image/png' });
});
