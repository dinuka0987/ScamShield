# Local OCR runtime

The user explicitly approved adding local OCR assets for image analysis.
These files are vendored runtime assets; no package declaration or lockfile
is changed. They are loaded from this application's origin, never a CDN.

- Tesseract.js **6.0.1**: browser ESM bundle and worker; Apache-2.0.
- tesseract.js-core **6.0.0**: LSTM-only SIMD and non-SIMD loaders with embedded
  WebAssembly; Apache-2.0. The worker chooses the appropriate local loader.
- @tesseract.js-data/eng **1.0.0**, `4.0.0_best_int/eng.traineddata.gz`:
  English language model. The npm wrapper declares MIT; upstream naptha/tessdata
  carries Apache-2.0. The upstream model license is included alongside the
  runtime and bundle/transitive notices. Do not remove those notices.

`provenance.json` records pinned npm tarball integrity and SHA-256 hashes of
the copied files. Packages were retrieved with `npm pack` using normal TLS
and registry integrity verification. Runtime assets are copied unchanged,
including the original gzip model. The raw model hash is also recorded.
Source maps and unused Legacy OCR engines are omitted.

OCR options explicitly set local worker, core and language paths and
`cacheMethod: 'none'`. Images and recognized text must never be cached, logged,
or transmitted. Language/code downloads from this same origin are necessary on
first use; this is not an offline installation or a service-worker cache.

The core loaders embed their Wasm; the original language model is gzip data.
The development server must allow `.gz` in the existing src/web asset allowlist.
Serve the file without HTTP Content-Encoding: the worker decompresses the
original model bytes in memory. No separate `.wasm` file is requested.

To reproduce package retrieval outside the checkout:

```sh
npm pack tesseract.js@6.0.1 tesseract.js-core@6.0.0 @tesseract.js-data/eng@1.0.0
```

Extract each archive separately and copy only the paths named above, plus the
license/notice files. Compare archive integrity and copied-file hashes with
`provenance.json` before replacing assets. Review upstream compatibility and
licenses when updating; do not silently substitute versions or use CDN fallbacks.
