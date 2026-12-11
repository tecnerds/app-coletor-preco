import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { criarApp, criarServicos } from './index.js';
import { ArmazenamentoImagensDisco } from './infraestrutura/armazenamento-imagens.js';
import { abrirBanco } from './infraestrutura/banco.js';
import { CompositorEcommerceSharp } from './infraestrutura/compositor-ecommerce.js';
import { lerConfiguracao } from './infraestrutura/configuracao.js';
import { LeitorEmbalagemClaude } from './infraestrutura/leitor-embalagem-claude.js';
import { descreverErro, registrarLog } from './infraestrutura/log.js';
import { CatalogoOpenFoodFacts } from './infraestrutura/open-food-facts.js';
import { RecortadorPhotoroom } from './infraestrutura/recorte-photoroom.js';

if (existsSync('.env')) loadEnvFile();

try {
  const configuracao = lerConfiguracao();
  const banco = abrirBanco(configuracao.caminhoBanco);
  const app = criarApp(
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
        recortador: configuracao.chavePhotoroom ? new RecortadorPhotoroom(configuracao.chavePhotoroom) : null,
        compositor: new CompositorEcommerceSharp(),
        fotos: new ArmazenamentoImagensDisco(configuracao.pastaFotosIdentificacao),
        limiteDiarioIa: configuracao.limiteDiarioIa,
      },
    ),
  );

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
