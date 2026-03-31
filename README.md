# Web FFmpeg Suite 🎞️

A powerful, fully client-side web application that lets you process and manipulate media directly in your browser without any backend required—powered by [FFmpeg.wasm](https://ffmpegwasm.netlify.app/).
[Try Here](https://dyal96.github.io/web-ffmpeg/)

## 🚀 Features

### Image to Video (MakeVideo)
Turn your images into dynamic video slideshows instantly!
- **Multiple Inputs:** Drop a single image for a static video, or multiple images to automatically generate a slideshow.
- **Auto-Crossfades:** Seamless 1-second fade transitions are automatically applied between multiple images.
- **Aspect Ratio Control:** Choose your output orientation (e.g., Horizontal 16:9, Vertical 9:16).
- **Fitting Modes:** Pad images with black bars to maintain ratio, or stretch them to fill the screen entirely.
- **Custom Durations:** Specify exactly how many seconds each image should remain on screen.
- **Format Options:** Export as `.MP4` or `.AVI`.

### Video Compressor
Shrink oversized video files down to an exact megabyte target.
- **Target File Size:** Enter your desired file size in MB.
- **Auto-Bitrate Calculation:** The tool reads the duration of your video and automatically calculates and applies the correct video bitrate to fit your target size.
- **Fast Conversion:** Uses hardware/browser optimized presets (`ultrafast`) where available to crunch videos efficiently.

## 🛠️ Tech Stack
- **HTML, CSS, Vanilla JS** (No heavyweight frameworks!)
- **FFmpeg.WASM (v0.12.x)** for natively-compiled media encoding in the browser.

## 🏃 Getting Started (Local Development)

Because WebAssembly and Web Workers often run into CORS/Cross-Origin restrictions on `file://` protocols, it is recommended to run this app through a local HTTP server.

1. Clone or download this repository.
2. Open your terminal in the directory.
3. Start a local server. For example, using Python:
   ```bash
   python -m http.server 8080
   ```
   Or using Node.js:
   ```bash
   npx serve .
   ```
4. Navigate to `http://localhost:8080/` in your browser.

## 🌐 Deployment (GitHub Pages)

This application can easily be hosted on GitHub pages! 
Because it relies on the single-threaded version of `@ffmpeg/core` fetched from `unpkg`, it does **not** strictly require advanced COOP/COEP (Cross-Origin Resource Policy) headers for basic operations like some multi-threaded WASM applications do, allowing you to easily host it on standard static platforms.

## 📝 License
Feel free to fork, modify, and host this locally or publicly!
