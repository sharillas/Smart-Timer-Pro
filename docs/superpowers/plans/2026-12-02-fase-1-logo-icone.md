# Fase 1 — Logo e ícone: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o ícone e o logo da app pelo conceito "Contagem" em todos os sítios onde aparecem (janela, barra de tarefas, área de notificação, instalador, atalhos, favicon, cabeçalho).

**Architecture:** Três desenhos SVG por tamanho (principal, 32 px, 16 px) mais duas versões a uma cor. Um módulo pequeno e sem Electron decide que desenho serve cada tamanho; o script `scripts/make-icon.js` usa-o para gerar PNG, ICO e ICNS. A app passa a usar um PNG próprio para a área de notificação.

**Tech Stack:** Node.js, Electron (só para rasterizar em `npm run icon`), `node:test`. Sem dependências novas.

**Spec:** `docs/superpowers/specs/2026-12-02-smart-timer-pro-v4-design.md`

## Global Constraints

- Ponto de partida: v3.0.1, commit `f9aeb51`, ramo `master`. Trabalhar no ramo `v4/fase-1-logo`.
- Nenhuma mudança de comportamento da app nesta fase; só imagens, o script de ícones e o ícone da área de notificação.
- Sem dependências npm novas.
- Os caminhos dos ficheiros gerados mantêm-se: `assets/icon.png`, `assets/icon.ico`, `assets/icon.icns`, `public/images/logo.png`, `public/favicon-16.png`, `public/favicon-32.png`. Há um ficheiro novo: `assets/tray.png`.
- Regra dos tamanhos (da spec): ícone principal a partir de 48 px; versão simplificada de 32 a 47 px; só o anel abaixo de 32 px.
- Todos os SVG de origem têm `viewBox="0 0 512 512"`, sem `<style>`, sem `<script>` e sem referências externas.
- Commits só quando o autor autorizar, com a identidade Git dele e sem linhas de coautoria ou "gerado por".
- Não tocar em `dist/`, `node_modules/` nem nos `.tgz` do Companion.

## Review Focus

1. **Ícone ilegível a 16 px na barra de tarefas escura ou clara:** espera-se o anel de 8 segmentos reconhecível. Coberto pelo teste de mapeamento da Task 1 e pela verificação manual da Task 3.
2. **ICO com tamanhos em falta:** o Windows estica outro tamanho e o atalho fica desfocado. Espera-se 8 entradas (256, 128, 96, 64, 48, 32, 24, 16). Teste na Task 2.
3. **Cantos do ícone com fundo opaco:** espera-se transparência fora do quadrado arredondado. Teste na Task 2 (PNG com canal alfa).
4. **`npm run icon` falha em silêncio:** hoje o erro só é escrito na consola e o processo termina com sucesso. Espera-se código de saída 1. Passo na Task 2.
5. **Ícone antigo em cache no Windows depois de reinstalar:** não é defeito da app. Fica na verificação manual da Task 3 como nota, sem teste.

---

### Task 1: Desenhos de origem e regra dos tamanhos

**Files:**
- Create: `assets/icon-32.svg`, `assets/icon-16.svg`, `assets/icon-dark.svg`
- Modify (substituir o conteúdo): `assets/icon.svg`, `assets/icon-white.svg`
- Create: `scripts/icon-sources.js`
- Create: `tests/icons.test.js`
- Modify: `package.json` (script `test`)

Os cinco SVG finais estão em `docs/superpowers/plans/fase-1-icones/` com os mesmos nomes; copiar sem alterar.

**Interfaces:**
- Produces (em `scripts/icon-sources.js`, CommonJS, sem `require('electron')`):
  - `ICON_SOURCES: { master: 'assets/icon.svg', s32: 'assets/icon-32.svg', s16: 'assets/icon-16.svg', white: 'assets/icon-white.svg', dark: 'assets/icon-dark.svg' }`
  - `sourceForSize(size: number): 'master' | 's32' | 's16'`
  - `ICO_SIZES: number[]` = `[256, 128, 96, 64, 48, 32, 24, 16]`
  - `ICNS_SIZES: number[]` = `[16, 32, 64, 128, 256, 512, 1024]`

- [ ] **Step 1: Criar o ramo**

Run: `git switch -c v4/fase-1-logo`
Expected: `Switched to a new branch 'v4/fase-1-logo'`

- [ ] **Step 2: Escrever o teste que falha**

