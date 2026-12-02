# Corretor de Gabarito

App web instalável (PWA) para corrigir cartões‑resposta com a câmera do celular. A nota sai na hora, funciona sem internet e os dados ficam no próprio aparelho.

- **Corrigir:** câmera ao vivo com realidade aumentada. Marca ✓ verde no acerto, ✗ vermelho no erro e um círculo tracejado na alternativa correta (âmbar se a questão ficou em branco). Dupla marcação anula a questão. A nota trava depois de 3 leituras iguais seguidas, com bipe e vibração. Também aceita foto.
- **Gabaritos:** vários gabaritos salvos (prova/turma), com valor por questão. Imprime o cartão‑resposta em A4, com 1 a 5 colunas de questões conforme o tamanho da prova.
- **Resultados:** histórico por gabarito, com média, maior e menor nota e as questões mais erradas. Exporta para **CSV**, **Excel (XLSX)** ou copia para colar na planilha.
- O cartão é lido **girado** (90°, 180°, 270°), em perspectiva, com pouca luz, sombra, desfoque leve e marcação fraca.

---

## 1. Publicar (passo a passo)

A câmera do navegador **só funciona em HTTPS**. As duas opções abaixo já dão HTTPS de graça.

### Opção A: GitHub Pages (recomendada; o deploy é automático a cada `git push`)

1. Crie um repositório vazio no GitHub, por exemplo `corretor-gabarito`. Pode ser público ou privado; o Pages de repositório privado exige plano pago.
2. Envie o código. Na pasta do projeto:
   ```bash
   git remote add origin https://github.com/SEU_USUARIO/corretor-gabarito.git
   git push -u origin main
   ```
3. No GitHub, abra **Settings → Pages**. Em **Build and deployment → Source**, escolha **GitHub Actions**.
4. Abra a aba **Actions**. O workflow **"Testes e deploy (GitHub Pages)"** roda os testes, faz o build e publica. Se ele tiver rodado antes do passo 3 e falhado, clique em **Re-run jobs**.
5. O endereço aparece no fim do job `deploy`:
   `https://SEU_USUARIO.github.io/corretor-gabarito/`

> O workflow monta o app para o caminho `/<nome-do-repositório>/`. Para usar um repositório `SEU_USUARIO.github.io` ou um domínio próprio, que ficam na raiz, troque `BASE_PATH` no `.github/workflows/deploy.yml` por `/`.

### Opção B: Vercel

1. Em <https://vercel.com/new>, importe o repositório do GitHub. O `vercel.json` já define o build (`npm run build`) e a pasta `dist`.
2. Clique em **Deploy**. Não precisa de variável de ambiente, porque a base padrão já é `/`.
3. Pela linha de comando também funciona: `npx vercel` e depois `npx vercel --prod`.

## 2. Instalar no celular

| Aparelho | Como instalar |
|---|---|
| **Android (Chrome)** | Abra o endereço → toque em **Instalar app** (botão no topo) ou menu ⋮ → **Instalar app** |
| **iPhone/iPad (Safari)** | Abra o endereço → **Compartilhar** → **Adicionar à Tela de Início** |

Depois de aberto uma vez, o app funciona **sem internet**. Quando houver versão nova, aparece o aviso “Nova versão disponível → Atualizar”.

Limitações do iOS: o Safari não oferece **vibração**, e a **lanterna** costuma não estar disponível para sites. O app mostra o botão de lanterna só quando o aparelho suporta, e no iOS o aviso de leitura estável é apenas o bipe.

## 3. Como usar

1. **Gabaritos → + Novo:** dê nome e turma, informe o número de questões e de alternativas e toque na alternativa certa de cada questão. Ajuste os valores se quiser.
2. **Imprimir cartão‑resposta:** gera uma folha A4 para os alunos, já no formato que o leitor entende.
3. **Corrigir → Câmera ao vivo:** enquadre o cartão inteiro, com os 4 quadrados dos cantos visíveis. Quando a nota travar (faixa verde e bipe), digite o nome ou número do aluno e toque em **Registrar nota**.
4. **Resultados:** copie para a planilha ou baixe em CSV/XLSX.

Dicas: use boa luz (o botão 🔦 aparece quando o aparelho tem lanterna) e um fundo escuro atrás da folha. Se o celular tiver várias câmeras traseiras, o botão de trocar câmera alterna entre as lentes, e a escolha fica salva.

Os dados ficam no **IndexedDB do navegador**, ou seja, neste aparelho e neste navegador. Exporte os resultados com regularidade: limpar os dados do site apaga o histórico. Notas registradas no protótipo antigo (localStorage) são migradas automaticamente na primeira abertura.

---

## 4. Desenvolvimento

Requer Node 22+.

```bash
npm install
npm run dev        # http://localhost:5173 (câmera funciona em localhost)
npm test           # Vitest: motor, correção, exportação, cartão
npm run build      # gera dist/ (PWA completo)
npm run preview    # serve o dist/ localmente
npm run bench      # tempo do motor por quadro
npm run fixtures   # regenera tests/fixtures/synthetic (precisa das fontes do sistema)
npm run icons      # regenera public/icons
```

