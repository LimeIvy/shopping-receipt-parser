# Third-party components and dataset attribution

The MIT license in this repository covers the original source code, not third-party resources. The following resources are downloaded from external providers or were consulted during development; their files are not distributed in this repository or the npm package.

| Resource | Provider | License | Purpose |
| --- | --- | --- | --- |
| [PP-OCRv6 Small detector (ONNX)](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx) | PaddlePaddle | Apache-2.0 | Text detection |
| [PP-OCRv6 Small recognizer (ONNX)](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx) | PaddlePaddle | Apache-2.0 | Text recognition and character dictionary |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Microsoft and contributors | MIT | Browser inference (1.22.0) |
| [js-yaml](https://github.com/nodeca/js-yaml) | js-yaml contributors | MIT | YAML dictionary parsing (4.3.3) |
| [Japanese Receipt Image Dataset (Detailed Annotations)](https://huggingface.co/datasets/IngCrowd/japanese-receipts-detailed) | IngCrowd Inc. (株式会社イングクラウド) | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) | Non-commercial development and evaluation reference; not included in the software |

Dataset attribution: IngCrowd Inc., Japanese Receipt Image Dataset (Detailed Annotations), https://huggingface.co/datasets/IngCrowd/japanese-receipts-detailed. The supplied images were inspected and validated as test inputs; no model training or exhaustive OCR accuracy benchmark was performed. Do not redistribute dataset contents under this repository's MIT license. Commercial use of the dataset requires separate permission where applicable.
