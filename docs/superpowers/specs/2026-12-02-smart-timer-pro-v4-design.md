# Smart Timer Pro v4 — desenho aprovado

Aprovado pelo autor a 2026-12-02. Ponto de partida: v3.0.1, commit `f9aeb51`.
Maquetas: quadro "conceitos de logo" e quadro "design da interface" (artboard "Final · cores alegres").

## Objetivo

Cada timer passa a ser uma unidade completa: comandos, elementos de ecrã, saídas e definições próprias. A app ganha logo novo e uma interface mais limpa e profissional para eventos ao vivo.

Não pode acontecer: um timer ativo desaparecer do ecrã do operador; uma definição mudar em direto sem o operador a ter aplicado; os comandos da API e o módulo Companion atuais deixarem de funcionar.

## Decisões fechadas

| Tema | Decisão |
| --- | --- |
| Logo | Conceito 2C · Contagem. Ícone principal a partir de 48 px, versão simplificada a 32 px, só o anel a 24 e 16 px, versões a uma cor (branca e escura). |
| Estilo | Tom Grafite quente, painéis planos com linhas finas, tempos em letra monoespaçada, botões e estados na versão "cores alegres". |
| Disposição | Timers à esquerda, uma faixa por timer (Principal, Secundário, Sync Externo). Definições fixas à direita. |
| Definições | Quatro secções: Timer Principal, Timer Secundário, Sync Externo, Sistema. Dois níveis: secção e grupo. |
| Elementos de ecrã | Fundo, Logo, Mensagens, Loading Bar, Semáforo e Relógio existem em cada timer, com configuração própria. |
| Mensagens e logo | Independentes por timer. Cada mensagem tem destino: Principal, Secundário ou Ambos. Cada timer pode ter o seu logo. |
| Sync Externo | A configuração de Resolume, Pixera, Watchout e OSC passa do cartão para a secção Sync Externo das Definições. |
| Aplicar | Tudo o que está nas Definições só entra em vigor com Aplicar, incluindo sync, uploads e ligar ou desligar timers. Há um botão Descartar. Os comandos de operação nas faixas continuam imediatos. |
| Ligar e desligar timers | Cada timer tem um interruptor nas Definições. Desligado, a faixa não aparece à esquerda. |
| Bloqueio | Não se pode desligar um timer que esteja a correr ou tenha Display ou Janela abertos. O Aplicar avisa e não desliga. |
| Saídas | Cada timer tem três saídas: Display (ecrã inteiro num monitor), Janela (janela solta neste computador) e Web Timer (página web). |
| Web Timer | Só para ver, igual ao que aparece no Display. Sem botões de comando. |
| Nomes dos timers | O Timer Principal e o Timer Secundário podem ter um nome escolhido nas Definições, usado só na janela do operador (faixas, destinos de mensagens e presets). Não aparece nas saídas nem muda a API. |

## Abordagem

Reescrever a janela do operador com o novo desenho, por fases, e usar no ecrã externo um único código de desenho partilhado pelos três timers. Os endereços e comandos atuais da API mantêm-se; um comando sem destino continua a atuar no Timer Principal.

Rejeitadas: só rearrumar as settings atuais (não dá elementos próprios ao secundário nem o novo design); novo aspeto por cima do código atual (as faixas e as definições por timer não cabem na estrutura de cartões).

## Fases

1. Logo e ícone.
2. Nova janela do operador (design e disposição; comportamento igual ao de hoje).
3. Aplicar e Descartar (só campos alterados; validação no servidor).
4. Sync Externo nas Definições (teste de ligação com valores por aplicar).
5. Saídas por timer (Display, Janela, Web Timer).
6. Timer secundário completo (elementos de ecrã, mensagens com destino, ligar e desligar com bloqueio, nomes dos timers).
   O Live Monitor ganha um seletor Principal / Secundário, para ver ao vivo o que sai em cada timer (pedido do utilizador a 2026-12-04; feito na fase 6 porque só aí o secundário tem fundo, logo, mensagens, barra e semáforo próprios).

Cada fase termina com `npm test` a passar e verificação manual na app.

## Falhas existentes a corrigir

| Falha | Efeito | Fase |
| --- | --- | --- |
| Valor 0 ignorado no APPLY | Pôr X ou Y a 0 grava o valor por defeito | 3 |
| PIN não se consegue remover | Limpar a caixa e gravar não apaga o PIN | 3 |
| APPLY envia todos os campos | Uma definição mudada noutro posto é reposta sem aviso | 3 |
| Settings sem validação | O servidor grava qualquer campo que receba | 3 |
| Botão sem tradução | Aparece `sync_guide_btn` no cartão do sync | 2 |
| Logo enviado a cada atualização | A imagem segue para todos os ecrãs a cada segundo | 6 |
| Lista de comandos com PIN mantida à mão | Um comando novo esquecido fica sem proteção | 5 e 6 |

## Fora de âmbito

Comando remoto para telemóvel (depois das seis fases); ações Companion para o secundário; limites e sons próprios do secundário; builds macOS; publicação no GitHub (só quando pedida, só com a identidade do autor).

## Decisões da implementação

Display e Janela excluem-se por timer; o Web Timer é independente e não conta para o bloqueio. O secundário ganha o modo Logo. Mudar o modo de fundo obriga a reabrir a saída. Textos novos em inglês e português. Inter para a interface e JetBrains Mono para os tempos, incluídos na app. Versão proposta: 4.0.0.
