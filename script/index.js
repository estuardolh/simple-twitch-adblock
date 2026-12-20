let mainVideo = null;
let miniVideo = null;
let miniVideoContainer = null;
let adText = null;
let muteButton = null;
let volumeSlider = null;
let customSlider = null;

let blocking = false;
let restoreVolume = null;
let href = "";

let enabled;
let debugEnabled;

main();

// ==== MAIN LOOP ==== //
async function main() {
    // my brother in christ
    enabled = (await browser.storage.sync.get("adblock-enabled"))["adblock-enabled"] ?? true;
    debugEnabled = (await browser.storage.sync.get("debug-enabled"))["debug-enabled"] ?? false;

    if (!enabled) return;

    // Scopes CSS rules (e.g. squeezeback display ad) to when the extension is enabled
    document.documentElement.classList.add("STA__enabled");

    setInterval(async function () {
        if (href !== location.href) {
            newPage();
        }

        if (!mainVideo) {
            return;
        }

        adText = document.querySelector("span[data-test-selector=ad-banner-default-text]");

        if (adText && !blocking) {
            startBlocking();
        }

        if (adText && blocking && !miniVideo) {
            // Mini player can mount after the ad banner; keep looking
            trySwap();
        }

        if (!adText && blocking) {
            stopBlocking();
        }
    }, 500);
}

// ==== HELPERS ==== //
function log(msg) {
    if (debugEnabled) {
        if (typeof msg === "string") {
            console.log(`[Simple Twitch Adblocker] ${msg}`);
        } else {
            console.log(msg);
        }
    }
}

function resetRefs() {
    miniVideo = null;
    miniVideoContainer = null;
    adText = null;
    muteButton = null;
    volumeSlider = null;
    customSlider = null;

    restoreVolume = null;
}

function volumeHandler() {
    if (blocking) {
        mainVideo.muted = true;
    }
}

// ==== EVENTS ==== //
function newPage() {
    href = location.href;
    log(`Page loaded: ${href}`);
    blocking = false;
    resetRefs();
    mainVideo = document.querySelector("div[data-a-target=video-player][data-a-player-type=site] video");
    log("Main player:")
    log(mainVideo);
    mainVideo.addEventListener("volumechange", volumeHandler, false);
}

function startBlocking() {
    blocking = true;
    log("Ads starting...");

    muteButton = document.querySelector("button[data-a-target=player-mute-unmute-button]");
    volumeSlider = document.querySelector("input[data-a-target=player-volume-slider]");

    // Mute the ad right away; trySwap() replaces it with the mini player if one exists
    restoreVolume = mainVideo.volume;
    mainVideo.muted = true;

    if (muteButton && volumeSlider) {
        muteButton.style.cssText = "display: none !important;";
        volumeSlider.style.cssText = "display: none !important;";
    }

    if (!trySwap()) {
        adText.textContent = "No mini player found -- auto muting instead. ";
    }
}

// Twitch renamed the picture-by-picture markup over time; newest first
const MINI_VIDEO_SELECTORS = [
    ".picture-by-picture-player .pbyp-player-instance video",
    "div[data-test-selector=picture-by-picture-player-container] video",
];

function findMiniVideo() {
    for (const selector of MINI_VIDEO_SELECTORS) {
        const video = document.querySelector(selector);
        if (video) {
            log(`Mini player found with selector: ${selector}`);
            return video;
        }
    }
    return null;
}

// Moves the live-stream mini player over the ad. Returns true on success.
// Called on ad start and then every tick while still in mute-only mode.
function trySwap() {
    const video = findMiniVideo();
    if (!video) {
        return false;
    }

    miniVideo = video;
    miniVideoContainer = miniVideo.closest(".picture-by-picture-player")
        ?? document.querySelector("div[data-test-selector=picture-by-picture-player-background]");

    if (adText) {
        adText.textContent = "Blocking ads. ";
    }

    mainVideo.insertAdjacentElement("afterend", miniVideo);
    miniVideo.classList.add("STA__mini-video");
    mainVideo.classList.add("STA__ad-hidden");

    miniVideo.muted = false;
    miniVideo.volume = restoreVolume ?? mainVideo.volume;
    mainVideo.muted = true;

    if (miniVideoContainer) {
        miniVideoContainer.classList.add("STA__pbyp-moved");
    }

    if (muteButton && !customSlider) {
        customSlider = document.createElement("input");
        customSlider.type = "range";
        customSlider.min = 0;
        customSlider.max = 1;
        customSlider.step = 0.01;
        customSlider.value = miniVideo.volume;
        customSlider.className = "STA__custom-slider";

        customSlider.addEventListener("input", function () {
            miniVideo.volume = customSlider.value;
        }, false);

        muteButton.insertAdjacentElement("afterend", customSlider);
    }

    log("Swapped ad for mini player");
    return true;
}

function stopBlocking() {
    blocking = false;
    log("Ads ending...");

    if (restoreVolume !== null) {
        mainVideo.muted = restoreVolume === 0;
        mainVideo.volume = restoreVolume;
    }

    if (miniVideo) {
        mainVideo.muted = miniVideo.volume === 0;
        mainVideo.volume = miniVideo.volume;
        miniVideo.remove();
    }

    mainVideo.classList.remove("STA__ad-hidden");

    if (miniVideoContainer) {
        miniVideoContainer.classList.remove("STA__pbyp-moved");
    }

    if (muteButton) {
        muteButton.style.cssText = "";
    }

    if (volumeSlider) {
        volumeSlider.style.cssText = "";
    }

    if (customSlider) {
        customSlider.remove();
    }

    resetRefs();
}

log("Loaded");
