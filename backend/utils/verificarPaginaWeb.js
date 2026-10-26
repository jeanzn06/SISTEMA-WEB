const dns = require('node:dns').promises;
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const ipaddr = require('ipaddr.js');

const comprobarDireccionPublica = (address) => {
  if (!net.isIP(address)) return false;
  const parsed = ipaddr.process(address);
  return parsed.range() === 'unicast';
};

const validarDestino = (direccion) => {
  const url = new URL(direccion);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || url.port || !host.includes('.') || net.isIP(host) || host.toLowerCase().endsWith('.local')) {
    throw new Error('La dirección no es un sitio web público válido.');
  }
  return url;
};

const conPlazo = (promesa, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Tiempo de espera agotado.')), ms);
  promesa.then(
    (resultado) => { clearTimeout(timer); resolve(resultado); },
    (error) => { clearTimeout(timer); reject(error); },
  );
});

const consultar = (url, address, family) => new Promise((resolve, reject) => {
  const cliente = url.protocol === 'https:' ? https : http;
  const request = cliente.get(url, {
    lookup: (_hostname, options, callback) => {
      if (options.all) return callback(null, [{ address, family }]);
      return callback(null, address, family);
    },
    headers: { 'User-Agent': 'ComprobadorPaginaEmpresa/1.0' },
  }, (response) => {
    const resultado = { status: response.statusCode, location: response.headers.location };
    response.destroy();
    resolve(resultado);
  });
  const timer = setTimeout(() => request.destroy(new Error('Tiempo de espera agotado.')), 5000);
  request.on('close', () => clearTimeout(timer));
  request.on('error', reject);
});

async function verificarPaginaWeb(direccion, dependencias = {}) {
  const resolver = dependencias.resolver || ((host) => dns.lookup(host, { all: true, verbatim: true }));
  const solicitar = dependencias.solicitar || consultar;
  let url = validarDestino(direccion);
  for (let redirecciones = 0; redirecciones <= 3; redirecciones += 1) {
    const direcciones = await conPlazo(resolver(url.hostname), 5000);
    if (!direcciones.length || direcciones.some(({ address }) => !comprobarDireccionPublica(address))) {
      throw new Error('La dirección no corresponde a un sitio web público.');
    }
    const { address, family } = direcciones[0];
    const respuesta = await solicitar(url, address, family);
    if (respuesta.status >= 300 && respuesta.status < 400 && respuesta.location) {
      if (redirecciones === 3) throw new Error('Demasiadas redirecciones.');
      url = validarDestino(new URL(respuesta.location, url).href);
      continue;
    }
    return respuesta.status >= 200 && respuesta.status < 300;
  }
  return false;
}

module.exports = { verificarPaginaWeb, validarDestino, comprobarDireccionPublica };