Para testar a câmera **no celular durante o desenvolvimento**, o endereço precisa ser HTTPS ou `localhost`. O mais simples é:
- usar o deploy (Pages/Vercel); ou
- no Android, ligar o cabo USB, abrir `chrome://inspect` → **Port forwarding** `5173 → localhost:5173` e acessar `http://localhost:5173` no celular.

### Estrutura

```
src/
  omr/              motor de leitura óptica — TypeScript puro, sem DOM
    image.ts          tons de cinza, imagem integral, limiar adaptativo, componentes conexos
    markers.ts        4 marcadores de canto (anel quadrado + quadrado sólido)
    geometry.ts       homografia e retificação (bilinear)
    orientation.ts    detecção de 0°/90°/180°/270° pela faixa preta de cabeçalho
    bubbles.ts        bolhas em vários limiares + inferência da grade + blocos (colunas)
    analyze.ts        pipeline completo
    worker.ts         Web Worker que roda o motor
  card/card.ts      gerador do cartão‑resposta (SVG A4) — usado no app e nos testes
  core/             regras sem interface: correção, IndexedDB, exportação CSV/XLSX
  ui/               abas (scan, keys, results), câmera, pool de workers, AR, bipe/vibração
tests/
  fixtures/real/       fotos reais + .json com as respostas esperadas
  fixtures/synthetic/  cartões gerados com rotação, perspectiva, escuro, desfoque etc.
  legacy/omr-legacy.js motor original do protótipo (referência do teste de equivalência)
scripts/            geração de fixtures, ícones e benchmark
```

### O motor

O motor foi portado do protótipo **preservando a lógica e os limiares**. O teste `omr.equivalence.test.ts` garante saída **idêntica** à do `OMR` original em cartões de uma coluna em pé. Sobre essa base entraram três adições, que só agem quando necessário:

1. **Orientação.** Os triângulos de alinhamento ficam no meio de cada borda e são simétricos, então não distinguem 0° de 180°. Por isso a orientação vem da **faixa preta de cabeçalho** (“QUESTÃO | ALTERNATIVAS”), que fica acima das bolhas. O motor localiza a faixa em relação à grade (acima, à direita, abaixo ou à esquerda), reordena os cantos e retifica de novo. Quando não há faixa, assume 0°, como no protótipo.
2. **Várias colunas de questões.** Quando o vão entre as colunas de bolhas passa de 2,3× o espaçamento entre alternativas, a grade é dividida em blocos. A leitura segue bloco por bloco, de cima para baixo.
3. **Coluna perdida.** Em baixa resolução, um contorno fino pode sumir. Se o vão entre duas colunas for ~2× o passo, o motor interpola a coluna que falta.

Restrições para quem quiser desenhar o **próprio cartão**:
- quatro marcadores de canto, cada um um anel quadrado com quadrado sólido no centro, com o sólido ocupando ~40% do lado;
- bolhas com diâmetro entre **3,5% e 14%** da distância entre os centros dos marcadores;
- faixa preta acima de cada coluna de questões;
- vão entre colunas de questões de pelo menos 2,5× o espaço entre alternativas.

### Desempenho

O motor roda num **Web Worker**. Com mais de 2 núcleos disponíveis, o app abre **2 workers**, que analisam quadros alternados em paralelo, e a interface não trava. Durante a câmera ao vivo, o contador de **leituras/s** aparece no canto do visor.

`npm run bench` (quadro de 800 px, num notebook):

| Caso | Mediana |
|---|---|
| foto real, 1 coluna | ~23 ms |
| 2 colunas × 5 alternativas | ~27 ms |
| 3 colunas × 4 alternativas | ~28 ms |
| quadro sem cartão | ~5 ms |

Um celular intermediário costuma ser 4–6× mais lento por núcleo, o que dá cerca de 115–170 ms por quadro em cada worker. Com 2 workers, isso rende **~12–17 leituras/s**, acima da meta de 8. No navegador de teste (Chromium com câmera simulada) foram medidas 40–54 leituras/s.

### Testes

- `omr.equivalence`: saída idêntica ao motor original, na foto real e em sintéticos de 1 coluna, em 3 escalas.
- `omr.real`: cada foto em `fixtures/real/` com o seu `.json` de respostas, mais variações geradas na hora: rotação 90°/180°/270°, escura, baixa resolução, desfocada e 800 px.
- `omr.synthetic`: 38 cartões, de 2 a 5 alternativas e de 1 a 3 colunas, com rotação, perspectiva, inclinação, escuro com luz amarela, sombra, desfoque, marcação fraca (lápis), baixa resolução e combinações.
- `grade`, `export` e `card`: regras de correção, CSV/XLSX (inclusive a validade do arquivo zip) e limites do cartão.

**Para adicionar uma foto real:** salve `tests/fixtures/real/minha-foto.jpg` e crie `minha-foto.json`:

```json
{ "nQ": 10, "nA": 5, "expected": [[0], [3], [], [1, 2], [4], [0], [0], [2], [3], [1]] }
```

Em `expected`, `[]` significa questão em branco e `[1, 2]` significa dupla marcação. O teste roda essa foto e as variações automaticamente.
