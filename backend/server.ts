import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { criarApp, criarServicos } from './index.js';
import { abrirBanco } from './infraestrutura/banco.js';
import { lerConfiguracao } from './infraestrutura/configuracao.js';
import { descreverErro, registrarLog } from './infraestrutura/log.js';

if (existsSync('.env')) loadEnvFile();

try {
  const configuracao = lerConfiguracao();
  const banco = abrirBanco(configuracao.caminhoBanco);
  const app = criarApp(criarServicos(banco, configuracao));

  const servidor = app.listen(configuracao.porta, () => {
    registrarLog('info', 'api.started', { port: configuracao.porta });
  });
  servidor.on('error', (erro) => {
    registrarLog('fatal', 'api.listen_failed', descreverErro(erro));
    banco.close();
    process.exitCode = 1;
  });
} catch (erro) {
  registrarLog('fatal', 'api.startup_failed', descreverErro(erro));
  process.exitCode = 1;
}