```js
// tests/icons.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const { ICON_SOURCES, sourceForSize, ICO_SIZES, ICNS_SIZES } = require('../scripts/icon-sources.js');

test('icon size rule: master from 48px, simplified 32-47px, ring only below 32px', () => {
    assert.strictEqual(sourceForSize(1024), 'master');
    assert.strictEqual(sourceForSize(48), 'master');
    assert.strictEqual(sourceForSize(47), 's32');
    assert.strictEqual(sourceForSize(32), 's32');
    assert.strictEqual(sourceForSize(31), 's16');
    assert.strictEqual(sourceForSize(24), 's16');
    assert.strictEqual(sourceForSize(16), 's16');
});

test('icon size lists', () => {
    assert.deepStrictEqual(ICO_SIZES, [256, 128, 96, 64, 48, 32, 24, 16]);
    assert.deepStrictEqual(ICNS_SIZES, [16, 32, 64, 128, 256, 512, 1024]);
});

test('icon sources exist and are self-contained 512 SVGs', () => {
    assert.deepStrictEqual(Object.keys(ICON_SOURCES).sort(), ['dark', 'master', 's16', 's32', 'white']);
    for (const rel of Object.values(ICON_SOURCES)) {
        const svg = fs.readFileSync(path.join(root, rel), 'utf8');
        assert.ok(svg.startsWith('<svg'), rel + ' must start with <svg');
        assert.ok(svg.includes('viewBox="0 0 512 512"'), rel + ' viewBox');
        assert.ok(!/<style|<script|href=|url\(http/i.test(svg), rel + ' must be self-contained');
    }
});

test('single-colour sources use one hue only', () => {
    const white = fs.readFileSync(path.join(root, ICON_SOURCES.white), 'utf8');
    const dark = fs.readFileSync(path.join(root, ICON_SOURCES.dark), 'utf8');
    assert.ok(!/#22C55E|#EF4444|#F59E0B/i.test(white + dark), 'no status colours in single-colour icons');
    assert.ok(!white.includes('<rect width="512"'), 'white icon has no tile');
});
```

- [ ] **Step 3: Juntar o teste ao `npm test`**

Em `package.json`, o script `test` passa a:
`"node --test tests/server.test.js tests/frontend.test.js tests/icons.test.js"`

- [ ] **Step 4: Correr e ver falhar**

Run: `node --test tests/icons.test.js`
Expected: FAIL com `Cannot find module '../scripts/icon-sources.js'`

- [ ] **Step 5: Copiar os cinco SVG para `assets/` e implementar `scripts/icon-sources.js`**

`sourceForSize(size)`: `size >= 48` devolve `'master'`; `size >= 32` devolve `'s32'`; caso contrário `'s16'`.

- [ ] **Step 6: Correr e ver passar**

Run: `node --test tests/icons.test.js`
Expected: 4 testes, todos `pass`

- [ ] **Step 7: Commit (se autorizado)**

```bash
git add assets/icon.svg assets/icon-32.svg assets/icon-16.svg assets/icon-white.svg assets/icon-dark.svg scripts/icon-sources.js tests/icons.test.js package.json
git commit -m "icon: new Contagem artwork with per-size sources"
```

---

### Task 2: Gerar os ícones com a regra dos tamanhos

**Files:**
- Modify: `scripts/make-icon.js`
- Modify (gerados): `assets/icon.png`, `assets/icon.ico`, `assets/icon.icns`, `public/images/logo.png`, `public/favicon-16.png`, `public/favicon-32.png`
- Create (gerado): `assets/tray.png`
- Test: `tests/icons.test.js`

**Interfaces:**
- Consumes: `ICON_SOURCES`, `sourceForSize`, `ICO_SIZES`, `ICNS_SIZES` de `scripts/icon-sources.js`.
- Produces: os sete ficheiros gerados acima. `assets/tray.png` é 32×32, feito a partir de `s32`.

- [ ] **Step 1: Escrever os testes que falham (acrescentar a `tests/icons.test.js`)**

