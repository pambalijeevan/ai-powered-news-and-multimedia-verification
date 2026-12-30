# VeriFrame v2.3 — AI-Powered News and Multimedia Verification

Privacy-first browser image and video-frame screening. No uploaded user media, account, backend, API key, analytics, or externally fetched model assets. This version is limited to image classification and video-frame screening; text and audio verification are not included.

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
