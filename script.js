// CHETAN APP BUILDER

const appName = document.getElementById("appName");
const gameUrl = document.getElementById("gameUrl");
const zipFile = document.getElementById("zipFile");
const appIcon = document.getElementById("appIcon");
const fullscreen = document.getElementById("fullscreen");
const noAds = document.getElementById("noAds");

const statusBox = document.getElementById("status");
const updateStatus = document.getElementById("updateStatus");

const iconPreview = document.getElementById("iconPreview");

let selectedIcon = null;


// ICON PREVIEW

appIcon.addEventListener("change", function () {

    const file = this.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert("Please select a valid image.");
        this.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Icon size must be below 5 MB.");
        this.value = "";
        return;
    }

    if (selectedIcon) {
        URL.revokeObjectURL(selectedIcon);
    }

    selectedIcon = URL.createObjectURL(file);

    iconPreview.src = selectedIcon;
    iconPreview.hidden = false;
});


// CREATE APP

async function createApp() {

    statusBox.textContent = "";

    const name = appName.value.trim();
    const url = gameUrl.value.trim();
    const zip = zipFile.files[0];
    const icon = appIcon.files[0];

    if (!name) {
        statusBox.textContent = "Please enter app name.";
        return;
    }

    if (!url && !zip) {
        statusBox.textContent = "Enter URL or upload ZIP.";
        return;
    }

    if (url && zip) {
        statusBox.textContent =
            "Please use either URL or ZIP, not both.";
        return;
    }

    if (url) {
        try {
            const parsed = new URL(url);

            if (!["http:", "https:"].includes(parsed.protocol)) {
                throw new Error();
            }

        } catch {
            statusBox.textContent = "Enter a valid website URL.";
            return;
        }
    }

    if (zip && !zip.name.toLowerCase().endsWith(".zip")) {
        statusBox.textContent = "Please upload a ZIP file.";
        return;
    }

    const formData = new FormData();

    formData.append("appName", name);
    formData.append("fullscreen", fullscreen.checked);
    formData.append("noAds", noAds.checked);

    if (url) {
        formData.append("gameUrl", url);
    }

    if (zip) {
        formData.append("zipFile", zip);
    }

    if (icon) {
        formData.append("appIcon", icon);
    }

    const button = document.getElementById("createBtn");

    button.disabled = true;
    button.textContent = "BUILD REQUEST...";

    try {

        const response = await fetch("/api/apps/build", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Build request failed.");
        }

        statusBox.textContent =
            data.message || "Build request submitted successfully.";

    } catch (error) {

        statusBox.textContent =
            "Backend not connected or build failed: " + error.message;

    } finally {

        button.disabled = false;
        button.textContent = "CREATE ANDROID APP";
    }
}


// UPDATE EXISTING APP

async function updateApp() {

    updateStatus.textContent = "";

    const file = document.getElementById("updateZip").files[0];

    if (!file) {
        updateStatus.textContent = "Please upload updated ZIP.";
        return;
    }

    if (!file.name.toLowerCase().endsWith(".zip")) {
        updateStatus.textContent = "Only ZIP files are allowed.";
        return;
    }

    const formData = new FormData();

    formData.append("updateZip", file);

    updateStatus.textContent = "Sending update request...";

    try {

        const response = await fetch("/api/apps/update", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Update failed.");
        }

        updateStatus.textContent =
            data.message || "Update request submitted.";

    } catch (error) {

        updateStatus.textContent =
            "Backend not connected or update failed: " + error.message;
    }
}


// INITIAL MESSAGE

console.log("Chetan App Builder initialized successfully.");
