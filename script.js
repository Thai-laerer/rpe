/* ============================================================
   GLOBAL STATE
============================================================ */

const state = {
    width: 16,
    height: 16,
    zoom: 40,
    tool: "pencil",
    mirrorH: false,
    mirrorV: false,
    showGrid: true,
    frames: [],
    currentFrame: 0,
    isMouseDown: false,
    palette: [],
    onionSkin: false,
};

let currentColor = [0, 0, 0, 255];


let strokeStarted = false;
let undoStack = [];
let redoStack = [];

const pixelCanvas = document.getElementById("pixel-canvas");
const spriteSizeSelect = document.getElementById("sprite-size");
const zoomSelect = document.getElementById("zoom");
const toggleGridBtn = document.getElementById("toggle-grid");
const colorPreview = document.getElementById("current-color-preview");
const colorPicker = document.getElementById("color-picker");

document.getElementById("current-color-preview").addEventListener("click", () => {
    document.getElementById("color-picker").click();
});

document.getElementById("color-picker").addEventListener("input", (e) => {
    const c = e.target.value;
    currentColor = cssToRgba(c);
    colorPreview.style.background = c;
});

/* ============================================================
   UTILITIES
============================================================ */

function rgbaToCss([r, g, b, a]) {
    return a === 0 ? "transparent" : `rgba(${r},${g},${b},${a / 255})`;
}

function cssToRgba(css) {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
}

/* ============================================================
   UNDO / REDO (Hybrid)
============================================================ */

function saveState() {
    const copy = state.frames[state.currentFrame].map(px => [...px]);
    undoStack.push(copy);
    redoStack = [];
}

function undo() {
    if (undoStack.length === 0) return;

    redoStack.push(state.frames[state.currentFrame].map(px => [...px]));
    state.frames[state.currentFrame] = undoStack.pop();
    renderCanvas();
}

function redo() {
    if (redoStack.length === 0) return;

    undoStack.push(state.frames[state.currentFrame].map(px => [...px]));
    state.frames[state.currentFrame] = redoStack.pop();
    renderCanvas();
}

document.getElementById("undo-btn").addEventListener("click", undo);
document.getElementById("redo-btn").addEventListener("click", redo);

/* ============================================================
   FRAME SETUP
============================================================ */

function createEmptyFrame() {
    const arr = [];
    for (let i = 0; i < state.width * state.height; i++)
        arr.push([0, 0, 0, 0]);
    return arr;
}

state.frames.push(createEmptyFrame());

/* ============================================================
   CANVAS BUILD
============================================================ */

function buildCanvas() {
    pixelCanvas.innerHTML = "";

    pixelCanvas.style.gridTemplateColumns = `repeat(${state.width}, ${state.zoom}px)`;
    pixelCanvas.style.gridTemplateRows = `repeat(${state.height}, ${state.zoom}px)`;

    for (let i = 0; i < state.width * state.height; i++) {
        const px = document.createElement("div");
        px.className = "pixel";
        if (state.showGrid) px.classList.add("grid");
        px.dataset.index = i;

        px.addEventListener("mousedown", e => handlePaint(e, i));
        px.addEventListener("mouseover", e => {
            if (state.isMouseDown) handlePaint(e, i);
        });

        pixelCanvas.appendChild(px);
    }

    renderCanvas();
}

document.body.addEventListener("mousedown", () => {
    state.isMouseDown = true;

    // Start of a new stroke
    strokeStarted = true;
});
document.body.addEventListener("mouseup", () => state.isMouseDown = false);

/* ============================================================
   PAINTING TOOLS
============================================================ */

function setTool(name) {
    state.tool = name;

    document.querySelectorAll(".tool-button").forEach(b =>
        b.classList.remove("tool-selected"));

    const active = document.querySelector(`[data-tool='${name}']`);
    if (active) active.classList.add("tool-selected");
}

function handlePaint(e, index) {
    const frame = state.frames[state.currentFrame];

    if (state.tool === "pencil") {
        saveState();
        frame[index] = [...currentColor];
        mirrorPaint(index, frame);
    }
    else if (state.tool === "eraser") {
        saveState();
        frame[index] = [0, 0, 0, 0];
        mirrorPaint(index, frame);
    }
    else if (state.tool === "fill") {
        saveState();
        floodFill(index);
    }
    else if (state.tool === "eyedropper") {
        currentColor = [...frame[index]];
        colorPreview.style.background = rgbaToCss(currentColor);
    }

    renderCanvas();
}

