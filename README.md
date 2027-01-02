# VeriFrame v2.4 — AI-Powered News and Multimedia Verification

Privacy-first browser image, video-frame, speech and English text screening. No uploaded user media, account, backend, API key, analytics, or externally fetched model assets. All four modes provide locally generated PDF reports.

## Development
Use Node.js 20.19+ or 22.12+; install dependencies with `npm ci`, start with `npm start`, run tests with `npm test`, and build locally with `npm run build`. `npm run test:inference` additionally requires FFmpeg and runs actual local worker inference against generated test patterns.

## GitHub Pages
The `docs/` directory is the static production build for `https://pambalijeevan.github.io/ai-powered-news-and-multimedia-verification/`. To rebuild it, run `npm ci` and `npm run build -- --base=/ai-powered-news-and-multimedia-verification/ --outDir=docs --emptyOutDir`; then restore the empty `docs/.nojekyll` file before committing. In GitHub Pages Settings, choose deploy from branch `main`, folder `/docs`. For local development and other root-hosted static services, use the default `npm run build`.

## Detection and limitations
Image path: Community Forensics Frontier (MIT), using its published preprocessing and calibration. Video: equal mean of Frontier and GPTTrace CF ViT-S (CC BY-SA 4.0) per sampled still frame. The app reports model scores and an inconclusive result for weak/mixed evidence; it is not proof of provenance, temporal deepfake analysis, or a claim about the truth of the content.

On a limited, separate holdout of 40 images, the selected image model achieved 87.5% balanced accuracy at the model author's binary evaluation threshold (18/20 AI and 17/20 non-AI); four strong verdicts were wrong. On a separate holdout of eight videos, the selected frame ensemble achieved 87.5% at the evaluation threshold (3/4 AI and 4/4 non-AI), with six of eight classified as inconclusive by the stricter app policy. These small benchmarks are not universal accuracy guarantees and model-training overlap cannot be ruled out. Do not rely on this detector for consequential decisions.

## Third-party licensing
The unchanged bundled model weights retain their upstream licenses, respectively MIT and CC BY-SA 4.0. ONNX Runtime and React are MIT-licensed. Attribution, model revisions, checksums, and license texts/links are in `assets/licenses/` and `assets/model/*NOTICE.txt`. No blanket license is asserted over all components.

### Human-readable reports
The Download report button saves a readable, printable PDF generated entirely on the device (.pdf). It includes the actual verdict and reason, complementary model signals, selected models, the sampled frame timestamps and per-model scores for video, applicable thresholds, and limitations. No raw JSON or logits are exported by default. No PDF generation service or extra dependency is used. The classifier and decision policy remain unchanged. Reports include the selected filename; review before sharing.

## v2.4 audio, text and reference similarity
Modes:
* Image: original Frontier image detector. Video: original Frontier + GPTTrace sampled-frame detector. Original model files, bundle, worker and report generation are byte-for-byte preserved.
* Audio: GPTTrace WavLM-base-plus v3, quantized MatMul-only ONNX; mono 16 kHz, up to four evenly spaced 4-second windows, short clips repeat padded, per-window normalization. Mean logit difference is converted to a class signal. Speech only, 2–60s / 20 MB.
* Text: TMR RoBERTa quantized ONNX; official tokenizer, up to 2,040 content tokens, scored chunks. Primarily English prose, at least 50 words.
* Similarity: optional pasted references or up to five .txt/.md files. Exact normalized 5-word matches cover submitted-word positions. Percent is the union of matched word positions across provided references, not an internet search or proof of plagiarism. No reference = Not assessed.
* All four modes have downloadable PDF reports.

Models and attribution:
Audio: https://huggingface.co/nakas/gpttrace-wavlm-audio-v3 (CC BY-SA 4.0). Revision c4c32cbedfc8d7f037181f4ba3d387bc6be8d96f; hash 81ecdf5bb8b9f7755718a26e16d2d1dbc0087339daaa14666ff3a1f03a513e73. Unmodified published ONNX weights, whose source/model card is bundled under assets/extensions/WAVLM_MODEL_CARD.md. License terms: https://creativecommons.org/licenses/by-sa/4.0/. Original code/methodology https://github.com/andrewnakas/gpttrace (MIT).
Text: https://huggingface.co/onnx-community/tmr-ai-text-detector-ONNX (MIT), original Oxidane/tmr-ai-text-detector. Revision b9aa251e5bcda7e429fcc936767d921435945b60; hash a1ff8a917090467375ceaf47667459e431217d5691df463c57b7194624f3ff79. Model card bundled as TMR_MODEL_CARD.md.
Tokenizer: @huggingface/tokenizers 0.3.0 (Apache-2.0, package LICENSE bundled). ONNX Runtime Web v1.22.0 (MIT; existing license bundled).
Original visual attribution files and model notices remain in assets/model and assets/runtime.

Validation (Jan 2 2027, Chromium CPU/WASM):
- Original image and video rendered/inferred from generated smoke-test media; both original PDFs downloaded.
- Text: known generated paragraph model score 98.7% AI, historic human-written excerpt 47.2% AI (Inconclusive); identical reference 100.0% matched words, absent reference Not assessed.
- Audio: Windows SAPI computer voice 100.0% spoof, public Narsil/asr_dummy human-speech test excerpt 0.0% spoof (rounded outputs).
- New text/audio PDFs downloaded and opened/rendered; browser logged zero external requests and exceptions; 390px mobile test did not horizontally overflow.
- These are smoke tests, NOT measured accuracy or clinical/security-grade guarantees. Scores are uncalibrated model class signals and cannot prove authorship or authenticity. No factual fake-news verification is performed. Do not use these results alone for serious decisions. Inconclusive is intentional.


The two new ONNX artifacts are stored as 48 MiB parts to keep each GitHub file comfortably below the 100 MB limit; the browser verifies the reconstructed original SHA-256 before inference. No Git LFS or API is required.
