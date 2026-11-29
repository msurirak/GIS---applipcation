# Bangkok Flood Simulator

An interactive what-if flood simulation for Bangkok. You set rain zones, drainage, pumps, canals and the Chao Phraya level.

This repository has the built static website: `index.html`, `assets/` and `sim/`.

## View it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. The page will not work if you open `index.html` straight from the disk, because it loads ES modules and web workers.

It can also be hosted as-is on GitHub Pages: Settings → Pages → Deploy from branch `main`, folder `/ (root)`.