function mirrorPaint(index, frame) {
    const x = index % state.width;
    const y = Math.floor(index / state.width);

    if (state.mirrorH) {
        const mx = state.width - x - 1;
        frame[y * state.width + mx] = [...frame[index]];
    }
    if (state.mirrorV) {
        const my = state.height - y - 1;
        frame[my * state.width + x] = [...frame[index]];
    }
}

function floodFill(index) {
    const frame = state.frames[state.currentFrame];
    const target = frame[index];
    const replacement = [...currentColor];

    if (JSON.stringify(target) === JSON.stringify(replacement)) return;

    const stack = [index];
    const w = state.width;

    while (stack.length) {
        const i = stack.pop();
        if (JSON.stringify(frame[i]) !== JSON.stringify(target)) continue;

        frame[i] = [...replacement];

        const x = i % w, y = Math.floor(i / w);

        if (x > 0) stack.push(i - 1);
        if (x < w - 1) stack.push(i + 1);
        if (y > 0) stack.push(i - w);
        if (y < state.height - 1) stack.push(i + w);
    }
}

/* ============================================================
   RENDER
============================================================ */

function renderCanvas() {
    const frame = state.frames[state.currentFrame];
    const pixels = pixelCanvas.children;

    for (let i = 0; i < frame.length; i++) {
        const [r, g, b, a] = frame[i];
        pixels[i].style.background = rgbaToCss([r, g, b, a]);
    }

    updateTimeline();
}

/* ============================================================
   GRID TOGGLE
============================================================ */

toggleGridBtn.addEventListener("click", () => {
    state.showGrid = !state.showGrid;
    [...pixelCanvas.children].forEach(px =>
        px.classList.toggle("grid", state.showGrid));
});

/* ============================================================
   CANVAS SIZE + ZOOM
============================================================ */

spriteSizeSelect.addEventListener("change", () => {
    state.width = parseInt(spriteSizeSelect.value);
    state.height = state.width;
    state.frames = [createEmptyFrame()];
    state.currentFrame = 0;
    undoStack = [];
    redoStack = [];
    buildCanvas();
});

zoomSelect.addEventListener("change", () => {
    state.zoom = parseInt(zoomSelect.value);
    buildCanvas();
});

/* ============================================================
   CLEAR
============================================================ */

document.getElementById("clear-canvas").addEventListener("click", () => {
    saveState();
    state.frames[state.currentFrame] = createEmptyFrame();
    renderCanvas();
});

/* ============================================================
   TOOL BUTTON EVENTS
============================================================ */

document.querySelectorAll(".tool-button").forEach(btn => {
    btn.addEventListener("click", () =>
        setTool(btn.dataset.tool));
});

setTool("pencil");

/* ============================================================
   PALETTE
============================================================ */

const palettes = {
    consoles: [
        "#7C7C7C", "#0000FC", "#0000BC", "#4428BC",
        "#940084", "#A80020", "#A81000", "#881400",
        "#503000", "#007800", "#006800", "#005800",
        "#004058", "#000000", "#E0E0E0", "#38B7FF"
    ],
    fantasy: [
        "#000000", "#1D2B53", "#7E2553", "#008751",
        "#AB5236", "#5F574F", "#C2C3C7", "#FFF1E8",
        "#FF004D", "#FFA300", "#FFEC27", "#00E436",
        "#29ADFF", "#83769C", "#FF77A8", "#FFCCAA"
    ],
    mono: [
        "#000", "#222", "#444", "#666", "#888", "#AAA", "#CCC", "#FFF"
    ]
};

const paletteContainer = document.getElementById("palette-container");
const paletteSelect = document.getElementById("palette-category");

function renderPalette() {
    paletteContainer.innerHTML = "";

    const cols = palettes[paletteSelect.value];

    cols.forEach(c => {
        const sw = document.createElement("div");
        sw.className = "palette-color";
        sw.style.background = c;

        sw.addEventListener("click", () => {
            currentColor = cssToRgba(c);
            colorPreview.style.background = c;

            document.querySelectorAll(".palette-color")
                .forEach(p => p.classList.remove("selected"));

            sw.classList.add("selected");
        });

        paletteContainer.appendChild(sw);
    });
}

paletteSelect.addEventListener("change", renderPalette);
renderPalette();

/* ============================================================
   PNG EXPORT
============================================================ */

const hiddenCanvas = document.getElementById("hidden-canvas");

function exportPng() {
    const scale = parseInt(document.getElementById("export-scale").value);
    const w = state.width, h = state.height;

    hiddenCanvas.width = w * scale;
    hiddenCanvas.height = h * scale;

    const ctx = hiddenCanvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const frame = state.frames[state.currentFrame];

    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const [r, g, b, a] = frame[y * w + x];
            ctx.fillStyle = rgbaToCss([r, g, b, a]);
            ctx.fillRect(x * scale, y * scale, scale, scale);
        }

    const link = document.createElement("a");
    link.download = "sprite.png";
    link.href = hiddenCanvas.toDataURL("image/png");
    link.click();
}

