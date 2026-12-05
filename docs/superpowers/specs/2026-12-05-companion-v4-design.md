# Módulo Companion para o Smart Timer Pro v4 — desenho

Pedido do autor a 2026-12-05, depois da release v4.0.0. Ponto de partida: o módulo da v4.0.0 (`companion/smart-timer-pro/`, versão 4.0.0, só trocou o número) e o commit `19093d0` do `master`.
Decisões do autor nesta conversa: **passar o módulo para a API nova e exigir o Companion 5.0 ou superior**; botões com **borda colorida** que **mantêm os ícones**, iguais no Stream Deck e no emulador web; **presets e botões novos**; aprovada a proposta "bordas por estado + presets por timer".

## Objetivo

O Companion passa a controlar e a mostrar os dois timers (Principal e Secundário) e as mensagens com destino, com botões que se leem de longe: ícone, texto e uma borda cuja cor diz o estado.

Não pode acontecer:
- um botão que o autor já tem nas páginas do Companion deixar de funcionar ao atualizar o módulo (ações, opções e variáveis atuais mantêm o significado e passam a atuar no Timer Principal);
- um comando do módulo mexer no timer errado (cada ação diz qual timer; sem escolha atua no Principal);
- o módulo continuar a ligar-se a um Companion anterior à 5.0 sem aviso claro.

## Decisões fechadas

| Tema | Decisão |
| --- | --- |
| Versão do Companion | 5.0 ou superior. API do módulo 2.1 ou superior (`@companion-module/base` 2.2.x, node22). Sem suporte para o Companion 4 e anteriores. |
| Botões | Presets do tipo `layered`: uma caixa de fundo com borda colorida, o ícone (elemento de imagem) e o texto por cima. Os ícones atuais são reaproveitados. |
| Cor da borda | Em repouso, a cor do timer (A azul `#6FA5F2`, B roxo `#B79BF0`, Sync verde-água `#5FCFC4`, as mesmas etiquetas da janela do operador). Com o timer a correr, aviso, perigo, esgotado ou mensagem no ar, a borda muda de cor por feedback. |
| Estados do timer | `normal` a correr verde `#5AD39A`; `warning` âmbar `#F2C063`; `danger` laranja `#F28B3C`; `expired` vermelho `#FF6B63`. Parado ou sem estado, a cor do timer. Mensagem no ar: azul-claro `#5E9BEF` na borda dos botões de mensagem. |
| Presets por timer | Uma família para o Principal (A) e outra para o Secundário (B), geradas pelo mesmo código. As ações ganham a opção "Timer": Principal, Secundário (e Ambos onde faz sentido). |
| Compatibilidade | Os ids de ações, feedbacks e variáveis atuais mantêm-se. Um script de atualização acrescenta `timer = Principal` às ações e feedbacks antigos. Os presets antigos continuam disponíveis, com o aspeto novo. |
| Servidor | `GET /api/companion` ganha os dados do Secundário e das mensagens, sem tirar nenhum campo atual. |
| Versão | O módulo e a app passam a 4.1.0 numa release própria. |

## Abordagem

**Escolhida:** módulo reescrito na API 2.x com presets em camadas, feedbacks booleanos que mudam a cor da borda (`styleOverrides` sobre o elemento `frame`) e uma opção "Timer" em cada ação.

**Rejeitadas:**
- manter a API antiga e desenhar a borda como imagem no módulo (a borda e o ícone ocupariam a mesma imagem, e o módulo teria de gerar PNGs);
- manter o preenchimento de fundo atual e só pôr borda nos botões de estado (menos consistente, e o autor pediu bordas).

## Desenho

### 1. Servidor: `GET /api/companion`

Mantém todos os campos atuais. Acrescenta:

| Campo | Conteúdo |
| --- | --- |
| `timer2` | `{ time, raw_seconds, over_time, mode, running, alertLevel, message, showMessage, enabled, name }`. `time` e `over_time` no mesmo formato do principal; `raw_seconds` é o valor ativo (contagem decrescente ou crescente conforme o modo). |
| `main` | `{ enabled, name, message, showMessage }` (o nome vazio fica vazio; o módulo põe "Main"). |
| `messageTargets` | `["main"\|"timer2"\|"both", ...]` em paralelo com `messages`. |
| `syncEnabled` | boolean. |

Continua só de leitura, sem PIN, e fica na lista `READ_ONLY_API`. `docs/API.md` e o teste do endpoint acompanham.

### 2. Módulo: migração para a API 2.x

- `package.json`: `@companion-module/base` `~2.2`, `@companion-module/tools` na versão que o `companion-module-check` aceite; node22.
- `companion/manifest.json`: `"type": "connection"`, `runtime.type: "node22"`, versão do módulo igual à da app, nome e produtos sem a versão antiga ("Smart Timer.v1.7.3 [ by Nelson Teixeira ]" sai do nome).
- `main.js`: classe exportada sem `runEntrypoint`, `UpgradeScripts` como export nomeado; `setVariableDefinitions` em objeto; `setPresetDefinitions(structure, presets)`; `checkFeedbacks` sempre com ids; opções de texto com `minLength` em vez de `required`.
- A porta e o PIN são lidos no momento de cada pedido (corrige o erro atual em que mudar a configuração não tem efeito).
- O módulo avisa na configuração (campo informativo) que precisa do Companion 5.0 ou superior.

### 3. Ações

Todas as ações atuais ficam, com os mesmos ids e opções, mais a opção **Timer** (`main` por defeito):