```js
function pngInfo(file) {
    const b = fs.readFileSync(path.join(root, file));
    assert.strictEqual(b.toString('latin1', 1, 4), 'PNG', file + ' is a PNG');
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b.readUInt8(25) };
}

test('generated PNGs have the expected sizes and an alpha channel', () => {
    const expected = {
        'assets/icon.png': 256, 'assets/tray.png': 32, 'public/images/logo.png': 256,
        'public/favicon-32.png': 32, 'public/favicon-16.png': 16,
    };
    for (const [file, size] of Object.entries(expected)) {
        const info = pngInfo(file);
        assert.strictEqual(info.width, size, file + ' width');
        assert.strictEqual(info.height, size, file + ' height');
        assert.strictEqual(info.colorType, 6, file + ' must be RGBA');
    }
});

test('icon.ico holds the 8 sizes in order', () => {
    const b = fs.readFileSync(path.join(root, 'assets/icon.ico'));
    assert.strictEqual(b.readUInt16LE(4), ICO_SIZES.length);
    const sizes = ICO_SIZES.map((_, i) => b.readUInt8(6 + 16 * i) || 256);
    assert.deepStrictEqual(sizes, ICO_SIZES);
});

test('icon.icns is well formed', () => {
    const b = fs.readFileSync(path.join(root, 'assets/icon.icns'));
    assert.strictEqual(b.toString('ascii', 0, 4), 'icns');
    assert.strictEqual(b.readUInt32BE(4), b.length);
});
```

- [ ] **Step 2: Correr e ver falhar**

Run: `node --test tests/icons.test.js`
Expected: FAIL em `assets/tray.png` (ENOENT)

- [ ] **Step 3: Alterar `scripts/make-icon.js`**

- Remover `boostStrokes`, a lista local `ICO_SIZES` com `boost` e as constantes `SVG_BLUE` / `SVG_WHITE`.
- Ler os SVG através de `ICON_SOURCES`. Rasterizar uma vez a 1024 px cada um de `master`, `s32`, `s16` e `white` com o `rasterizeLarge` existente.
- Para cada tamanho, reduzir com o `downscale` existente a imagem grande indicada por `sourceForSize(size)`.
- Saídas: `assets/icon.png` (256, `master`); `assets/tray.png` (32, `s32`); `public/images/logo.png` (256, `white`); `public/favicon-32.png` (32); `public/favicon-16.png` (16); `assets/icon.ico` (cada tamanho de `ICO_SIZES`); `assets/icon.icns` (cada tamanho de `ICNS_SIZES`; o de 1024 usa a imagem grande de `master` sem reduzir).
- No `catch`, além de escrever o erro, definir `process.exitCode = 1`.
- Atualizar o comentário do topo do ficheiro para descrever as novas origens.

- [ ] **Step 4: Gerar os ícones**

Run: `npm run icon`
Expected: última linha começa por `OK:` e o código de saída é 0

- [ ] **Step 5: Correr e ver passar**

Run: `node --test tests/icons.test.js`
Expected: 7 testes, todos `pass`

- [ ] **Step 6: Commit (se autorizado)**

```bash
git add scripts/make-icon.js assets/icon.png assets/icon.ico assets/icon.icns assets/tray.png public/images/logo.png public/favicon-16.png public/favicon-32.png tests/icons.test.js
git commit -m "icon: generate all icon files from per-size sources"
```

---

### Task 3: A app usa os ícones novos

**Files:**
- Modify: `main.js` (função `createTray`, cerca da linha 45)
- Test: `tests/icons.test.js`

**Interfaces:**
- Consumes: `assets/tray.png` da Task 2.

- [ ] **Step 1: Escrever o teste que falha (acrescentar a `tests/icons.test.js`)**

```js
test('tray uses the small-size artwork', () => {
    const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
    const tray = main.slice(main.indexOf('function createTray'), main.indexOf('function createTray') + 400);
    assert.ok(tray.includes("'tray.png'"), 'createTray must load assets/tray.png');
});
```

- [ ] **Step 2: Correr e ver falhar**

Run: `node --test tests/icons.test.js`
Expected: FAIL em "tray uses the small-size artwork"

- [ ] **Step 3: Em `main.js`, `createTray` passa a carregar `assets/tray.png`**

As janelas continuam a usar `assets/icon.png`.

- [ ] **Step 4: Correr todos os testes**

Run: `npm test`
Expected: todos `pass`, incluindo os 8 de `tests/icons.test.js` e os que já existiam

- [ ] **Step 5: Verificação manual na app**

Run: `npm start`
Confirmar, com a barra de tarefas do Windows em modo escuro e em modo claro:
- ícone da janela e da barra de tarefas é o Contagem;
- ícone da área de notificação reconhece-se como anel;
- logo branco no cabeçalho da app;
- favicon em `http://127.0.0.1:3000/` num browser.

Nota: depois de instalar uma build nova, o Windows pode mostrar o ícone antigo nos atalhos até a cache de ícones ser renovada.

- [ ] **Step 6: Commit (se autorizado)**

```bash
git add main.js tests/icons.test.js
git commit -m "tray: use the small-size icon artwork"
```
