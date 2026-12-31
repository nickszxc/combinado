# Atualizações futuras

**Onde mexer**
| Quero mudar | Arquivo |
|---|---|
| Cores, fontes, tema | `app/src/ui/tema.tsx` |
| Botões, listas, menus | `app/src/ui/base.tsx` |
| Uma tela | `app/src/telas/` (rotas em `app/App.tsx`) |
| Campo novo numa tarefa | `servidor/src/regras.ts` (`CAMPOS` e `PADRAO`) e `app/src/nucleo/tipos.ts` |
| Permissões | `servidor/src/espaco.ts` |
| Texto de um aviso | `servidor/src/espaco.ts`, chamadas a `avisa` |
| Pontos | `PONTOS` em `servidor/src/regras.ts` |
| Conquistas | `conquistas` em `app/src/nucleo/tarefas.ts` |
| Ícone | `app/ferramentas/icones.py` |

**Cuidados**
- `recorrencia.ts` existe igual no app e no servidor. Um teste acusa se ficarem diferentes.
- Campo novo precisa de valor em `PADRAO`; tarefas antigas não terão o campo, então o app deve aceitar a falta dele.
- Mudança de classe em `durable_objects` exige um novo item em `migrations` no `wrangler.jsonc`. Nunca renomeie uma classe sem isso: apagaria dados.
- A cada APK, aumente `versionCode` e `version` em `app/app.json` e assine com a mesma chave.
- Antes de publicar: `npm test` no servidor e `npm run teste:tela` no app.
- Bibliotecas do Expo: use `npx expo install`, que escolhe a versão compatível.
