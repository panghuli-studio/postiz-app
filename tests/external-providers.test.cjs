const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { plainToInstance } = require('class-transformer');
const { validate } = require('class-validator');
const {
  IntegrationManager,
} = require('../libraries/nestjs-libraries/src/integrations/integration.manager');
const {
  Post,
} = require('../libraries/nestjs-libraries/src/dtos/posts/create.post.dto');
const {
  PostsRepository,
} = require('../libraries/nestjs-libraries/src/database/prisma/posts/posts.repository');

test('HTTP discovery, manual login, validation, reload and retirement', async (t) => {
  const entry = {
    id: 'demo',
    name: 'Test',
    url: 'https://example.com/write',
    editor: 'markdown',
  };
  let body = { version: 1, providers: [entry] };
  let hits = 0;
  const server = createServer((req, res) => {
    hits++;
    assert.equal(req.method, 'GET');
    assert.equal(req.url, '/catalog');
    assert.equal(req.headers.authorization, undefined);
    res.end(JSON.stringify(body));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const previous = process.env.EXTERNAL_PROVIDER_CATALOG_URL;
  t.after(() => {
    server.close();
    if (previous === undefined)
      delete process.env.EXTERNAL_PROVIDER_CATALOG_URL;
    else process.env.EXTERNAL_PROVIDER_CATALOG_URL = previous;
  });
  delete process.env.EXTERNAL_PROVIDER_CATALOG_URL;
  const manager = new IntegrationManager();
  const list = async () =>
    (await manager.getAllIntegrations()).social.filter((p) =>
      p.identifier.startsWith('external-')
    );
  assert.deepEqual(await list(), []);
  const builtin = manager.getSocialIntegration('youtube');
  process.env.EXTERNAL_PROVIDER_CATALOG_URL =
    'http://127.0.0.1:' + server.address().port + '/catalog';
  const [channels] = await Promise.all([list(), list()]);
  assert.equal(hits, 1);
  assert.equal(channels[0].identifier, 'external-demo');
  const provider = manager.getSocialIntegration('external-demo');
  assert.equal(provider.handoffUrl, entry.url);
  const auth = await provider.authenticate({
    code: Buffer.from(JSON.stringify({ label: '示例' })).toString('base64'),
  });
  assert.equal(auth.name, 'Test · 示例');
  assert.equal(
    typeof (await provider.authenticate({ code: 'invalid' })),
    'string'
  );
  await assert.rejects(provider.post(), /cannot publish/);
  const errors = (type) =>
    validate(
      plainToInstance(Post, {
        integration: { id: 'demo' },
        settings: { __type: type },
        value: [{ content: 'test', image: [] }],
      })
    );
  assert.deepEqual(await errors('external-demo'), []);
  assert.ok((await errors('external-../invalid')).length);
  const now = Date.now();
  let clock = now;
  t.mock.method(Date, 'now', () => clock);
  for (const invalid of [
    [entry, entry],
    [{ ...entry, id: '../demo' }],
    [{ ...entry, url: 'javascript:alert(1)' }],
    [{ ...entry, url: 'https://u:p@example.com' }],
    [{ ...entry, command: 'test' }],
    [{ ...entry, name: 'a'.repeat(70000) }],
  ]) {
    clock += 31000;
    body.providers = invalid;
    assert.deepEqual(await list(), channels);
  }
  clock += 31000;
  body.providers = [{ ...entry, id: 'second' }];
  assert.equal((await list())[0].identifier, 'external-second');
  assert.ok(!manager.getAllowedSocialsIntegrations().includes('external-demo'));
  assert.equal(
    manager.getSocialIntegration('external-demo').handoffUrl,
    undefined
  );
  assert.equal(manager.getSocialIntegration('youtube'), builtin);
  assert.equal(hits, 8);
});

test('reminders wait, respect cancellation and only claim the same queued draft once', async () => {
  const integration = { name: 'Demo' };
  let row = { publishDate: new Date(Date.now() + 60000), integration };
  let claimed = false;
  const repository = new PostsRepository({
    model: {
      post: {
        findFirst: async ({ where }) => {
          assert.equal(where.organizationId, 'org');
          assert.equal(
            where.integration.providerIdentifier.startsWith,
            'external-'
          );
          return row;
        },
        updateMany: async ({ where, data }) => {
          assert.equal(where.state, 'QUEUE');
          assert.equal(where.publishDate, row.publishDate);
          assert.deepEqual(data, { state: 'DRAFT' });
          if (claimed) return { count: 0 };
          claimed = true;
          return { count: 1 };
        },
      },
    },
  });
  const remind = () => repository.manualReminder('org', 'post');
  assert.ok((await remind()).wait > 0);
  assert.equal(claimed, false);
  row.publishDate = new Date(0);
  assert.deepEqual(await Promise.all([remind(), remind()]), [
    { channel: 'Demo' },
    undefined,
  ]);
  row = null;
  assert.equal(await remind(), undefined);
});

test('manual clipboard converts editor HTML to the channel format', () => {
  const { manualClipboard } = require('../libraries/helpers/src/utils/manual.clipboard');
  const input = '<p dir="auto">A &amp; B</p><p><strong>第二段</strong><br>换行</p>';
  assert.deepEqual(manualClipboard(input, 'normal'), {
    text: 'A & B\n第二段\n换行',
  });
  assert.deepEqual(manualClipboard(input, 'markdown'), {
    text: 'A & B\n**第二段**\n换行',
  });
  const rich = manualClipboard(input + '<img src="https://example.com/a.png">', 'html');
  assert.equal(rich.text, 'A & B\n第二段\n换行');
  assert.match(rich.html, /<strong>第二段<\/strong>/);
  assert.doesNotMatch(rich.html, /<img/);
  assert.equal(manualClipboard('<p></p>', 'normal').text, '');
});