document.getElementById("export-png").addEventListener("click", exportPng);

/* ============================================================
   PNG IMPORT
============================================================ */

document.getElementById("import-png").addEventListener("change", function () {
    const file = this.files[0];
    if (!file) return;

    const img = new Image();
    img.onload = () => loadImageOntoFrame(img);
    img.src = URL.createObjectURL(file);
});

function loadImageOntoFrame(img) {
    const w = state.width, h = state.height;

    hiddenCanvas.width = w;
    hiddenCanvas.height = h;

    const ctx = hiddenCanvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, w, h);

    const d = ctx.getImageData(0, 0, w, h).data;
    const frame = state.frames[state.currentFrame];

    saveState();

    for (let i = 0; i < w * h; i++)
        frame[i] = [
            d[i * 4],
            d[i * 4 + 1],
            d[i * 4 + 2],
            d[i * 4 + 3]
        ];

    renderCanvas();
}

/* ============================================================
   ANIMATION
============================================================ */

function updateTimeline() {
    const list = document.getElementById("timeline-list");
    list.innerHTML = "";

    state.frames.forEach((frame, idx) => {
        const div = document.createElement("div");
        div.className = "timeline-frame";
        if (idx === state.currentFrame) div.classList.add("active");

        const c = document.createElement("canvas");
        c.width = state.width;
        c.height = state.height;
        const ctx = c.getContext("2d");

        const img = ctx.getImageData(0, 0, c.width, c.height);
        const data = img.data;

        for (let i = 0; i < frame.length; i++) {
            const [r, g, b, a] = frame[i];
            data[i * 4] = r;
            data[i * 4 + 1] = g;
            data[i * 4 + 2] = b;
            data[i * 4 + 3] = a;
        }

        ctx.putImageData(img, 0, 0);
        div.appendChild(c);

        div.addEventListener("click", () => {
            state.currentFrame = idx;
            renderCanvas();
        });

        list.appendChild(div);
    });
}

document.getElementById("add-frame").addEventListener("click", () => {
    state.frames.push(createEmptyFrame());
    undoStack = [];
    redoStack = [];
    state.currentFrame = state.frames.length - 1;
    renderCanvas();
});

document.getElementById("duplicate-frame").addEventListener("click", () => {
    const copy = state.frames[state.currentFrame].map(px => [...px]);
    state.frames.splice(state.currentFrame + 1, 0, copy);
    undoStack = [];
    redoStack = [];
    state.currentFrame++;
    renderCanvas();
});

document.getElementById("delete-frame").addEventListener("click", () => {
    if (state.frames.length <= 1) return;

    state.frames.splice(state.currentFrame, 1);
    undoStack = [];
    redoStack = [];
    state.currentFrame = Math.max(0, state.currentFrame - 1);
    renderCanvas();
});

/* ============================================================
   PLAYBACK
============================================================ */

let animInterval = null;

document.getElementById("play-animation").addEventListener("click", () => {
    const fps = parseInt(document.getElementById("fps").value);
    const delay = 1000 / fps;

    if (animInterval) clearInterval(animInterval);

    animInterval = setInterval(() => {
        state.currentFrame = (state.currentFrame + 1) % state.frames.length;
        renderCanvas();
    }, delay);
});

document.getElementById("stop-animation").addEventListener("click", () => {
    if (animInterval) clearInterval(animInterval);
});

/* ============================================================
   SPRITE SHEET EXPORT
============================================================ */

document.getElementById("export-spritesheet").addEventListener("click", () => {
    const w = state.width, h = state.height;
    const frames = state.frames.length;

    hiddenCanvas.width = w * frames;
    hiddenCanvas.height = h;

    const ctx = hiddenCanvas.getContext("2d");

    for (let f = 0; f < frames; f++) {
        const frame = state.frames[f];
        for (let i = 0; i < frame.length; i++) {
            const [r, g, b, a] = frame[i];
            const x = (i % w) + f * w;
            const y = Math.floor(i / w);

            ctx.fillStyle = rgbaToCss([r, g, b, a]);
            ctx.fillRect(x, y, 1, 1);
        }
    }

    const link = document.createElement("a");
    link.download = "spritesheet.png";
    link.href = hiddenCanvas.toDataURL("image/png");
    link.click();
});

/* ============================================================
   INITIALIZE
============================================================ */

buildCanvas();
renderPalette();
updateTimeline();
colorPreview.style.background = "black";