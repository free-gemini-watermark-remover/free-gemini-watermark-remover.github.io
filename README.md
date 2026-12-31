# Free Gemini Watermark Remover

Deploy all files at the repository root. In Settings → Pages select Deploy from a branch, main, / (root).

Website: https://free-gemini-watermark-remover.github.io/

Sitemap: https://free-gemini-watermark-remover.github.io/sitemap.xml

The editor is inherited from the supplied version 7 package. Test image and video export on your target browsers before promotion. Video export support varies. Contact uses GitHub Issues; enable Issues in repository settings.

## Full HD export update (V9)

Video export processes the original file at a fixed 30 FPS, frame by frame. It no longer records playback in real time. Output is H.264 High Profile MP4 (CRF 16 / maxrate 24 Mbps), with AAC audio from the original track when present. Landscape is 1920 × 1080, portrait is 1080 × 1920, square is 1080 × 1080; other aspect ratios are fitted with padding instead of distortion. Upscaling cannot restore missing source detail.

The pinned single-thread FFmpeg WebAssembly core 0.12.10 is downloaded from jsDelivr on demand, and all media remains local. A desktop browser and a good connection are recommended. Export can take several minutes and require substantial memory. Existing 60-second limit remains; source file must be smaller than 250 MB. A cancellation button stops the worker.

Upload all files, including video-export-worker.js, to the GitHub Pages repository root.
Fallback/encoding engine: https://github.com/ffmpegwasm/ffmpeg.wasm (downloaded on demand; its own license applies).

## V10 Fast Full HD export

Native WebCodecs decoding and encoding are preferred (hardware acceleration when available), at 16 Mbps variable video bitrate, constant 30 FPS, with original AAC audio copied where possible. Other audio may be encoded to AAC or muxed separately without re-encoding video. If WebCodecs is unavailable, the optimized deterministic FFmpeg fallback runs at CRF 16 with the ultrafast preset. Logo sampling geometry and edge weights are cached across frames. Actual speed depends on hardware, source codec, logo size and browser; lower-source-fps video may duplicate frames to meet the 30 FPS timeline.

The included unmodified Mediabunny 1.66.8 browser bundle (media-engine.mjs) is distributed under MPL-2.0; see MEDIA-ENGINE-LICENSE.txt. Its corresponding source is available at https://github.com/Vanilagy/mediabunny and in the versioned npm package https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz . If loading a local file prevents module import, the same version is loaded from jsDelivr. The FFmpeg WebAssembly fallback is downloaded on demand. No media is sent to a server. These libraries' notices apply only to those libraries.