| Ação | Timer | Notas |
| --- | --- | --- |
| Start, Pause, Toggle Start/Pause, Reset (segundos), Reset to last, Add/Subtract | Principal, Secundário, Ambos | Secundário usa `timer2/start\|pause\|reset\|add`; o "último tempo" do Secundário é o `reset` sem `sec`. Toggle decide pelo estado lido; em Ambos, pausa os dois se algum estiver a correr, senão arranca os dois. |
| Set Display Mode | Principal, Secundário, Ambos | Secundário aceita countdown, countup, timeofday, logo. Agenda só no Principal. |
| Toggle Message, Hide Message | Principal, Secundário, Ambos | `message/toggle?target=`, `message/hide?target=`. |
| Trigger Quick Message (slot 1-5) | "Destino guardado" (por defeito), Principal, Secundário, Ambos | Sem destino explícito usa o destino guardado na mensagem. |
| Undo | — | `undo` (só do Principal). |
| Loading Bar / Semáforo, Agenda, External Sync | — | Como hoje (Principal e Sync). Indicadores do Secundário não têm endpoint e ficam fora. |

### 4. Variáveis

Mantêm-se todas as atuais (referem o Principal). Novas, com prefixo `t2_` para o Secundário: `t2_time`, `t2_raw_seconds`, `t2_over_time`, `t2_mode`, `t2_sign`, `t2_hours`, `t2_minutes`, `t2_seconds`, `t2_state` (`idle|normal|warning|danger|expired`), `t2_enabled`, `t2_name`. Para o Principal: `main_state`, `main_name`. Para cada mensagem: `msg_N_target` (`A`, `B` ou `A+B`). Mensagem em direto: `msg_main`, `msg_t2`. O texto dos nomes vazios é "Main" e "Second".

### 5. Feedbacks (booleanos, com opção Timer)

| Feedback | Verdadeiro quando | Cor da borda |
| --- | --- | --- |
| `timer_running` | o timer está a correr e `alertLevel` é normal | verde |
| `timer_warning` | `alertLevel` warning | âmbar |
| `timer_danger` | `alertLevel` danger | laranja |
| `timer_expired` | `alertLevel` expired | vermelho |
| `message_live` | a mensagem do timer está no ar (opção: qualquer ou a do slot N) | azul-claro |
| `sync_follow_state`, `sync_connected_state` | como hoje | azul / vermelho |
| `timer_enabled` (invertido) | o timer está desligado nas definições | borda e texto a cinzento |

O feedback antigo `timer_state` ("Auto-Color Timer Button", avançado) fica para os botões antigos, com `affectedProperties` declarado.

### 6. Presets

Estrutura em grupos: **Timer A (Principal)**, **Timer B (Secundário)**, **A + B**, **Mensagens**, **Sync Externo**, **Agenda**, **Visores** (só leitura). Cada preset de comando é `layered`: elemento `frame` (caixa, cantos arredondados, fundo escuro `#15181C`, borda da cor do timer), elemento `icon` (imagem, `fit`, parte de cima), elemento `label` (texto, parte de baixo). Os feedbacks acima aplicam-se com `styleOverrides` ao `borderColor` do `frame`.

Por timer (A e B): Start/Pause com o tempo (botão grande, a borda segue o estado), START, PAUSE, RESET, −1m, +1m, tempos rápidos (1, 5, 10, 15, 30, 60 min), modos (Contagem, Crescente, Relógio, Logo; o A também Agenda), visores de horas, minutos e segundos. Só o A: Loading bar, Semáforo, Undo.
A + B: START, PAUSE, RESET (ambos).
Mensagens: ocultar tudo, alternar mensagem em A, em B, em A+B, e os 5 slots com o texto e o destino (A, B ou A+B) escritos no botão; a borda acende enquanto essa mensagem está no ar.
Os presets antigos (`go_start`, `smart_timer`, `trigger_msg_N`, `mode_*`, etc.) continuam, agora também em camadas.

### 7. Ícones

Os 17 ícones atuais (`icons.js`, branco, 96×96) são reaproveitados. Ícones novos só onde falta (por exemplo `undo`, `visibility_off`), gerados no mesmo formato.

## Decisões minhas a rever

- Versão 4.1.0 para a app, o módulo e a release (a app só ganha o campo novo na API).
- O estado "danger" laranja, que o módulo antigo não distinguia.
- Indicadores (barra e semáforo) do Secundário ficam fora: não têm endpoint e ligam-se pelas definições.
- Os valores exatos da espessura da borda e do tamanho do ícone ficam por afinar com o botão desenhado (a unidade de `borderWidth` e o tamanho no Stream Deck de 72×72 só se vêem no Companion).

## O que fica ao critério de quem constrói

Nomes internos dos elementos além de `frame`, `icon` e `label`; a ordem dos presets dentro de cada grupo; a espessura final da borda; o desenho dos ícones novos.

## Fora de âmbito

Ações de saída (abrir/fechar Display e Janela, só por IPC no Electron); controlo dos indicadores do Secundário; Companion 4 e anteriores; telemóvel/web remote; builds macOS.

## Verificação

- `npm test` com testes novos: conteúdo de `/api/companion`, definições de ações, feedbacks, variáveis e presets construídas com a classe do módulo sobre uma base simulada, script de atualização, e validação do manifest e do pacote com as ferramentas do Companion (`companion-module-check`).
- Os pacotes (`.tgz`) construídos no PC e no CI.
- **Limite:** não consigo correr o Companion 5 aqui. A aparência real das bordas (espessura, ícone e texto em 72×72) e o comportamento das ações só se confirmam no seu Companion, num Stream Deck e no emulador web. A entrega inclui uma lista de verificação curta para esse teste.
