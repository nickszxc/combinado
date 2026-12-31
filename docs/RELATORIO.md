# Relatório: o que foi feito e testado

Testado em 31/12/2026, no ambiente de desenvolvimento, com servidor e banco reais rodando localmente.

## Testes
- **Servidor: 19 de 19.** Contas, bloqueio de força bruta, recuperação, Google (com servidor falso), cargos, tempo real, conflito, reenvio, foto e aprovação, arquivos, rodízio, tarefas livres, pontos, alarmes, pastas restritas, conversas, push, presença e exclusão de conta.
- **App: 34 de 34 passos** com pessoas diferentes ao mesmo tempo, em tela de celular, mais tablet. Nenhum erro no console.
- **Android:** o código do app compila para o motor do Android (Hermes) e o projeto nativo é gerado sem erro.

## Não testado
- **O APK não foi compilado.** Ele ainda não rodou num celular Android; o que rodou foi a versão web do mesmo código. Câmera, galeria, microfone, lembretes locais e gestos nativos precisam de uma conferida no aparelho.
- **Servidor publicado em 31/12/2026**, mas o fluxo completo foi testado só localmente; no ar foram conferidas a abertura e a criação do banco.
- **Entrega do push num celular de verdade.** A cifragem foi conferida decifrando a mensagem, e a exibição foi testada no navegador; a passagem pelos servidores do Google, não.
- **Google, Resend e Firebase reais.** Testados só contra servidores falsos, por falta de credenciais.

## Pedido x entregue
| Seção | Situação |
|---|---|
| 2 Contas | Completo. Google e e-mail esperam credenciais; o código de recuperação funciona sem nada |
| 3 Grupos | Completo |
| 4 Tarefas | Completo, com rodízio que anda mesmo se ninguém concluir |
| 5 Pastas | Completo, até 10 níveis |
| 6 Conversas | Completo |
| 7 Interface | Completo. O tema escuro é o padrão, com troca rápida no Perfil. No app instalado pelo Chrome, as abas principais trocam por toque. No APK também dá para deslizar entre elas, menos em Tarefas e Calendário, onde o gesto é de arrastar. Dentro dos grupos, desliza nos dois |
| 8 Início | Completo. A ordem dos blocos muda por setas |
| 9 Calendário | Completo |
| 10 Avisos | Completo pelo Chrome. No APK, avisos de mensagem com o app fechado dependem do Firebase |
| 11 Pontos | Completo, com valor automático ou definido por tarefa, desligável por pessoa e por grupo |
| 12 Online e offline | Completo. Enviar arquivos precisa de internet |
| 13 Configurações | Completo. O backup guarda textos, não os arquivos em si |
| 14 Entrega | Falta o APK compilado, a pedido |

## Escolhas diferentes do pedido
- **React Native em vez de Kotlin:** permitiu testar o app inteiro com duas contas antes de existir um APK, e ainda rende a versão instalável pelo navegador.
- **Cloudflare em vez de Firebase:** guardar arquivos no Firebase exige cartão. As regras de acesso também ficam mais fortes, porque todo pedido passa pelo servidor.

## Limites
15 MB por arquivo, 300 MB por grupo, 60 pessoas por grupo, 40 grupos por pessoa.
