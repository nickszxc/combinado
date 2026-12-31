# Banco de dados

## D1: o índice (`servidor/src/esquema.sql`)
| Tabela | Guarda |
|---|---|
| `users` | Perfil e e-mail. Senha não fica aqui |
| `sessoes` | Aparelhos conectados. Só o hash do token |
| `participacoes` | Em quais espaços cada pessoa está |
| `convites` | Código, validade, limite de usos, destinatário |
| `config` | Chaves geradas pelo próprio servidor (avisos e mídia) |
| `temporarios` | Links de senha e login com Google, de uso único |

## Durable Objects: o conteúdo
| Classe | Um objeto para cada | Guarda |
|---|---|---|
| `Espaco` | grupo, espaço pessoal ou conversa privada | Tudo o que há dentro dele |
| `Usuario` | pessoa | Conexões, presença, avisos, preferências, aparelhos com push |
| `Cofre` | pessoa (e IP) | Hash da senha, código de recuperação, limite de tentativas |
| `Arquivo` | arquivo enviado | Os bytes, em pedaços de 1,5 MB |

### Dentro de `Espaco`
`ent(id, type, seq, upd, del, ref, at, d, fv)`: cada item é uma linha. `d` é o JSON do item, `seq` cresce a cada mudança no espaço e `fv` diz em que `seq`, e por quem, cada campo mudou pela última vez.

Tipos: `espaco`, `membro`, `pasta`, `etiqueta`, `tarefa`, `comentario`, `canal`, `mensagem`, `leitura`, `arquivo`, `atividade`, `feito` (tarefa concluída com pontos).

`timer(ent, at, tipo, x)`: lembretes, atrasos, próxima vez do rodízio e limpeza da lixeira.

## Sincronização
- O app guarda o último `seq` de cada espaço e pede só o que veio depois. Com o app aberto, as mudanças chegam por WebSocket.
- Sem internet, as ações entram numa fila salva no aparelho. Reenviar a mesma ação não duplica.
- **Conflito:** a mesclagem é campo a campo (e item a item no checklist). Se duas pessoas mexem no mesmo campo, vale a última, quem enviou é avisado e o valor anterior fica no histórico.
- Quem perde o acesso a uma pasta recebe a ordem de remover o conteúdo do aparelho; quem ganha, recebe o conteúdo.
