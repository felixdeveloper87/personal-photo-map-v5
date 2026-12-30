# Editor de vídeos do PhotoMap

A Timeline, os países, os anos e os álbuns usam o mesmo editor. Depois de alterar as dependências, execute na raiz do projeto

```powershell
docker compose -f docker-compose.dev.yml up -d --build frontend
```

Abra http://localhost:5173, entre na sua conta e clique em **Generate video** numa coleção de pelo menos duas fotos. Use **Hear preview** para ouvir os cortes nas primeiras cinco fotos e mantenha a aba visível durante a gravação.

O ícone e o nome PhotoMap ficam no canto superior direito na prévia e no vídeo exportado. Em **Add audio**, escolha uma faixa e ajuste **Music starts at** para pular a introdução. Use as setas do teclado para ajustar em décimos de segundo ou **Reset** para voltar a zero. O último segundo fica reservado para reprodução. Se faltar música, a repetição começa no ponto escolhido. A análise de ritmo considera apenas o trecho restante.

## Fotos do vídeo

O editor abre com as fotos marcadas na galeria quando houver uma seleção. Caso contrário, começa em **Highlights**. **All photos** inclui todas as fotos disponíveis no ano, país, álbum ou linha do tempo abertos. Em **Choose photos**, filtre por ano ou país, selecione as miniaturas e confirme a quantidade no botão **Use**. **Select visible** adiciona o grupo filtrado à seleção. **Clear all** limpa a seleção inteira e **Cancel** mantém a montagem anterior. A seleção manual e a opção de usar todas as fotos preservam imagens semelhantes e não têm o limite de destaques.

## Travel Guide

O estilo inicial mostra o país e o ano na abertura de cada etapa. A linha entre países usa os pontos de referência do mapa local, por isso é ilustrativa. A contagem final considera as fotos incluídas no vídeo. Em **9:16 Reel** e **16:9 Wide**, **Export in 4K** aumenta a resolução de saída. A IA gera clipes menores, ampliados no vídeo final.

Se atualizar `src/data/map/countries.json`, regenere os contornos simplificados com `node frontend/src/components/features/videos/utils/buildAtlas.mjs` na raiz do projeto.

## Living Photos no Windows

1. No PC configurado, abra `C:\PhotoMapAI\Start-PhotoMap-AI.cmd` quando o serviço estiver desligado. Na primeira execução, aguarde o ComfyUI iniciar em `127.0.0.1:8188`.
2. Use o PhotoMap em `http://localhost:5173` no mesmo computador. Permita o acesso à rede local no navegador se solicitado. A origem deve coincidir com a configurada no ComfyUI.
3. Em **Animate a photo**, escolha uma miniatura, o movimento e a intensidade. **Generate clip** envia ao ComfyUI local uma cópia em PNG de até 768 pixels no lado maior, sem o nome original, EXIF ou áudio. A animação pode alterar detalhes ou rostos.
4. Confira a prévia e clique em **Use clip** para incluir a animação. As miniaturas com **Review** têm prévias pendentes. A exportação mantém a foto ou o último clipe aprovado até você confirmar a troca. **Discard** descarta a prévia, **Try again** gera outra versão e **Restore photo** volta à foto original. Confira **Included in video** e a contagem em **Create video**.
5. Para reaproveitar uma animação anterior, selecione a foto, clique em **Preview saved MP4** e escolha o clipe curto na pasta de saída do ComfyUI. Confirme com **Use clip**. O editor utiliza apenas a imagem do clipe e mantém a trilha da montagem.

O editor mantém as escolhas durante a sessão. O ComfyUI mantém cópias em `ComfyUI_windows_portable\ComfyUI\input` e vídeos em `ComfyUI_windows_portable\ComfyUI\output\PhotoMap`. Descartar uma prévia no PhotoMap preserva esses arquivos no disco. Os originais da galeria permanecem intactos.

Para instalar em outro PC com NVIDIA, use o [ComfyUI portátil](https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0) e os [três modelos do Wan 2.2 TI2V 5B](https://docs.comfy.org/tutorials/video/wan/wan2_2) nas pastas padrão do ComfyUI. Execute na pasta portátil

```powershell
.\python_embeded\python.exe -s ComfyUI\main.py --windows-standalone-build --disable-auto-launch --offline --listen 127.0.0.1 --enable-cors-header http://localhost:5173
```

## Fluxo de edição

- `hooks/usePhotoAnalysis.js` inicia um worker por análise e o encerra ao sair do editor. Com mais de 300 fotos, **Highlights** analisa uma amostra cronológica de 300. **All photos** e a seleção manual desativam a amostragem. **Skip** mantém a montagem básica.
- `utils/vision.worker.js` lê duas fotos por vez das URLs já cadastradas no PhotoMap. O navegador baixa os arquivos originais e reduz cada um para até 384 pixels no lado maior. A análise usa as cópias menores. Não há envio de imagens ou áudio a uma API de IA.
- `utils/photoAnalysis.js` mede exposição, detalhes, distribuição de cores e foco visual. A comparação de cenas combina a semelhança dos vetores normalizados com a disposição das cores. O resultado fica na memória da sessão do editor.
- `utils/reel.js` seleciona até 24 destaques, privilegia imagens de abertura e encerramento dentro do mesmo dia e capítulo e adapta a duração conforme o estilo, a energia e as mudanças de ano ou país. A data usa o ano da coleção e o nome do arquivo quando disponível.
- `services/video/audioProcessor.js` estima o andamento entre 60 e 180 BPM. Sem uma pulsação regular, os cortes usam os ataques detectados ou o ritmo do estilo. Uma faixa curta é repetida na gravação.
- `utils/reelRenderer.js` desenha a prévia e a exportação. Usa os limites do conjunto de rostos com margem para cabeça e queixo. Se um recorte cortar o grupo, entra o fundo desfocado. Sem rostos, usa a distribuição de detalhes.
- `utils/exportMp4.js` usa Mediabunny e WebCodecs para codificar os quadros em H.264 e o áudio em AAC. Quando indisponíveis, `hooks/useVideoGenerator.js` usa MediaRecorder em tempo real e FFmpeg.wasm para converter WebM em MP4. Se a conversão falhar, o arquivo permanece WebM.

## Modelos locais

Mantenha os dois modelos em `frontend/public/models`. Os arquivos usados são os originais do Google MediaPipe, versão 1.

| Modelo | Função | Arquivo de origem |
| --- | --- | --- |
| BlazeFace Short Range | Localização de rostos | [float16](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite) |
| MobileNet V3 Small | Comparação visual | [float32](https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite) |

O Vite empacota os módulos WebAssembly do MediaPipe e FFmpeg. A análise usa cerca de 16 MB de modelos e código no primeiro carregamento, além das próprias fotos. O núcleo de conversão tem cerca de 32 MB e só é necessário quando a gravação gera WebM. A análise pode demorar em redes lentas ou aparelhos antigos. A detecção é aproximada, especialmente para rostos pequenos ou distantes.

## Verificação

Na pasta `frontend`, execute

```powershell
node --test src/components/features/videos/utils/*.test.js
npm.cmd run build
```

Para verificar visualmente, combine uma foto de grupo, uma paisagem, duas fotos quase idênticas e uma faixa com pulsação marcada. Compare Flow, Pulse e Cinema. Confira a preservação das pessoas nas bordas, a opção de restaurar todas as fotos e o áudio no arquivo exportado.
