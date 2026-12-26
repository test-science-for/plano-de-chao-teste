# Voz sem internet (peça separada)

Esta pasta **não** faz parte da licença do Plano de Chão. Tudo aqui dentro é [GPL-3.0-or-later](LICENSE), menos onde diz o contrário abaixo.

É um programa à parte: roda num Worker próprio, recebe um som (WAV) e devolve o texto. O app só troca essas duas coisas com ele, e funciona sem esta pasta.

| Arquivo | O que é | Origem |
|---|---|---|
| `ouvinte.js` | recebe o som e devolve o texto | escrito para este projeto, GPL-3.0-or-later |
| `tinyasr.wasm`, `tinyasr-relaxed.wasm` | motor do TinyASR, sem alteração | https://dkaraush.github.io/tinyasr/web/ em 25/12/2026 |
| `en-es-it-pt.tzf.gz` | modelo com português, sem alteração | https://huggingface.co/TelegramMessenger/TinyASR, revisão `7a22af6ecb5b28aab96afb92be6b528b079a4d7d` |
| `silero_vad.onnx.gz` | Silero VAD, separa fala de silêncio (licença MIT, https://github.com/snakers4/silero-vad) | mesma revisão |

- Código-fonte do motor: https://github.com/dkaraush/tinyasr
- Treino e pesos completos do modelo: https://huggingface.co/TelegramMessenger/TinyASR
- O modelo foi treinado principalmente com o YODAS v3 (ESPnet, CC BY 3.0): https://huggingface.co/datasets/espnet/yodas3
