
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;

const ROOT_DIR = __dirname;
const ANDROID_DIR = path.join(ROOT_DIR, "android");
const APK_PATH = path.join(
    ANDROID_DIR,
    "app/build/outputs/apk/debug/app-debug.apk"
);

const DOWNLOAD_DIR = path.join(ROOT_DIR, "downloads");

const JAVA_HOME =
    process.env.JAVA_HOME ||
    "/usr/lib/jvm/java-17-openjdk-amd64";

fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });


// SECURITY

app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || true
}));

app.use(express.json({ limit: "1mb" }));

app.use(express.static(ROOT_DIR));

app.use("/downloads", express.static(DOWNLOAD_DIR));


// RATE LIMIT

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    message: {
        success: false,
        error: "Too many requests. Try again later."
    }
});

app.use("/api", limiter);


// FILE UPLOAD

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024,
        files: 2
    }
});


// BUILD STATUS

let buildRunning = false;


// HEALTH CHECK

app.get("/api/health", (req, res) => {

    const builderReady =
        fs.existsSync(path.join(ANDROID_DIR, "gradlew")) &&
        fs.existsSync(path.join(ANDROID_DIR, "app/build.gradle"));

    res.json({
        success: true,
        message: "Chetan App Builder Backend is running!",
        app: "Chetan App Builder",
        version: "1.0.0",
        apkBuilderConnected: builderReady,
        java17Available: fs.existsSync(JAVA_HOME)
    });

});


// CREATE AND BUILD APK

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

            // APP NAME

            if (
                !appName ||
                typeof appName !== "string" ||
                appName.trim().length > 60
            ) {
                return res.status(400).json({
                    success: false,
                    error: "Valid app name is required."
                });
            }

            // URL REQUIRED

            if (!gameUrl || zip) {
                return res.status(400).json({
                    success: false,
                    error: "Currently only website URL builds are supported. ZIP builds are not enabled yet."
                });
            }

            // ICON NOT ENABLED YET

            if (icon) {
                return res.status(400).json({
                    success: false,
                    error: "Custom icon support is coming soon."
                });
            }

            // URL VALIDATION

            let parsedUrl;

            try {
                parsedUrl = new URL(gameUrl);
            } catch {
                return res.status(400).json({
                    success: false,
                    error: "Invalid website URL."
                });
            }

            if (
                !["http:", "https:"].includes(parsedUrl.protocol) ||
                !parsedUrl.hostname
            ) {
                return res.status(400).json({
                    success: false,
                    error: "Only valid HTTP and HTTPS URLs are allowed."
                });
            }

            // Keep the URL safe for the current Gradle BuildConfig string.

            if (/[\\\"\r\n]/.test(gameUrl)) {
                return res.status(400).json({
                    success: false,
                    error: "Website URL contains unsupported characters."
                });
            }

            // CHECK ANDROID PROJECT

            if (
                !fs.existsSync(path.join(ANDROID_DIR, "gradlew")) ||
                !fs.existsSync(path.join(ANDROID_DIR, "app/build.gradle"))
            ) {
                return res.status(500).json({
                    success: false,
                    error: "Android project files are missing."
                });
            }

            // CHECK JAVA 17

            if (!fs.existsSync(JAVA_HOME)) {
                return res.status(500).json({
                    success: false,
                    error: "Java 17 was not found."
                });
            }

            // PREVENT SIMULTANEOUS BUILDS

            if (buildRunning) {
                return res.status(409).json({
                    success: false,
                    error: "Another APK is currently building. Please wait."
                });
            }

            buildRunning = true;

            const buildId = crypto.randomUUID();

            const finalApk = path.join(
                DOWNLOAD_DIR,
                `chetan-app-${buildId}.apk`
            );

            try {

                // JAVA ENVIRONMENT

                const buildEnv = {
                    ...process.env,
                    JAVA_HOME: JAVA_HOME,
                    PATH: `${JAVA_HOME}/bin:${process.env.PATH || ""}`
                };

                // RUN ANDROID GRADLE

                console.log("Starting Android APK build...");
                console.log("Website:", parsedUrl.origin);

                await execFileAsync(
                    "./gradlew",
                    [
                        "assembleDebug",
                        `-PAPP_URL=${parsedUrl.href}`
                    ],
                    {
                        cwd: ANDROID_DIR,
                        env: buildEnv,
                        timeout: 300000,
                        maxBuffer: 5 * 1024 * 1024
                    }
                );

                // CHECK APK

                if (!fs.existsSync(APK_PATH)) {
                    throw new Error("APK output file was not generated.");
                }

                // COPY APK TO DOWNLOAD FOLDER

                await fs.promises.copyFile(
                    APK_PATH,
                    finalApk
                );

                const downloadUrl =
                    `/downloads/${path.basename(finalApk)}`;

                console.log("APK build successful:", buildId);

                return res.json({
                    success: true,
                    message: "APK successfully created!",
                    appName: "Chetan App",
                    buildId: buildId,
                    buildStatus: "completed",
                    downloadUrl: downloadUrl
                });

            } catch (buildError) {

                console.error(
                    "APK BUILD ERROR:",
                    buildError.stderr || buildError.message
                );

                return res.status(500).json({
                    success: false,
                    buildStatus: "failed",
                    error: "APK build failed. Check Codespaces terminal for details."
                });

            } finally {

                buildRunning = false;

            }

        } catch (error) {

            console.error(error);

            return res.status(500).json({
                success: false,
                error: "Server error."
            });

        }

    }
);


// UPDATE APP REQUEST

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

    res.sendFile(
        path.join(ROOT_DIR, "index.html")
    );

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

    console.log(
        `Chetan App Builder running on port ${PORT}`
    );

});
