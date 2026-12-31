# Violão 3D CCB

Aplicativo de estudo e gravação dos **480 hinos** do Hinário 5 da CCB
no **violão folk inteiro em 3D**, em tela horizontal 16:9, com o
violão de frente, a tablatura e a letra acompanhando a execução.

É o aplicativo de violão da linha 3D (Sax, Cordas, Clarinetes,
Metais, Teclas, Flautas, Gaita e Soprano e Acordes), reaproveitando
a base musical do **Soprano e Acordes CCB** — mesmos modos, mesma
digitação e mesmos sons — com o violão inteiro no lugar do braço
em diagonal.

## O violão

- Violão **folk com corte meia-lua em C** (cutaway), corpo inteiro
  no quadro, **cabeça à direita**.
- Cordas na ordem de quem olha o violão de frente: **Mi grave em
  cima** e **mizinha embaixo**.
- **Abertura:** o violão aparece de costas e gira para a frente
  antes de começar a tocar.
- **Marca d'água @FingerstyleCCB** na tela e na gravação.
- Cada nota acende na casa e na corda em que é tocada, com a
  tablatura e a letra rolando junto.

## Modos

Os mesmos modos do Soprano e Acordes CCB:

- **Soprano + acordes** — a melodia (voz soprano) com os acordes
  ao fundo, como um segundo violão invisível.
- **Acordes suaves** — o soprano original com o acompanhamento
  dedilhado (suave) ao fundo.
- **Solo + baixo** — a melodia com a linha do baixo.
- **Só solo** — somente a melodia, sem acompanhamento.
- **Fingerstyle fácil** — sempre no tom mais fácil, acordes simples do
  começo do braço (formas abertas e pestanas iniciais como F e Bm),
  baixo no tempo e acompanhamento repetindo na mesma corda nos
  contratempos, com cores por voz.
- **Fingerstyle avançado** — o mesmo padrão, com o acompanhamento em
  duas cordas alternadas nos contratempos e baixo alternando
  tônica/quinta.

Nos dois fingerstyles, quando o soprano sobe no braço a posição do
acorde acompanha a região da melodia (forma móvel/pestana do mesmo
acorde), para a mão alcançar tudo junto numa janela de até 3 casas; e
nota que pode ser corda solta sai solta, salvo corda ocupada.

O acompanhamento só começa junto com a primeira nota da voz solo,
nunca antes (regra da linha 3D). Um verso só com coro é o padrão,
com opção de hino inteiro.

## Como usar

- **Buscar o hino** por número, título ou autor na biblioteca dos
  480 hinos; também abre arquivo MXL/MusicXML seu.
- **Escolher o modo** (acima), o andamento e a cor de destaque.
- **Tocar** e acompanhar a digitação no violão 3D, a tablatura e
  a letra.
- **Gravar:** a gravação de vídeo é automática do início — ao
  clicar em gravar, o aplicativo volta ao começo do hino, toca e
  grava sozinho, já com a abertura e a marca d'água; ao final é
  só salvar ou compartilhar o vídeo.
- **Orientação:** o aplicativo é feito para a tela deitada
  (horizontal, 16:9) — vire o celular para o violão inteiro
  caber no quadro. Instalado como PWA, ele abre já em paisagem.

## Offline e modo leve

- **PWA/offline:** depois do primeiro acesso, o aplicativo, os
  sons de violão (nylon e aço) e os hinos baixados ficam guardados
  no aparelho e funcionam sem internet.
- **Modo leve** para celular fraco: reduz os efeitos visuais para
  tocar e gravar sem travar em aparelhos de menor capacidade.

## Estado

- **Sem trava de Pro por enquanto** — todos os modos liberados;
  Pro e preço ainda a decidir.
- **Não publicado:** versão local, em construção e teste. Nenhum
  repositório remoto nem ficha de loja por enquanto.

## Estrutura

```
index.html          tela do aplicativo (16:9)
style.css           visual
manifest.json       PWA (paisagem, tema escuro)
sw.js               service worker / cache offline
privacidade.html    política de privacidade
icons/              ícones do aplicativo (ícone oficial da linha 3D)
hinos/              480 hinos em MXL + index.json (catálogo)
sounds/nylon/       amostras de violão de nylon (MIDI 38–79)
sounds/steel/       amostras de violão de aço (MIDI 38–79)
js/                 xml, mxl, harmony, guitar, fingering, arrange,
                    synth, render, fretboard, guitar3d, player,
                    pro e app
```

## Como rodar localmente

Sirva a pasta com qualquer servidor HTTP estático, por exemplo:

```sh
python3 -m http.server 8000
```

e abra `http://localhost:8000/` no navegador. Abrir o
`index.html` direto pelo arquivo não funciona: o navegador bloqueia
a leitura dos hinos e o service worker fora de um servidor.

## Licenças dos sons

Ver `CREDITS.md`.
