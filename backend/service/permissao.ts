import { ErroSemPermissao } from './erros.js';
import type { UsuarioAutenticado } from './tipos.js';

export function exigirAdmin(solicitante: UsuarioAutenticado): void {
  if (solicitante.perfil !== 'admin') throw new ErroSemPermissao('Só o administrador pode fazer isso');
}
