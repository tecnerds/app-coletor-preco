// Erros de negócio. A camada api traduz cada um para o status HTTP correspondente.

import type { UltimoPrecoPorLoja } from './tipos.js';

export class ErroAplicacao extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = new.target.name;
  }
}

/** Dado de entrada viola uma regra de negócio (HTTP 422). */
export class ErroValidacao extends ErroAplicacao {}

/** Registro procurado não existe (HTTP 404). */
export class ErroNaoEncontrado extends ErroAplicacao {}

/** Registro já existe, ex.: e-mail ou EAN duplicado (HTTP 409). */
export class ErroConflito extends ErroAplicacao {}

/** Preço longe do último conhecido: grava só se quem coletou confirmar (HTTP 409, código preco_suspeito). */
export class ErroPrecoSuspeito extends ErroAplicacao {
  constructor(readonly referencia: UltimoPrecoPorLoja | null) {
    super(
      referencia
        ? 'Preço muito diferente do último registrado. Confira a etiqueta e confirme.'
        : 'Preço alto para um produto ainda sem preço. Confira a etiqueta e confirme.',
    );
  }
}

/** Credenciais ou token inválidos (HTTP 401). */
export class ErroNaoAutorizado extends ErroAplicacao {}

/** Usuário conhecido, mas sem permissão para isto (HTTP 403). */
export class ErroSemPermissao extends ErroAplicacao {}

/** Serviço externo (a IA ou o recorte de fundo) não configurado ou fora do ar (HTTP 503). */
export class ErroIndisponivel extends ErroAplicacao {}
