# Editor de vídeos do PhotoMap

A Timeline, os países, os anos e os álbuns usam o mesmo editor. Depois de alterar as dependências, execute na raiz do projeto

```powershell
docker compose -f docker-compose.dev.yml up -d --build frontend
```

Abra http://localhost:5173, entre na sua conta e clique em **Generate video** numa coleção de pelo menos duas fotos. Use **Hear preview** para ouvir os cortes nas primeiras cinco fotos e mantenha a aba visível durante a gravação.

O ícone e o nome PhotoMap ficam no canto superior direito na prévia e no vídeo exportado. Em **Add audio**, escolha uma faixa e ajuste **Music starts at** para pular a introdução. Use as setas do teclado para ajustar em décimos de segundo ou **Reset** para voltar a zero. O último segundo fica reservado para reprodução. Se faltar música, a repetição começa no ponto escolhido. A análise de ritmo considera apenas o trecho restante.

## Fluxo de edição

- `hooks/usePhotoAnalysis.js` inicia um worker por análise e o encerra ao sair do editor. Com mais de 300 fotos, a seleção padrão analisa uma amostra cronológica de 300. **Include all** desativa tanto a amostragem quanto a seleção. **Skip** mantém a montagem básica.
- `utils/vision.worker.js` lê duas fotos por vez das URLs já cadastradas no PhotoMap. O navegador baixa os arquivos originais e reduz cada um para até 384 pixels no lado maior. A análise usa as cópias menores. Não há envio de imagens ou áudio a uma API de IA.
- `utils/photoAnalysis.js` mede exposição, detalhes, distribuição de cores e foco visual. A comparação de cenas combina a semelhança dos vetores normalizados com a disposição das cores. O resultado fica na memória da sessão do editor.
- `utils/reel.js` seleciona até 24 destaques, privilegia imagens de abertura e encerramento dentro do mesmo dia e capítulo e adapta a duração conforme o estilo, a energia e as mudanças de ano ou país. A data usa o ano da coleção e o nome do arquivo quando disponível.
- `services/video/audioProcessor.js` estima o andamento entre 60 e 180 BPM. Sem uma pulsação regular, os cortes usam os ataques detectados ou o ritmo do estilo. Uma faixa curta é repetida na gravação.
- `utils/reelRenderer.js` desenha a prévia e a exportação. Usa os limites do conjunto de rostos com margem para cabeça e queixo. Se um recorte cortar o grupo, entra o fundo desfocado. Sem rostos, usa a distribuição de detalhes.
- `hooks/useVideoGenerator.js` grava o Canvas em tempo real. O navegador tenta gerar MP4 diretamente. O FFmpeg local converte WebM quando necessário. Se a conversão falhar, o arquivo permanece WebM.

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
node src/components/features/videos/utils/reel.test.js
npm.cmd run build
```

Para verificar visualmente, combine uma foto de grupo, uma paisagem, duas fotos quase idênticas e uma faixa com pulsação marcada. Compare Flow, Pulse e Cinema. Confira a preservação das pessoas nas bordas, a opção de restaurar todas as fotos e o áudio no arquivo exportado.
