require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("trust proxy", 1);

const OWNER = process.env.GITHUB_OWNER || "chetandp832-create";
const REPO = process.env.GITHUB_REPO || "chetan-app-builder";
const BRANCH = process.env.GITHUB_BRANCH || "feature/full-builder";
const TOKEN = process.env.GITHUB_TOKEN;
const WORKFLOW = "build-apk.yml";

app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || true
}));

app.use(express.json({ limit: "1mb" }));

app.use(express.static(__dirname));

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    message: {
        success: false,
        error: "Too many requests. Try again later."
    }
});

app.use("/api", limiter);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024,
        files: 2
    }
});


// HEALTH CHECK

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "Chetan App Builder Backend is running!",
        app: "Chetan App Builder",
        version: "2.0.0",
        githubConfigured: Boolean(TOKEN),
        apkBuilder: "GitHub Actions"
    });
});


// BUILD APK

app.post(
    "/api/apps/build",
    upload.fields([
        { name: "zipFile", maxCount: 1 },
        { name: "appIcon", maxCount: 1 }
    ]),
    async (req, res) => {

        try {
            const appName = req.body.appName;
            const gameUrl = req.body.gameUrl;

            const zip = req.files?.zipFile?.[0];
            const icon = req.files?.appIcon?.[0];

            if (!TOKEN) {
                return res.status(500).json({
                    success: false,
                    error: "GitHub token is not configured on the server."
                });
            }

            if (
                !appName ||
                typeof appName !== "string" ||
                appName.trim().length > 60
            ) {
                return res.status(400).json({
                    success: false,
                    error: "Please enter a valid app name."
                });
            }

            if (zip) {
                return res.status(400).json({
                    success: false,
                    error: "ZIP upload is not enabled yet. Please use a website URL."
                });
            }

            if (icon) {
                return res.status(400).json({
                    success: false,
                    error: "Custom icon file upload is not enabled yet."
                });
            }

            let parsedUrl;

            try {
                parsedUrl = new URL(gameUrl);
            } catch {
                return res.status(400).json({
                    success: false,
                    error: "Please enter a valid website URL."
                });
            }

            if (
                !["http:", "https:"].includes(parsedUrl.protocol) ||
                !parsedUrl.hostname
            ) {
                return res.status(400).json({
                    success: false,
                    error: "Only HTTP and HTTPS URLs are supported."
                });
            }

            const apiUrl =
                `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`;

            const githubResponse = await fetch(apiUrl, {
                method: "POST",
                headers: {
                    "Accept": "application/vnd.github+json",
                    "Authorization": `Bearer ${TOKEN}`,
                    "X-GitHub-Api-Version": "2022-11-28",
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    ref: BRANCH,
                    inputs: {
                        app_name: appName.trim(),
                        app_url: parsedUrl.href,
                        app_icon: ""
                    }
                })
            });

            if (!githubResponse.ok) {
                const errorText = await githubResponse.text();

                console.error("GitHub API error:", errorText);

                return res.status(502).json({
                    success: false,
                    error: "GitHub could not start the APK build. Check workflow and token permissions."
                });
            }

            return res.status(202).json({
                success: true,
                message: "APK build request sent to GitHub Actions!",
                appName: appName.trim(),
                buildStatus: "queued",
                instructions: "Open GitHub Actions to check the build and download the APK artifact."
            });

        } catch (error) {
            console.error("BUILD ERROR:", error);

            return res.status(500).json({
                success: false,
                error: "Server error while starting APK build."
            });
        }
    }
);


// UPDATE APP

app.post(
    "/api/apps/update",
    upload.single("updateZip"),
    (req, res) => {
        return res.status(501).json({
            success: false,
            error: "App update feature is not enabled yet."
        });
    }
);


// HOME PAGE

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});


// 404

app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: "API route not found."
    });
});


// START SERVER

app.listen(PORT, () => {
    console.log(`Chetan App Builder running on port ${PORT}`);
});
