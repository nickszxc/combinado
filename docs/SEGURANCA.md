# Backend e regras de segurança

As regras ficam em `servidor/src/espaco.ts` (quem pode) e `servidor/src/regras.ts` (o que é aceito). O app nunca decide permissão: ele só pede.

| Ação | Membro | Moderador | Administrador | Dono |
|---|:-:|:-:|:-:|:-:|
| Criar tarefa, pegar tarefa livre, comentar, conversar | sim | sim | sim | sim |
| Editar tarefas dos outros | se o grupo permitir | sim | sim | sim |
| Excluir tarefas e mensagens dos outros | não | sim | sim | sim |
| Convidar, criar canais, fixar | não | sim | sim | sim |
| Remover pessoas de cargo menor | não | sim | sim | sim |
| Definir quantos pontos uma tarefa vale | se o grupo permitir | sim | sim | sim |
| Aprovar tarefas, mudar cargos e regras | não | não | sim | sim |
| Transferir ou excluir o grupo | não | não | não | sim |

- **Senhas:** PBKDF2-SHA256 com 600 mil iterações e sal próprio. 8 erros seguidos bloqueiam por 15 minutos. A resposta de login é igual exista ou não a conta.
- **Sessões:** token aleatório de 256 bits. No banco fica só o hash; no APK, no cofre do Android. Trocar a senha desconecta os outros aparelhos.
- **Google:** o login só termina no aparelho que começou. Uma conta do Google não assume uma conta com senha que use o mesmo e-mail.
- **Pastas restritas:** o conteúdo não sai do servidor para quem não pode ver, nem na pesquisa.
- **Arquivos:** link com assinatura que vence em 36 horas, e a permissão é conferida a cada abertura. Só imagem, áudio e vídeo abrem no navegador; o resto é baixado.
- **Pessoas:** a busca só acha o identificador exato, para ninguém conseguir listar usuários. O status online só aparece para quem divide um grupo ou conversa.
- **Exclusão de conta:** apaga perfil, espaço pessoal, sessões e senha. Nos grupos, o nome vira “Conta excluída” e a posse passa adiante.
- **Segredos:** nenhum no APK nem neste código. As mensagens não são cifradas de ponta a ponta.
