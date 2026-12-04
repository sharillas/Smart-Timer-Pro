# Smart Timer Pro — Guia Rápido do Operador

Guia de 5 minutos para montar e operar um evento do zero.

## 1. Preparar a sala

1. Abrir o **Smart Timer Pro**
2. Ligar o projetor/monitor externo e, na linha **Saída** do **Timer Principal**,
   carregar em **ABRIR ECRÃ** (▾ escolhe o monitor). Sem monitor externo usar
   **ABRIR JANELA**, uma janela flutuante redimensionável. **WEB TIMER** abre o mesmo
   timer no browser (▾ > Copy link copia o endereço para outro PC ou tablet da rede)
   - O **Timer Secundário** e o **Sync Externo** têm cada um a sua linha Saída
     (Ecrã / Janela / Web Timer) e abrem no seu próprio monitor
3. Carregar em **SETTINGS** e confirmar:
   - Fonte, cores e formato do tempo (HH/SS)
   - Thresholds de aviso/perigo (default: 120s / 30s)
   - Posição e tamanho do timer no ecrã
   - Sons (fim / aviso / perigo) — opcional
   - O Timer Secundário tem a sua própria secção (nome, cores, fonte, posição, tamanho,
     barra, semáforo e relógio) e cada timer tem o seu interruptor on/off (um timer que
     está a contar não se desliga)

## 2. Definir os tempos

- **Presets rápidos** (esquerda): carregar para arrancar com esse tempo
- Tempo à medida: escrever minutos em "Minutes..." + **SET TIME**
- Ajustes finos: **+1 MIN / -1 MIN**
- Presets personalizados (HH:MM:SS) para tempos estranhos (ex: 00:33:15)

## 3. Agenda (eventos com várias sessões)

1. Em **Agenda / Rundown**, adicionar cada sessão: nome + duração (MM:SS)
2. Manter **Auto-advance** ativo para encadear as sessões automaticamente
3. Carregar em **▶ START** — o ecrã externo mostra o nome da sessão e o tempo
4. **NEXT ⏭** salta manualmente · **STOP** termina o alinhamento
5. A barra colorida em cima do cartão mostra o progresso do alinhamento

## 4. Durante o evento

| Ação | Como |
|---|---|
| Arrancar / pausar | **Espaço** ou botão GO/PAUSE |
| Reset | **R** ou botão RESET |
| Mensagem no ecrã | Em **Enviar para** escolher o destino (Timer Principal, Timer Secundário ou **A + B**), escrever + **SHOW MESSAGE** (atalho **M**) |
| Mensagens rápidas | 1 clique no banco de mensagens (edita-as antes do evento); cada mensagem guarda o seu destino |
| Ver cada ecrã | **Monitor ao Vivo**: escolher Timer Principal ou Secundário |
| Último recurso | **Ctrl+Z** anula o último reset/mudança |
| Semáforo / barra | Botões LOADING BAR / SEMÁFORO |

O tempo fica **verde** normalmente, **âmbar** no aviso, **vermelho** no perigo
e a **piscar** quando expira.

## 5. Opcionais

- **Logótipo do evento**: um por timer (cartão Event Logo): UPLOAD LOGO no Timer
  Principal e/ou no Secundário (o modo "Show Logo/Grid" de cada timer mostra o seu)
- **Stream Deck**: instalar o módulo Companion (ver `docs/COMPANION.md`)
- **Controlo remoto**: abrir `http://<ip-do-pc>:3000/remote.html` no telemóvel
- **OBS**: browser source `http://127.0.0.1:3000/presenter.html` (Timer Principal) ou
  `presenter.html?view=timer2` (Secundário) (ver `docs/OBS.md`)
- **Perfis**: EXPORT PROFILE no fim do evento para reutilizar a configuração
- **Relatório**: Settings > Session Log > EXPORT CSV (regista tudo o que aconteceu)

## 6. Segurança

- **PIN**: Settings > Security — se definires um PIN, os comandos passam a exigi-lo
  (as páginas pedem 1 vez; o Companion tem um campo PIN). Deixar vazio = sem PIN.
- **HTTPS**: Settings > HTTPS — ativa ligação encriptada (requer reiniciar a app;
  o browser avisa do certificado próprio — aceitar uma vez).

## 7. Encerrar

- Fechar a janela (X) fecha **também o ecrã externo**; a app continua no
  **system tray** (clique direito: GO/Pause, Reset, Quit). Usar **Quit** para sair mesmo.
- As atualizações chegam sozinhas: Settings > Updates > CHECK FOR UPDATES.
