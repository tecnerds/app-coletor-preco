import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { criarAppWeb, criarServicos } from './index.js';
import { ArmazenamentoImagensDisco } from './infraestrutura/armazenamento-imagens.js';
import { abrirBanco } from './infraestrutura/banco.js';
import { CompositorEcommerceSharp } from './infraestrutura/compositor-ecommerce.js';
import { lerConfiguracao } from './infraestrutura/configuracao.js';
import { localizarFrontend } from './infraestrutura/frontend.js';
import { LeitorEmbalagemClaude } from './infraestrutura/leitor-embalagem-claude.js';
import { descreverErro, registrarLog } from './infraestrutura/log.js';
import { CatalogoOpenFoodFacts } from './infraestrutura/open-food-facts.js';
import { RecortadorPhotoroom } from './infraestrutura/recorte-photoroom.js';
import { criarServidorHttp } from './infraestrutura/servidor-http.js';

if (existsSync('.env')) loadEnvFile();

try {
  const configuracao = lerConfiguracao();
  const pastaFrontend = localizarFrontend(configuracao.pastaFrontend, configuracao.frontendObrigatorio);
  const banco = abrirBanco(configuracao.caminhoBanco);
  const app = criarAppWeb(
    criarServicos(
      banco,
      configuracao,
      {
        catalogo: new CatalogoOpenFoodFacts(),
        armazenamento: new ArmazenamentoImagensDisco(configuracao.pastaImagens),
        limiteDiario: configuracao.limiteDiarioImagens,
      },
      {
        leitor: new LeitorEmbalagemClaude(configuracao.modeloIa),
        compositor: new CompositorEcommerceSharp(),
        recortador: configuracao.chavePhotoroom ? new RecortadorPhotoroom(configuracao.chavePhotoroom) : null,
        fotos: new ArmazenamentoImagensDisco(configuracao.pastaFotosIdentificacao),
        limiteDiarioIa: configuracao.limiteDiarioIa,
      },
    ),
    pastaFrontend,
  );

  const servidor = criarServidorHttp(app, configuracao.https);
  servidor.on('error', (erro) => {
    registrarLog('fatal', 'api.listen_failed', descreverErro(erro));
    banco.close();
    process.exitCode = 1;
  });
  servidor.listen(configuracao.porta, () => {
    registrarLog('info', 'api.started', {
      port: configuracao.porta,
      protocol: configuracao.https ? 'https' : 'http',
      frontend: pastaFrontend,
    });
  });
} catch (erro) {
  registrarLog('fatal', 'api.startup_failed', descreverErro(erro));
  process.exitCode = 1;
}
