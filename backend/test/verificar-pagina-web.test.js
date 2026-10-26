const test = require('node:test');
const assert = require('node:assert/strict');
const { verificarPaginaWeb, comprobarDireccionPublica } = require('../utils/verificarPaginaWeb');

const publica = [{ address: '8.8.8.8', family: 4 }];
const resolver = async () => publica;

test('comprueba respuestas y sigue redirecciones públicas', async () => {
  const destinos = [];
  const solicitar = async (url, address) => {
    destinos.push([url.href, address]);
    return destinos.length === 1 ? { status: 302, location: 'https://otro.example/inicio' } : { status: 200 };
  };
  assert.equal(await verificarPaginaWeb('https://empresa.example/', { resolver, solicitar }), true);
  assert.deepEqual(destinos, [['https://empresa.example/', '8.8.8.8'], ['https://otro.example/inicio', '8.8.8.8']]);
  assert.equal(await verificarPaginaWeb('https://empresa.example/', { resolver, solicitar: async () => ({ status: 404 }) }), false);
});

test('impide consultar redes privadas incluso tras una redirección', async () => {
  for (const address of ['127.0.0.1', '10.0.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fc00::1', '::ffff:127.0.0.1']) {
    assert.equal(comprobarDireccionPublica(address), false, address);
  }
  for (const url of ['http://127.0.0.1/', 'http://localhost/', 'http://empresa.local/', 'http://empresa.example:8080/', 'http://user:pass@empresa.example/']) {
    await assert.rejects(verificarPaginaWeb(url, { resolver, solicitar: async () => { throw new Error('No debe conectar'); } }));
  }
  await assert.rejects(verificarPaginaWeb('https://empresa.example/', {
    resolver: async () => [...publica, { address: '10.0.0.1', family: 4 }],
    solicitar: async () => { throw new Error('No debe conectar'); },
  }), /público/);
  await assert.rejects(verificarPaginaWeb('https://empresa.example/', {
    resolver,
    solicitar: async () => ({ status: 302, location: 'http://127.0.0.1/' }),
  }), /público/);
});
