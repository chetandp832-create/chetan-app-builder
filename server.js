require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
app.set("trust proxy", 1);

const PORT = process.env.PORT || 3000;

// SECURITY
app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || true
}));

app.use(express.json({ limit: "1mb" }));

app.use(express.static(__dirname));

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


// FILE UPLOAD SETTINGS
const storage = multer.memoryStorage();

const upload = multer({
    storage: storage,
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
        version: "1.0.0",
        apkBuilderConnected: false
    });

});


// CREATE APP REQUEST
app.post(
    "/api/apps/build",
    upload.fields([
        { name: "zipFile", maxCount: 1 },
        { name: "appIcon", maxCount: 1 }
    ]),
    (req, res) => {

        try {

            const appName = req.body.appName;
            const gameUrl = req.body.gameUrl;

            const zip = req.files?.zipFile?.[0];
            const icon = req.files?.appIcon?.[0];

            if (!appName || appName.length > 60) {
                return res.status(400).json({
                    success: false,
                    error: "Valid app name is required."
                });
            }

            if (!gameUrl && !zip) {
                return res.status(400).json({
                    success: false,
                    error: "Website URL or ZIP file is required."
                });
            }

            if (gameUrl && zip) {
                return res.status(400).json({
                    success: false,
                    error: "Use either URL or ZIP."
                });
            }

            if (gameUrl) {

                let parsed;

                try {
                    parsed = new URL(gameUrl);
                } catch {
                    return res.status(400).json({
                        success: false,
                        error: "Invalid website URL."
                    });
                }

                if (!["http:", "https:"].includes(parsed.protocol)) {
                    return res.status(400).json({
                        success: false,
                        error: "Only HTTP and HTTPS URLs are allowed."
                    });
                }
            }

            if (zip) {

                const isZip =
                    zip.buffer[0] === 0x50 &&
                    zip.buffer[1] === 0x4B;

                if (!isZip) {
                    return res.status(400).json({
                        success: false,
                        error: "Invalid ZIP file."
                    });
                }

            }

            if (icon) {

                const validIcon =
                    icon.mimetype === "image/png" ||
                    icon.mimetype === "image/jpeg" ||
                    icon.mimetype === "image/webp";

                if (!validIcon) {
                    return res.status(400).json({
                        success: false,
                        error: "Only PNG, JPG and WebP icons are allowed."
                    });
                }

            }

            return res.status(202).json({
                success: true,
                message: "App request received. Android builder is not connected yet.",
                appName: appName,
                buildStatus: "waiting_for_builder"
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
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

        try {

            const file = req.file;

            if (!file) {
                return res.status(400).json({
                    success: false,
                    error: "Updated ZIP file is required."
                });
            }

            const isZip =
                file.buffer[0] === 0x50 &&
                file.buffer[1] === 0x4B;

            if (!isZip) {
                return res.status(400).json({
                    success: false,
                    error: "Invalid ZIP file."
                });
            }

            res.status(202).json({
                success: true,
                message: "Update request received. Update builder is not connected yet."
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                success: false,
                error: "Update request failed."
            });

        }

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

    console.log(
        `Chetan App Builder running on port ${PORT}`
    );

});
